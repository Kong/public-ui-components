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
import { computed, toValue } from 'vue'
import { defaultLabelFormatter, useFormShared } from '@kong-ui-public/freeform'
import { get, isEqual } from 'lodash-es'
import { OIDC_FIELD_INDEX, OIDC_LABEL_OVERRIDES } from './taxonomy'

import type { ArrayLikeFieldSchema, RecordFieldSchema, UnionFieldSchema } from '@kong-ui-public/freeform'
import type { ComputedRef, MaybeRefOrGetter } from 'vue'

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
  /** Value differs from the *schema* default (REDESIGN.md §3.4). */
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

/**
 * Case-insensitive substring search over leaf **labels**.
 *
 * Deliberately not over `qualifiedLabel`: matching ancestors would make
 * "redis" hit all 40-odd fields of both Redis records, burying the two fields
 * actually named for it.
 *
 * Ranked by (1) a match at the start of the label, (2) match index ascending,
 * (3) `qualifiedLabel` alphabetically — stable, and the only tiebreak that
 * reads sensibly when six rows all say "Port".
 */
export function searchFields(index: readonly IndexedField[], query: string): IndexedField[] {
  const needle = normalize(query)
  if (!needle) {
    return []
  }

  const matched: Array<{ field: IndexedField, at: number }> = []
  for (const field of index) {
    const at = field.label.toLowerCase().indexOf(needle)
    if (at !== -1) {
      matched.push({ field, at })
    }
  }

  matched.sort((a, b) => {
    const aStarts = a.at === 0
    const bStarts = b.at === 0
    if (aStarts !== bStarts) {
      return aStarts ? -1 : 1
    }
    if (a.at !== b.at) {
      return a.at - b.at
    }
    return a.field.qualifiedLabel.localeCompare(b.field.qualifiedLabel)
  })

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
  /** `groupId → visible leaf count`, for the nav badges. */
  visibleCountsByGroup: ComputedRef<Record<string, number>>
  /** `groupId → visible leaf count` under the active filter. */
  filteredCountsByGroup: ComputedRef<Record<string, number>>
  /** Total visible leaves — the honest figure for "Search all N settings". */
  visibleCount: ComputedRef<number>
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
 *   *more* correct side of the comparison: `getDefault()` returns a serialized
 *   (key-id-keyed) default, which is `formData`'s shape, not `getValue()`'s.
 * - **Cache the schema defaults** (1.07ms → 0.42ms). `getDefault()` is a
 *   schema lookup, not a data lookup — the same path returns the same default
 *   for the life of the schema, verified against 352 live calls. Computing it
 *   per keystroke was two thirds of the cost.
 * - **Split `hidden` from `modified`.** They watch disjoint parts of the tree:
 *   `hidden` touches only the dozen-odd fields named as render-rule
 *   dependencies, `modified` touches all 352 leaves. Kept together, editing
 *   any field recomputed both; apart, a keystroke costs the `modified` pass
 *   alone (0.18ms) and leaves `hidden` (0.23ms) untouched.
 */
export function useOidcFieldIndex(
  filter: MaybeRefOrGetter<OidcFieldFilter> = 'all',
): UseOidcFieldIndexReturn {
  const { formData, getDefault, getSchema, isFieldHidden } = useFormShared()

  const index = computed<IndexedField[]>(() => {
    const configSchema = getSchema<RecordFieldSchema>('config')
    return isRecordSchema(configSchema) ? buildFieldIndex(configSchema) : []
  })

  const ancestors = computed(() => index.value.map(field => ancestorFormPaths(field.formPath)))

  /**
   * `formPath → schema default`, rebuilt only when the schema does — it reads
   * no form data, so no keystroke invalidates it.
   */
  const defaults = computed(() => new Map<string, unknown>(
    index.value.map(field => [field.formPath, getDefault(field.formPath)]),
  ))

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

  const modified = computed(() => {
    const schemaDefaults = defaults.value
    return index.value.map(field =>
      isFieldModified(get(formData, field.formPath), schemaDefaults.get(field.formPath)))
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

  return {
    fields,
    visibleFields,
    filteredFields,
    visibleCountsByGroup: computed(() => countByGroup(visibleFields.value)),
    filteredCountsByGroup: computed(() => countByGroup(filteredFields.value)),
    visibleCount: computed(() => visibleFields.value.length),
  }
}
