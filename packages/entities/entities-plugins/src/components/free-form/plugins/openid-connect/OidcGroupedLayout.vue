<template>
  <!-- Editor Mode Switcher — identical to `StandardLayout`'s, including the teleport target -->
  <Teleport
    v-if="showEditorModeSwitcher"
    to="#plugin-form-page-actions"
  >
    <KSegmentedControl
      data-testid="plugin-editor-mode-switcher"
      :model-value="editorMode"
      :options="editorModeOptions"
      @update:model-value="handleEditorModeChange"
    />
  </Teleport>

  <PluginConfigurationForm
    ref="form"
    v-bind="attrs"
    class="ff-oidc-grouped-layout"
    :controlled-fields="FREE_FORM_CONTROLLED_FIELDS"
    data-testid="ff-oidc-grouped-layout-form"
    :field-renderers="fieldRenderers"
    :form-config="formConfig"
    :is-konnect-managed-redis-enabled="isKonnectManagedRedisEnabled"
    :model="model"
    :on-form-change="onFormChange"
    :plugin-name="pluginName"
    :prepare-form-data="prepareFormData"
    :render-rules="renderRules"
    :schema="freeFormSchema"
    @change="handleDataChange"
  >
    <template #field-renderers>
      <slot name="field-renderers" />
    </template>

    <div
      class="oidc-grouped-card"
      data-testid="oidc-grouped-card"
    >
      <header class="oidc-plugin-header">
        <p class="oidc-plugin-eyebrow">
          {{ COPY.eyebrow }}
        </p>
        <h2
          class="oidc-plugin-title"
          data-testid="oidc-plugin-title"
        >
          {{ pluginTitle }}
        </h2>
      </header>

      <div
        v-if="editorMode === 'code'"
        class="oidc-code-pane"
      >
        <slot name="code-editor">
          <CodeEditor />
        </slot>
      </div>

      <div
        v-else
        class="oidc-grouped-body"
      >
        <OidcNavRail
          :active-group-id="activeGroupId"
          :filter="activeFilter"
          :general-fields="generalFieldNames"
          :search-query="searchInput"
          @update:active-group-id="selectGroup"
          @update:filter="activeFilter = $event"
          @update:search-query="searchInput = $event"
        />

        <div
          class="oidc-content-pane"
          data-testid="oidc-content-pane"
        >
          <OidcSearchResults
            v-if="isSearching"
            :filter="activeFilter"
            :query="searchQuery"
            @select="selectGroup"
          />

          <template v-else>
            <OidcStartupExamples
              v-if="showStartupExamples"
              @apply="handlePresetApplied"
              @dismiss="handlePresetsDismissed"
            />

            <OidcGroupView
              :filter="activeFilter"
              :general-fields="generalFieldNames"
              :group-id="activeGroupId"
              :principals-mode="principalsMode"
              :show-principals-ui="showPrincipalsUi"
              @click:create-entity="(payload) => emit('click:create-entity', payload)"
              @click:learn-more="(entity) => emit('click:learn-more', entity)"
              @update:principals-mode="principalsMode = $event"
            >
              <template #general-fields>
                <SwitchField
                  v-if="freeFormFieldNames.has('enabled')"
                  :disabled-text="t('plugins.form.fields.plugin_status.text_off')"
                  :enabled-text="t('plugins.form.fields.plugin_status.text_on')"
                  :label="t('plugins.form.fields.plugin_status.label')"
                  name="enabled"
                />

                <component
                  :is="scopeOptions?.disabled ? KTooltip : 'div'"
                  v-if="scopeOptions"
                  v-bind="scopeWrapperAttrs"
                >
                  <div class="radio-group">
                    <KRadio
                      v-model="scoped"
                      card
                      card-orientation="horizontal"
                      v-bind="scopeOptions?.global"
                      :disabled="scopeOptions?.disabled"
                      :selected-value="false"
                      @update:model-value="handleScopeChange"
                    />
                    <KRadio
                      v-if="scopeOptions?.scoped"
                      v-model="scoped"
                      card
                      card-orientation="horizontal"
                      v-bind="scopeOptions.scoped"
                      :disabled="scopeOptions.disabled"
                      :selected-value="true"
                      @update:model-value="handleScopeChange"
                    />
                  </div>
                </component>
                <div
                  v-if="scopeOptions && scopeEntityFields.length"
                  v-show="scoped"
                  class="scope-detail"
                >
                  <ScopeEntityField
                    v-for="scopeField in scopeEntityFields"
                    :key="scopeField.name"
                    :developer="developer"
                    :disabled="scopeField.disabled"
                    :disabled-tooltip="scopeField.disabledTooltip"
                    :entity="scopeField.entity"
                    :fields="scopeField.fields"
                    :help="scopeField.help"
                    :label="scopeField.label"
                    :label-field="scopeField.labelField"
                    :name="scopeField.name"
                    :placeholder="scopeField.placeholder"
                  />
                </div>

                <Field
                  v-if="freeFormFieldNames.has('protocols')"
                  name="protocols"
                />

                <StringField
                  v-if="freeFormFieldNames.has('instance_name')"
                  :label="t('plugins.form.fields.instance_name.label')"
                  name="instance_name"
                  :placeholder="t('plugins.form.fields.instance_name.placeholder')"
                />

                <StringArrayField
                  v-if="freeFormFieldNames.has('tags')"
                  :help="t('plugins.form.fields.tags.help')"
                  name="tags"
                  :placeholder="t('plugins.form.fields.tags.placeholder')"
                />

                <ConditionField v-if="enableConditionField" />
              </template>
            </OidcGroupView>
          </template>
        </div>
      </div>
    </div>
  </PluginConfigurationForm>
</template>

<script lang="ts">
export type Props<T extends FreeFormPluginData = any> = PluginFormLayoutProps<T>
</script>

<script setup lang="ts" generic="T extends FreeFormPluginData">
import { computed, inject, provide, ref, useAttrs, useTemplateRef } from 'vue'
import { refDebounced } from '@vueuse/core'
import { KRadio, KSegmentedControl, KTooltip } from '@kong/kongponents'
import { Field, StringArrayField, StringField, SwitchField } from '@kong-ui-public/freeform'
import { FORMS_CONFIG } from '../../const'
import ScopeEntityField from '../../components/ScopeEntityField.vue'
import CodeEditor from '../../components/CodeEditor.vue'
import ConditionField from '../../components/ConditionField.vue'
import PluginConfigurationForm from '../../components/PluginConfigurationForm.vue'
import { FREE_FORM_CONTROLLED_FIELDS, useEditorMode, usePluginFormModel } from '../../layout/usePluginFormModel'
import useI18n from '../../../../composables/useI18n'
import { usePluginMetaData } from '../../../../composables/usePluginMeta'
import { OIDC_GROUPS } from './taxonomy'
import { arePresetsDismissed, dismissPresets } from './presets'
import OidcGroupView from './OidcGroupView.vue'
import OidcStartupExamples from './OidcStartupExamples.vue'
import OidcNavRail from './OidcNavRail.vue'
import OidcSearchResults from './OidcSearchResults.vue'

import type { EditorMode } from '../../layout/usePluginFormModel'
import type { PluginFormLayoutProps } from '../../layout/provider'
import type { FreeFormPluginData } from '../../types'
import type { KongManagerBaseFormConfig, KonnectBaseFormConfig } from '@kong-ui-public/entities-shared'
import type { EntityCreateEvent } from '../../../../types'
import type { OidcPreset } from './presets'
import type { OidcFieldFilter } from './useOidcFieldIndex'
import { OIDC_PRINCIPALS_UI } from './types'
import type { PrincipalsMode } from './types'

/**
 * The OIDC grouped configuration layout (redesign direction 1a): a card, a
 * plugin header, and a two-column body of nav rail + content pane.
 *
 * It replaces `StandardLayout`'s numbered step blocks rather than wrapping them,
 * but reuses every non-visual thing that layout does through
 * `usePluginFormModel` — the synthesized root fields, the controlled-field pick
 * and the scope cache. Two of those fail silently if reimplemented
 * (REDESIGN.md §3.3), so they are consumed, never copied.
 */

defineOptions({ inheritAttrs: false })

const { hideEditorModeSwitcher = false, ...props } = defineProps<Props<T>>()
const attrs = useAttrs()

const emit = defineEmits<{
  'click:learn-more': [entity: string]
  'click:create-entity': [payload: EntityCreateEvent]
}>()

defineSlots<{
  'code-editor'?: () => any
  'field-renderers'?: () => any
}>()

const COPY = {
  eyebrow: 'Plugin',
} as const

const { i18n: { t } } = useI18n()
const { getDisplayName } = usePluginMetaData()

const editorModeModel = defineModel<EditorMode>('editorMode')
const {
  editorMode,
  showEditorModeSwitcher,
  editorModeOptions,
  handleEditorModeChange,
} = useEditorMode(editorModeModel, { hideEditorModeSwitcher: () => hideEditorModeSwitcher })

const formRef = useTemplateRef<any>('form')

const {
  enableConditionField,
  freeFormSchema,
  freeFormFieldNames,
  scopeEntityFields,
  scoped,
  prepareFormData,
  handleScopeChange,
  handleDataChange: updateScopeState,
} = usePluginFormModel<T>(props, formRef)

function handleDataChange(value: T) {
  updateScopeState(value, editorMode.value)
}

const scopeWrapperAttrs = computed(() => {
  if (props.scopeOptions?.disabled) {
    return {
      class: 'disabled-scope',
      maxWidth: '300',
      text: t('plugins.form.scoping.disable_global_radio'),
    }
  }
  return { class: 'scope' }
})

const pluginTitle = computed(() => getDisplayName(props.pluginName))

// ── Grouped-layout state (REDESIGN.md §3.5) ──────────────────────────────────

const activeGroupId = ref<string>(OIDC_GROUPS[0].id)
const activeFilter = ref<OidcFieldFilter>('all')
/** What the input holds; `searchQuery` is this, debounced. */
const searchInput = ref('')
// At 352 leaves the match is cheap, re-rendering the result list per keystroke
// is not (REDESIGN.md §3.5).
const searchQuery = refDebounced(searchInput, 120)
const isSearching = computed(() => searchQuery.value.trim().length > 0)

// The group *list* is resolved by the rail and the group view rather than here:
// it depends on the live schema through `useOidcFieldIndex`, and this layout's
// setup runs outside the freeform provider that `PluginConfigurationForm`
// establishes in the template below. Here we own only the selected id.

/** Selecting a nav item or a search result also clears the query. */
function selectGroup(groupId: string) {
  activeGroupId.value = groupId
  searchInput.value = ''
}

/**
 * The General group's fields belong to the plugin entity, not to `config`, so
 * `useOidcFieldIndex` (which walks `config`) never sees them. Name the ones
 * this layout actually renders; the rail and the group view apply the filter.
 */
const generalFieldNames = computed(() => {
  const general = OIDC_GROUPS.find(group => group.section === 'general')
  const keys = general?.subsections.flatMap(subsection => subsection.fields) ?? []
  return keys.filter((key) => {
    if (key === 'scope') return !!props.scopeOptions
    if (key === 'condition') return enableConditionField
    return freeFormFieldNames.value.has(key)
  })
})

// ── The Konnect principals UI, which spans three groups (REDESIGN.md §3.1) ───

const appConfig = inject<KongManagerBaseFormConfig | KonnectBaseFormConfig | undefined>(FORMS_CONFIG)
const isKonnect = computed(() => appConfig?.app === 'konnect')

const hasPrincipalsInSchema = computed(() => {
  const configSchema = props.schema.fields.find(field => 'config' in field)?.config as
    { fields?: Array<Record<string, any>> } | undefined
  return !!configSchema?.fields?.some(field => 'principals' in field)
})

const showPrincipalsUi = computed(() => isKonnect.value && hasPrincipalsInSchema.value)

// `useOidcFieldIndex` runs in the rail, the group view and the results pane;
// all three must agree with what `PrincipalsSection` actually renders.
provide(OIDC_PRINCIPALS_UI, showPrincipalsUi)

// Set by the user toggling the Kong Identity / External radios; stays null on
// edit-load so AuthMethodsField infers the restriction from the saved issuer.
const principalsMode = ref<PrincipalsMode | null>(null)

// ── Create-mode starting points (REDESIGN.md §9.1) ───────────────────────────

const presetsHidden = ref(arePresetsDismissed(globalThis.localStorage))

/**
 * Only on create, and only where the examples are reachable content: an
 * already-configured plugin has made these decisions, and an edit-mode card
 * offering to overwrite them is a trap rather than guidance.
 */
const showStartupExamples = computed(() =>
  !props.isEditing && !presetsHidden.value && !isSearching.value)

/**
 * Applying leaves the preset's own fields as the only modified ones, so landing
 * on its group with the Modified chip on *is* the review step — the form
 * reduces to the handful of decisions the example made.
 */
function handlePresetApplied(preset: OidcPreset): void {
  presetsHidden.value = true
  activeFilter.value = 'modified'
  selectGroup(preset.landingGroupId)
}

function handlePresetsDismissed(): void {
  presetsHidden.value = true
  dismissPresets(globalThis.localStorage)
}
</script>

<style lang="scss" scoped>
.oidc-grouped-card {
  background-color: var(--kui-color-background, $kui-color-background);
  border: var(--kui-border-width-10, $kui-border-width-10) solid var(--kui-color-border, $kui-color-border);
  border-radius: var(--kui-border-radius-60, $kui-border-radius-60);
  overflow: hidden;
}

.oidc-plugin-header {
  border-bottom: var(--kui-border-width-10, $kui-border-width-10) solid var(--kui-color-border, $kui-color-border);
  padding: var(--kui-space-70, $kui-space-70) var(--kui-space-80, $kui-space-80) var(--kui-space-60, $kui-space-60);
}

.oidc-plugin-eyebrow {
  color: var(--kui-color-text-neutral, $kui-color-text-neutral);
  font-size: var(--kui-font-size-10, $kui-font-size-10);
  font-weight: var(--kui-font-weight-bold, $kui-font-weight-bold);
  letter-spacing: 1px;
  margin: 0 0 var(--kui-space-30, $kui-space-30);
  text-transform: uppercase;
}

.oidc-plugin-title {
  color: var(--kui-color-text, $kui-color-text);
  font-size: var(--kui-font-size-60, $kui-font-size-60);
  font-weight: var(--kui-font-weight-bold, $kui-font-weight-bold);
  margin: 0;
}

.oidc-grouped-body {
  display: flex;
}

.oidc-content-pane {
  flex: 1;
  min-width: 0;
  padding: var(--kui-space-80, $kui-space-80) var(--kui-space-90, $kui-space-90) var(--kui-space-100, $kui-space-100);
}

.oidc-code-pane {
  padding: var(--kui-space-80, $kui-space-80);
}

.ff-oidc-grouped-layout {
  font-family: var(--kui-font-family-text, $kui-font-family-text);

  .radio-group {
    display: grid;
    gap: var(--kui-space-50, $kui-space-50);
    grid-template-columns: repeat(2, 1fr);
    width: 100%;
  }

  :deep(.form-group) {
    margin-bottom: var(--kui-space-70, $kui-space-70);
  }
}

@media (max-width: 900px) {
  .oidc-grouped-body {
    flex-direction: column;
  }
}
</style>
