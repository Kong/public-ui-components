<template>
  <section
    class="oidc-group-view"
    :data-testid="`oidc-group-${group.id}`"
  >
    <div class="oidc-group-header">
      <h3
        class="oidc-group-title"
        data-testid="oidc-group-title"
      >
        {{ group.label }}
      </h3>
      <span
        class="oidc-count-pill"
        data-testid="oidc-group-count"
      >{{ settingsCountLabel }}</span>
    </div>
    <p class="oidc-group-blurb">
      {{ group.blurb }}
    </p>

    <!--
      Bare `Field`s lose the alert `ObjectField` renders for the `config` record,
      which is where the schema's five `mutually_exclusive` checks surface. Scoped
      to this group's own keys, so each group warns about its own conflicts only.
    -->
    <EntityChecksAlert
      class="oidc-group-alert"
      :entity-checks="configEntityChecks"
      path="config"
      :visible-fields="renderedKeys"
    />

    <div
      v-for="subsection in visibleSubsections"
      :key="subsection.id"
      class="oidc-subsection"
      :data-testid="`oidc-subsection-${group.id}-${subsection.id}`"
    >
      <h4
        v-if="subsection.title"
        class="oidc-subsection-title"
      >
        {{ subsection.title }}
      </h4>

      <div class="oidc-subsection-fields">
        <!--
          The General group's fields are plugin-entity fields, not `config` ones:
          the layout owns the scope radios and the scope cache, so it renders them.
        -->
        <slot
          v-if="isGeneralGroup"
          name="general-fields"
        />

        <template v-else>
          <!--
            The Konnect principals UI spans three groups (REDESIGN.md §3.1). It is
            pinned whole at the top of Identity & provider › Provider, and the
            fields it owns are left out of their own taxonomy positions below.
          -->
          <PrincipalsSection
            v-if="showPrincipalsUi && subsection.id === PRINCIPALS_SUBSECTION.subsectionId && group.id === PRINCIPALS_SUBSECTION.groupId"
            @click:create-entity="(payload: EntityCreateEvent) => emit('click:create-entity', payload)"
            @click:learn-more="(entity: string) => emit('click:learn-more', entity)"
            @mode-change="(mode: PrincipalsMode) => emit('update:principalsMode', mode)"
          >
            <AuthMethodsField :principals-mode="principalsMode" />
          </PrincipalsSection>

          <template
            v-for="key in subsection.keys"
            :key="key"
          >
            <!-- `auth_methods` is always the composite control, never a plain enum set -->
            <AuthMethodsField
              v-if="key === 'auth_methods'"
              :principals-mode="principalsMode"
            />
            <Field
              v-else
              :name="`config.${key}`"
            />
          </template>
        </template>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { EntityChecksAlert, Field, useFormShared } from '@kong-ui-public/freeform'
import AuthMethodsField from './AuthMethodsField.vue'
import PrincipalsSection from './PrincipalsSection.vue'
import { OIDC_GROUPS } from './taxonomy'
import { buildUnmappedGroup, UNMAPPED_GROUP_ID, useGeneralFieldCount, useOidcFieldIndex } from './useOidcFieldIndex'

import type { RecordFieldSchema } from '@kong-ui-public/freeform'
import type { OidcFieldFilter } from './useOidcFieldIndex'
import type { PrincipalsMode } from './types'
import type { EntityCreateEvent } from '../../../../types'

/**
 * The content pane's default state: one group, its blurb, and its subsections.
 *
 * Fields render as `<Field name="config.<key>">` — one per *taxonomy key*, not
 * per leaf — so a record key like `redis` gets the full `ObjectField` UI
 * (header, collapse, on/off switch) from the generic dispatcher.
 */

const { filter, generalFields, groupId, showPrincipalsUi } = defineProps<{
  /**
   * Which group to render. An id rather than the group itself: the list
   * includes "Other settings", which only exists once the live schema has an
   * unmapped key, and that is resolved here — inside the freeform provider.
   */
  groupId: string
  filter: OidcFieldFilter
  /** Rendered General-group field names; the config-only index cannot see them. */
  generalFields: string[]
  /** Konnect + a `config.principals` schema: the guided principals UI applies. */
  showPrincipalsUi: boolean
  principalsMode: PrincipalsMode | null
}>()

const emit = defineEmits<{
  'click:learn-more': [entity: string]
  'click:create-entity': [payload: EntityCreateEvent]
  'update:principalsMode': [mode: PrincipalsMode]
}>()

/** Where `PrincipalsSection` is pinned, per REDESIGN.md §3.1. */
const PRINCIPALS_SUBSECTION = { groupId: 'identity', subsectionId: 'provider' } as const

/** The config keys `PrincipalsSection` renders itself when it applies. */
const PRINCIPALS_OWNED_KEYS = ['issuer', 'client_id', 'client_secret', 'principals', 'auth_methods']

const { filteredCountsByGroup, filteredFields, unmappedKeys } = useOidcFieldIndex(() => filter)

const group = computed(() => {
  if (groupId === UNMAPPED_GROUP_ID) {
    return buildUnmappedGroup(unmappedKeys.value)
  }
  return OIDC_GROUPS.find(candidate => candidate.id === groupId) ?? OIDC_GROUPS[0]
})
const { getSchema } = useFormShared()

const isGeneralGroup = computed(() => group.value.section === 'general')

const configSchema = computed(() => getSchema<RecordFieldSchema>('config'))

const configEntityChecks = computed(() => configSchema.value?.entity_checks)

/** Top-level `config` keys the schema actually carries, post-enhancement. */
const schemaKeys = computed(() => new Set(
  (configSchema.value?.fields ?? []).map(field => Object.keys(field)[0]),
))

/** Keys with at least one leaf the user can reach under the active filter. */
const keysWithMatches = computed(() => new Set(filteredFields.value.map(field => field.key)))

/**
 * Whether this group renders `config.<key>`.
 *
 * Under `all` the only test is that the schema has the key: a key whose fields
 * a render rule currently hides still renders, because `Field` hides itself with
 * `v-show` and must stay mounted to reappear when the rule's dependency changes
 * (`config.redis` under `session_storage`). The Modified/Required chips are the
 * one case where the group view drops a key outright.
 */
function rendersKey(key: string): boolean {
  if (!schemaKeys.value.has(key)) {
    return false
  }
  if (showPrincipalsUi && PRINCIPALS_OWNED_KEYS.includes(key)) {
    return false
  }
  // Kong Identity principals are only ever configured through the guided
  // `PrincipalsSection` UI. Where that UI does not apply — Kong Manager, or a
  // host with no principals support — the record is not user-facing at all, so
  // it renders nowhere rather than as a bare record. This matches the tabs
  // layout, whose `ADVANCED_OMIT` drops `principals` unconditionally.
  if (key === 'principals') {
    return false
  }
  return filter === 'all' || keysWithMatches.value.has(key)
}

const visibleSubsections = computed(() => {
  if (isGeneralGroup.value) {
    return group.value.subsections.map(subsection => ({ ...subsection, keys: [] as string[] }))
  }

  return group.value.subsections
    .map(subsection => ({ ...subsection, keys: subsection.fields.filter(rendersKey) }))
    .filter(subsection => subsection.keys.length > 0 || isPinnedPrincipalsSubsection(subsection.id))
})

function isPinnedPrincipalsSubsection(subsectionId: string): boolean {
  return showPrincipalsUi
    && group.value.id === PRINCIPALS_SUBSECTION.groupId
    && subsectionId === PRINCIPALS_SUBSECTION.subsectionId
}

/** Every key this group renders — the scope of its entity-check alert. */
const renderedKeys = computed(() => visibleSubsections.value.flatMap(subsection => subsection.keys))

const generalCount = useGeneralFieldCount(() => generalFields, () => filter)

const settingsCount = computed(() => isGeneralGroup.value
  ? generalCount.value
  : filteredCountsByGroup.value[group.value.id] ?? 0)

const settingsCountLabel = computed(() => `${settingsCount.value} ${settingsCount.value === 1 ? 'setting' : 'settings'}`)
</script>

<style lang="scss" scoped>
.oidc-group-view {
  display: flex;
  flex-direction: column;
}

.oidc-group-header {
  align-items: center;
  display: flex;
  gap: var(--kui-space-50, $kui-space-50);
  margin-bottom: var(--kui-space-20, $kui-space-20);
}

.oidc-group-title {
  color: var(--kui-color-text, $kui-color-text);
  font-size: var(--kui-font-size-60, $kui-font-size-60);
  font-weight: var(--kui-font-weight-bold, $kui-font-weight-bold);
  margin: 0;
}

.oidc-count-pill {
  background-color: var(--kui-color-background-neutral-weakest, $kui-color-background-neutral-weakest);
  border-radius: var(--kui-border-radius-round, $kui-border-radius-round);
  color: var(--kui-color-text-neutral-strong, $kui-color-text-neutral-strong);
  font-size: var(--kui-font-size-20, $kui-font-size-20);
  font-weight: var(--kui-font-weight-bold, $kui-font-weight-bold);
  padding: var(--kui-space-10, $kui-space-10) var(--kui-space-40, $kui-space-40);
}

.oidc-group-blurb {
  color: var(--kui-color-text-neutral-strong, $kui-color-text-neutral-strong);
  line-height: var(--kui-line-height-40, $kui-line-height-40);
  margin: 0 0 var(--kui-space-80, $kui-space-80);
  max-width: 640px;
}

// The alert renders nothing when a group has no conflicting pair, so the
// margin lives on it rather than on a wrapper that would leave a phantom gap.
.oidc-group-alert {
  margin-bottom: var(--kui-space-80, $kui-space-80);
}

.oidc-subsection {
  margin-bottom: var(--kui-space-90, $kui-space-90);
}

.oidc-subsection-title {
  border-bottom: var(--kui-border-width-10, $kui-border-width-10) solid var(--kui-color-border, $kui-color-border);
  color: var(--kui-color-text-neutral, $kui-color-text-neutral);
  font-size: var(--kui-font-size-20, $kui-font-size-20);
  font-weight: var(--kui-font-weight-bold, $kui-font-weight-bold);
  letter-spacing: 1px;
  margin: 0 0 var(--kui-space-60, $kui-space-60);
  padding-bottom: var(--kui-space-40, $kui-space-40);
  text-transform: uppercase;
}

.oidc-subsection-fields {
  display: flex;
  flex-direction: column;
  gap: var(--kui-space-70, $kui-space-70);
}
</style>
