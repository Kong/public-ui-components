/**
 * The flat leaf index behind the OIDC grouped configuration layout
 * (REDESIGN.md §3.4) — the nav badges, the All/Modified/Required chips and the
 * search results all read from it.
 *
 * The module is deliberately split in two:
 *
 * - **Pure** (`buildFieldIndex`, `searchFields`, `highlightRanges`, …) — plain
 *   functions over a schema and a query. No Vue, no form context, no DOM, so
 *   the walk and the ranking are unit-testable against the real schema fixture.
 * - **Reactive** (`useOidcFieldIndex`) — a thin layer that lays the runtime
 *   facts the schema cannot know (is this field hidden by a render rule? does
 *   its value still equal the schema default?) over the pure index.
 *
 * Any list-shaping logic belongs in the first half. The composable only reads
 * `useFormShared()` and maps.
 */
import { computed, inject, toRaw, toValue, watch } from 'vue'
import { defaultLabelFormatter, useFormShared } from '@kong-ui-public/freeform'
import { cloneDeep, get, isEqual } from 'lodash-es'
import { GENERAL_VIRTUAL_FIELDS, NEVER_RENDERED_KEYS, OIDC_FIELD_INDEX, OIDC_LABEL_OVERRIDES, PRINCIPALS_OWNED_KEYS, PRINCIPALS_SUBSECTION } from './taxonomy'
import { OIDC_PRINCIPALS_UI } from './types'

import type { ArrayLikeFieldSchema, RecordFieldSchema, UnionFieldSchema } from '@kong-ui-public/freeform'
import type { ComputedRef, MaybeRefOrGetter } from 'vue'
import type { OidcGroup } from './taxonomy'

/**
 * Group id for a leaf whose top-level key the taxonomy does not list. The
 * taxonomy is exhaustive today and `taxonomy.spec.ts` keeps it that way, but a
 * newer gateway can add a field before this repo catches up. Falling back to a
 * sentinel keeps that field reachable instead of throwing the whole form away.
 */
export const UNMAPPED_GROUP_ID = 'unmapped'
export const UNMAPPED_SUBSECTION_ID = 'unmapped'

/** Separator between ancestor labels, matching `defaultLabelFormatter`'s own. */
export const LABEL_PATH_SEPARATOR = ' › '

/** One renderable leaf of the `config` record. */
export interface IndexedField {
  /** Config-relative, dot separated: `redis.cloud_authentication.aws_access_key_id`. */
  path: string
  /** What a freeform `<Field name>` needs: the path under `config`. */
  formPath: string
  /** The top-level `config` key this leaf belongs to — the taxonomy's key. */
  key: string
  /** Humanized leaf label, overrides applied. */
  label: string
  /**
   * Ancestor record labels plus the leaf, joined with ` › `. This is what
   * disambiguates the 85 colliding labels in REDESIGN.md §7.4 — six leaves are
   * labelled just "Port".
   */
  qualifiedLabel: string
  groupId: string
  subsectionId: string
  required: boolean
}

/** A leaf plus the facts only the live form knows. */
export interface OidcFieldState extends IndexedField {
  /** Hidden by a render rule — excluded from counts and search results. */
  hidden: boolean
  /** Value differs from what the form loaded with (REDESIGN.md §3.4). */
  modified: boolean
}

/** The filter chips in the left rail. */
export type OidcFieldFilter = 'all' | 'modified' | 'required'

// -----------------------------------------------------------------------------
// Pure: the walk
// -----------------------------------------------------------------------------

function isRecordSchema(schema: UnionFieldSchema | undefined): schema is RecordFieldSchema {
  return !!schema && schema.type === 'record' && Array.isArray((schema as RecordFieldSchema).fields)
}

/**
 * The element schema of an `array`/`set` of records, or `null` for anything
 * else. An array of records renders its fields once per item, but the index
 * describes the *schema*, so it is walked once and the path gains no index
 * segment — `redis.sentinel_nodes.port`, not `redis.sentinel_nodes.0.port`.
 *
 * NOTE: that makes such a leaf's `formPath` a path no concrete item occupies,
 * so a per-item question asked of it — `isFieldHidden`, `getValue()` at that
 * path — is answered for a position in the tree that holds no data. Today
 * every OIDC render rule is declared at or above the array, so the answers are
 * the same for every item and the index is right; a future rule that depended
 * on a sibling *within* an item would need one entry per item, which is a
 * different index than this one.
 */
function recordElementsOf(schema: UnionFieldSchema): RecordFieldSchema | null {
  if (schema.type !== 'array' && schema.type !== 'set') {
    return null
  }
  const elements = (schema as ArrayLikeFieldSchema).elements
  return isRecordSchema(elements) ? elements : null
}

/**
 * The label for one path segment: `OIDC_LABEL_OVERRIDES` keyed by the full
 * config-relative path wins, otherwise the framework's formatter applied to the
 * *leaf name only* — which is how the form itself labels a nested field, since
 * every record resets the label path.
 */
function resolveLabel(path: string, name: string): string {
  return OIDC_LABEL_OVERRIDES[path] ?? defaultLabelFormatter(name)
}

function locate(key: string): { groupId: string, subsectionId: string } {
  return OIDC_FIELD_INDEX.get(key) ?? { groupId: UNMAPPED_GROUP_ID, subsectionId: UNMAPPED_SUBSECTION_ID }
}

function walkRecord(
  record: RecordFieldSchema,
  pathParts: readonly string[],
  labelParts: readonly string[],
  out: IndexedField[],
): void {
  for (const fieldDef of record.fields ?? []) {
    const name = Object.keys(fieldDef)[0]
    const schema = name ? fieldDef[name] : undefined
    if (!name || !schema) {
      continue
    }

    const path = [...pathParts, name]
    const pathString = path.join('.')
    const label = resolveLabel(pathString, name)

    // `record` recurses; `array`/`set` of records recurses once into its
    // elements. Scalars, enums, string arrays and maps are leaves — a map and a
    // scalar array each render as a single input.
    const nested = isRecordSchema(schema) ? schema : recordElementsOf(schema)
    if (nested) {
      walkRecord(nested, path, [...labelParts, label], out)
      continue
    }

    const { groupId, subsectionId } = locate(path[0])
    out.push({
      path: pathString,
      formPath: `config.${pathString}`,
      key: path[0],
      label,
      qualifiedLabel: [...labelParts, label].join(LABEL_PATH_SEPARATOR),
      groupId,
      subsectionId,
      required: schema.required === true,
    })
  }
}

/**
 * Walks the plugin's `config` record and returns one entry per renderable leaf,
 * in schema order. Walking rather than hand-listing is the point: a gateway
 * field added tomorrow appears here without a code change (under
 * {@link UNMAPPED_GROUP_ID} until the taxonomy buckets it).
 */
export function buildFieldIndex(configSchema: RecordFieldSchema): IndexedField[] {
  const index: IndexedField[] = []
  walkRecord(configSchema, [], [], index)
  return index
}

// -----------------------------------------------------------------------------
// Pure: search
// -----------------------------------------------------------------------------

function normalize(query: string): string {
  return query.trim().toLowerCase()
}

/** Which text a search hit matched on — the UI highlights that one. */
export type MatchedOn = 'label' | 'qualifiedLabel'

export interface FieldMatch {
  on: MatchedOn
  start: number
  end: number
}

/**
 * Where `query` matches a field, or `null`. The leaf label is tried first and
 * the qualified ancestor path second, so `redis` matches both "Rediscovery
 * lifetime" (on its label) and "Redis › Host" (on its ancestor).
 */
export function matchField(field: IndexedField, query: string): FieldMatch | null {
  const needle = normalize(query)
  if (!needle) {
    return null
  }

  const atLabel = field.label.toLowerCase().indexOf(needle)
  if (atLabel !== -1) {
    return { on: 'label', start: atLabel, end: atLabel + needle.length }
  }

  const atPath = field.qualifiedLabel.toLowerCase().indexOf(needle)
  if (atPath !== -1) {
    return { on: 'qualifiedLabel', start: atPath, end: atPath + needle.length }
  }

  return null
}

/**
 * Case-insensitive substring search over leaf labels, falling back to the
 * qualified ancestor path.
 *
 * The ancestor fallback is what makes a record findable by its own name: every
 * leaf under `config.redis` is labelled "Host", "Port", "Username" — nothing in
 * a leaf label contains "redis", so a label-only search found none of the 40-odd
 * Redis fields. Ranking ancestor matches strictly below label matches keeps the
 * two fields actually *named* for the query on top, which is what the
 * label-only rule was protecting.
 *
 * Ranked by (1) match tier — label-start, then label-contains, then ancestor,
 * (2) a reachable field before one a render rule currently hides, (3) match
 * index ascending, (4) `qualifiedLabel` alphabetically — stable, and the only
 * tiebreak that reads sensibly when six rows all say "Port".
 */
export function searchFields<T extends IndexedField>(index: readonly T[], query: string): T[] {
  const needle = normalize(query)
  if (!needle) {
    return []
  }

  const matched: Array<{ field: T, tier: number, at: number, hidden: boolean }> = []
  for (const field of index) {
    const match = matchField(field, needle)
    if (!match) {
      continue
    }
    const tier = match.on === 'qualifiedLabel' ? 2 : (match.start === 0 ? 0 : 1)
    matched.push({
      field,
      tier,
      at: match.start,
      // `hidden` is only present on `OidcFieldState`; a bare index has none.
      hidden: (field as IndexedField & { hidden?: boolean }).hidden === true,
    })
  }

  matched.sort((a, b) =>
    a.tier - b.tier
    || Number(a.hidden) - Number(b.hidden)
    || a.at - b.at
    || a.field.qualifiedLabel.localeCompare(b.field.qualifiedLabel))

  return matched.map(({ field }) => field)
}

/**
 * Where `query` matches inside `label`, as offsets the UI wraps in `<mark>`.
 * Offsets rather than a marked-up string on purpose — the result list must not
 * need `v-html` to render a user-supplied query.
 */
export function highlightRanges(label: string, query: string): { start: number, end: number } | null {
  const needle = normalize(query)
  if (!needle) {
    return null
  }
  const start = label.toLowerCase().indexOf(needle)
  return start === -1 ? null : { start, end: start + needle.length }
}

// -----------------------------------------------------------------------------
// Pure: filtering and counting
// -----------------------------------------------------------------------------

/**
 * Whether a value says nothing — the form's own notion of "unset". Used both
 * for a missing schema default and for the value compared against it.
 */
function isEmptyValue(value: unknown): boolean {
  if (value === undefined || value === null || value === '') {
    return true
  }
  if (Array.isArray(value)) {
    return value.length === 0
  }
  if (typeof value === 'object') {
    return Object.keys(value as Record<string, unknown>).length === 0
  }
  return false
}

/**
 * Whether `value` differs from the schema default. A field the schema gives no
 * default counts as modified only once it holds a non-empty value, otherwise
 * every blank optional field would report as touched.
 */
export function isFieldModified(value: unknown, defaultValue: unknown): boolean {
  if (isEmptyValue(defaultValue)) {
    return !isEmptyValue(value)
  }
  return !isEqual(value, defaultValue)
}

export function matchesFilter(field: OidcFieldState, filter: OidcFieldFilter): boolean {
  switch (filter) {
    case 'modified':
      return field.modified
    case 'required':
      return field.required
    default:
      return true
  }
}

/** `groupId → leaf count`. Groups with no matching leaf are absent, not zero. */
export function countByGroup(fields: readonly IndexedField[]): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const field of fields) {
    counts[field.groupId] = (counts[field.groupId] ?? 0) + 1
  }
  return counts
}

// -----------------------------------------------------------------------------
// Reactive
// -----------------------------------------------------------------------------

export interface UseOidcFieldIndexReturn {
  /** Every leaf of the effective `config` schema, hidden ones included. */
  fields: ComputedRef<OidcFieldState[]>
  /** The leaves the user can actually reach right now. */
  visibleFields: ComputedRef<OidcFieldState[]>
  /** `visibleFields` narrowed by the active filter chip. */
  filteredFields: ComputedRef<OidcFieldState[]>
  /**
   * What search runs over: the active filter applied, but hidden leaves kept.
   *
   * Search is how you find a setting you *cannot* see — `config.redis` is
   * hidden until `session_storage` is `redis`, so excluding hidden leaves made
   * every conditional field unfindable exactly when someone went looking for
   * it. Counts stay honest by excluding them; search does not.
   */
  searchableFields: ComputedRef<OidcFieldState[]>
  /**
   * Top-level `config` keys the taxonomy does not list, in schema order. Empty
   * whenever the taxonomy matches the control plane's schema.
   */
  unmappedKeys: ComputedRef<string[]>
  /** `groupId → visible leaf count`, for the nav badges. */
  visibleCountsByGroup: ComputedRef<Record<string, number>>
  /** `groupId → visible leaf count` under the active filter. */
  filteredCountsByGroup: ComputedRef<Record<string, number>>
  /** Total visible leaves — the honest figure for "Search all N settings". */
  visibleCount: ComputedRef<number>
}

/**
 * One baseline snapshot per form, so every `useOidcFieldIndex` call site agrees
 * on what "unchanged" means regardless of when it mounted. Weak so a closed
 * form is collectable.
 */
interface Baseline {
  snapshot: Record<string, unknown>
  /** Set on the user's first edit; until then, writes are initialization. */
  locked: boolean
}

const baselines = new WeakMap<object, Baseline>()

function baselineEntry(formData: Record<string, unknown>): Baseline {
  const raw = toRaw(formData)
  let entry = baselines.get(raw)
  if (!entry) {
    entry = { snapshot: cloneDeep(raw), locked: false }
    baselines.set(raw, entry)
  }
  return entry
}

function baselineFor(formData: Record<string, unknown>): Record<string, unknown> {
  return baselineEntry(formData).snapshot
}

/**
 * End the initialization window: from here a change is the user's.
 *
 * Called on the first edit, and by anything that edits on the user's behalf
 * (applying a preset) *before* it writes — otherwise the baseline would absorb
 * those writes and the Modified chip would be empty.
 */
export function lockBaseline(formData: Record<string, unknown>): void {
  baselineEntry(formData).locked = true
}

/**
 * Keep the baseline pointed at the form's current state while it initializes.
 *
 * The form keeps writing after load: `PrincipalsSection` seeds the `principals`
 * record and prefills the lookup defaults the first time Identity & provider is
 * opened, setting `auth_methods`, `principals.directory`,
 * `principals.jit.all_claims` and `principals.principal_claim`. Against a
 * snapshot taken at load those read as user edits — merely *opening* a group
 * reported "4 modified". They are what the form produces untouched, so they
 * belong in the baseline rather than in the diff against it.
 *
 * Comparing against schema defaults instead does not work: a leaf inside an
 * unmaterialized record, or inside an `array<record>` (whose index path carries
 * no item index), has a declared default but no value to compare, so it reads
 * as modified forever — 26 fields did on a pristine form.
 */
function syncBaseline(formData: Record<string, unknown>): void {
  const entry = baselineEntry(formData)
  if (!entry.locked) {
    entry.snapshot = cloneDeep(toRaw(formData))
  }
}

/** Every ancestor of a leaf below the root `config` record, outermost first. */
function ancestorFormPaths(formPath: string): string[] {
  const parts = formPath.split('.')
  // Drop the leaf, and the root `config` — the whole index lives under it, so
  // asking whether it is hidden answers the same for all 352 leaves.
  return parts.slice(1, -1).map((_, depth) => parts.slice(0, depth + 2).join('.'))
}

/**
 * Lays the live form's answers over the pure index: which leaves a render rule
 * currently hides, and which hold a value other than their schema default.
 *
 * Hidden leaves are excluded from every count. A badge that counts them
 * promises fields the user cannot reach (REDESIGN.md §3.4).
 *
 * ## Why this is three computeds and not one
 *
 * `formData` is deeply reactive, so anything read here re-runs on every
 * keystroke in any of the 352 fields. Three choices keep that affordable
 * (measured on the fixture, 1,000 recomputes, jsdom):
 *
 * - **Read `formData`, not `getValue()`** (1.29ms → 1.07ms per recompute).
 *   `getValue()` deep-clones the whole tree, prunes hidden subtrees and
 *   deserializes map keys. None of that changes the answer here: the OIDC
 *   config schema contains no `map` field, so deserialization is a no-op, and
 *   the only leaves pruning rewrites are ones inside a hidden subtree — which
 *   `hidden` below already excludes from every count. `formData` is also the
 *   *more* correct side of the comparison: the baseline snapshot is taken from
 *   `formData`, so both sides of the comparison share one shape.
 * - **Snapshot the baseline once** (1.07ms → 0.42ms), rather than resolving a
 *   per-leaf default on every recompute. The original did the latter with
 *   `getDefault()`, which was two thirds of the cost — and wrong besides, see
 *   `baselineFor`.
 * - **Split `hidden` from `modified`.** They watch disjoint parts of the tree:
 *   `hidden` touches only the dozen-odd fields named as render-rule
 *   dependencies, `modified` touches all 352 leaves. Kept together, editing
 *   any field recomputed both; apart, a keystroke costs the `modified` pass
 *   alone (0.18ms) and leaves `hidden` (0.23ms) untouched.
 */
export function useOidcFieldIndex(
  filter: MaybeRefOrGetter<OidcFieldFilter> = 'all',
): UseOidcFieldIndexReturn {
  const { formData, getSchema, isFieldHidden } = useFormShared()

  // Provided by the layout, which knows whether the guided principals UI
  // applies. Default false: Kong Manager and any host without it.
  const showPrincipalsUi = inject(OIDC_PRINCIPALS_UI, undefined)

  const index = computed<IndexedField[]>(() => {
    const configSchema = getSchema<RecordFieldSchema>('config')
    if (!isRecordSchema(configSchema)) {
      return []
    }
    const principalsUi = toValue(showPrincipalsUi) === true

    return buildFieldIndex(configSchema)
      // `principals` has no bare-record UI, so where the guided section is
      // absent (Kong Manager, or a host without principals support) it is
      // genuinely unreachable and must not be counted or searchable — a result
      // that opens a group not containing the field is worse than no result.
      // Where that section *is* present the fields are configured through it,
      // so they stay searchable and lead to it.
      .filter(field => principalsUi || !NEVER_RENDERED_KEYS.includes(field.key))
      // Follow the fields `PrincipalsSection` renders to where it renders them.
      .map(field => principalsUi && PRINCIPALS_OWNED_KEYS.includes(field.key)
        ? { ...field, groupId: PRINCIPALS_SUBSECTION.groupId, subsectionId: PRINCIPALS_SUBSECTION.subsectionId }
        : field)
  })

  const ancestors = computed(() => index.value.map(field => ancestorFormPaths(field.formPath)))

  /**
   * The form's own starting point, captured once per `formData` object.
   *
   * Comparing against `getDefault()` instead looked right and was not: the
   * schema declares defaults on a *record*, not on each leaf inside it, so
   * `getDefault('config.client_jwk.kty')` is undefined while the leaf holds a
   * real value — and 65 fields reported modified on a form nobody had touched,
   * burying any change the user actually made.
   *
   * Keyed on the `formData` object in a module-level `WeakMap` so all three
   * call sites (rail, group view, results) share one baseline: the results
   * pane mounts only once a query is typed, and a snapshot taken then would
   * already contain the user's edits.
   */

  /**
   * A leaf is unreachable if a rule hides it *or* any record above it, since
   * `isFieldHidden` answers only for the rule registered against a field's own
   * parent — `config.redis` is hidden while `session_storage` is `cookie`, but
   * `config.redis.host` is not, and the user can reach neither.
   */
  const hidden = computed(() => {
    const answered = new Map<string, boolean>()
    const hiddenAt = (path: string): boolean => {
      let answer = answered.get(path)
      if (answer === undefined) {
        answer = isFieldHidden(path)
        answered.set(path, answer)
      }
      return answer
    }
    return index.value.map((field, i) => hiddenAt(field.formPath) || ancestors.value[i].some(hiddenAt))
  })

  // NOTE: `formData` directly, not `() => formData` — a getter returning the
  // same object never reports a change, so the watcher silently never fired.
  watch(formData, () => syncBaseline(formData), { deep: true, flush: 'sync' })

  const modified = computed(() => {
    // Read the entry here rather than through a `computed`: the snapshot is a
    // plain object that `syncBaseline` *replaces*, so a computed wrapping it
    // has nothing reactive to invalidate on and would serve the first snapshot
    // forever. This recomputes because it reads `formData` below.
    const initial = baselineFor(formData)
    return index.value.map(field =>
      !isEqual(get(formData, field.formPath), get(initial, field.formPath)))
  })

  const fields = computed<OidcFieldState[]>(() =>
    index.value.map((field, i) => ({
      ...field,
      hidden: hidden.value[i],
      modified: modified.value[i],
    })))

  const visibleFields = computed(() => fields.value.filter(field => !field.hidden))
  const filteredFields = computed(() => {
    const activeFilter = toValue(filter)
    return visibleFields.value.filter(field => matchesFilter(field, activeFilter))
  })

  const searchableFields = computed(() => {
    const activeFilter = toValue(filter)
    return fields.value.filter(field => matchesFilter(field, activeFilter))
  })

  const unmappedKeys = computed(() => {
    const keys: string[] = []
    for (const field of index.value) {
      if (field.groupId === UNMAPPED_GROUP_ID && !keys.includes(field.key)) {
        keys.push(field.key)
      }
    }
    return keys
  })

  return {
    fields,
    visibleFields,
    filteredFields,
    searchableFields,
    unmappedKeys,
    visibleCountsByGroup: computed(() => countByGroup(visibleFields.value)),
    filteredCountsByGroup: computed(() => countByGroup(filteredFields.value)),
    visibleCount: computed(() => visibleFields.value.length),
  }
}

/**
 * How many of the General group's fields match the active filter.
 *
 * These are plugin-entity fields (`enabled`, `protocols`, `tags`…), not
 * `config` ones, so the leaf index does not walk them and the badge used to
 * show the same rendered count under every chip — "General 6" sitting beside
 * eight zeroes when nothing had been modified, which reads as a bug.
 *
 * `scope` and `condition` are virtual (a radio pair and a composite control,
 * not schema paths), so they count only under `all`.
 */
export function useGeneralFieldCount(
  fieldNames: MaybeRefOrGetter<readonly string[]>,
  filter: MaybeRefOrGetter<OidcFieldFilter> = 'all',
): ComputedRef<number> {
  const { formData, getSchema } = useFormShared()

  return computed(() => {
    const names = toValue(fieldNames)
    const activeFilter = toValue(filter)
    if (activeFilter === 'all') {
      return names.length
    }

    const initial = baselineFor(formData)
    return names.filter((name) => {
      if (GENERAL_VIRTUAL_FIELDS.includes(name as typeof GENERAL_VIRTUAL_FIELDS[number]) || name === 'condition') {
        return false
      }
      return activeFilter === 'required'
        ? getSchema(name)?.required === true
        : !isEqual(get(formData, name), get(initial, name))
    }).length
  })
}

/**
 * The nav group that holds leaves whose top-level key the taxonomy does not
 * list, so a field a newer gateway adds stays reachable instead of being
 * silently dropped.
 *
 * Without it `UNMAPPED_GROUP_ID` was a dead end: nothing in the rail carried
 * that id, so a search result tagged "unmapped" selected a group that did not
 * exist and the content pane fell back to the first one (General).
 */
export function buildUnmappedGroup(keys: readonly string[]): OidcGroup {
  return {
    id: UNMAPPED_GROUP_ID,
    label: 'Other settings',
    section: 'oidc',
    blurb: 'Settings this version of the form does not group yet — usually because your gateway is newer than this UI. They work exactly as they do elsewhere.',
    subsections: [{ id: UNMAPPED_SUBSECTION_ID, title: '', fields: [...keys] }],
  }
}
