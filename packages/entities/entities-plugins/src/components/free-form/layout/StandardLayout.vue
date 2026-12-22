<template>
  <!-- Editor Mode Switcher -->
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
    class="ff-standard-layout"
    :controlled-fields="FREE_FORM_CONTROLLED_FIELDS"
    data-testid="ff-standard-layout-form"
    :field-renderers="fieldRenderers"
    :form-config="props.formConfig"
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

    <EntityFormBlock
      v-if="editorMode === 'form'"
      data-testid="form-section-plugin-scope"
      :description="generalInfoDescription ?? t('plugins.form.sections.plugin_scope.description')"
      :step="1"
      :title="generalInfoTitle ?? t('plugins.form.sections.plugin_scope.title')"
    >
      <component
        :is="scopeOptions?.disabled ? KTooltip : 'div'"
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
        v-if="scopeEntityFields.length"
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

      <template
        v-if="slots['general-info-title']"
        #title
      >
        <slot name="general-info-title" />
      </template>

      <template
        v-if="slots['general-info-description']"
        #description
      >
        <slot name="general-info-description" />
      </template>

      <template
        v-if="slots['general-info-extra']"
        #extra
      >
        <slot name="general-info-extra" />
      </template>
    </EntityFormBlock>

    <!-- Multi-section plugin configuration: one numbered step block per section -->
    <template v-if="editorMode === 'form' && configSections?.length">
      <EntityFormBlock
        v-for="(section, index) in configSections"
        :key="section.name"
        :data-testid="`form-section-${section.name}`"
        :description="section.description"
        :step="2 + index"
        :title="section.title"
      >
        <slot :name="`section-${section.name}`" />
      </EntityFormBlock>
    </template>

    <!-- Default single plugin configuration step (back-compatible) -->
    <EntityFormBlock
      v-else-if="editorMode === 'form' && hasConfigFields"
      data-testid="form-section-plugin-config"
      :description="pluginConfigDescription ?? t('plugins.form.sections.plugin_config.description')"
      :step="2"
      :title="pluginConfigTitle ?? t('plugins.form.sections.plugin_config.title')"
    >
      <slot />

      <template
        v-if="slots['plugin-config-title']"
        #title
      >
        <slot name="plugin-config-title" />
      </template>

      <template
        v-if="slots['plugin-config-description']"
        #description
      >
        <slot name="plugin-config-description" />
      </template>

      <template
        v-if="slots['plugin-config-extra']"
        #extra
      >
        <slot name="plugin-config-extra" />
      </template>
    </EntityFormBlock>

    <EntityFormBlock
      v-if="editorMode === 'form'"
      data-testid="form-section-general-info"
      :description="t('plugins.form.sections.plugin_general_info.description')"
      :step="generalInfoStep"
      :title="t('plugins.form.sections.general_info.title')"
    >
      <SwitchField
        v-if="freeFormFieldNames.has('enabled')"
        :disabled-text="t('plugins.form.fields.plugin_status.text_off')"
        :enabled-text="t('plugins.form.fields.plugin_status.text_on')"
        :label="t('plugins.form.fields.plugin_status.label')"
        name="enabled"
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

      <Field
        v-if="freeFormFieldNames.has('protocols')"
        name="protocols"
      />

      <RevealCollapse
        v-if="enableConditionField"
        v-model="advancedCollapsed"
        data-testid="view-general-info-additional-settings"
        :trigger-label="advancedCollapsed ? t('plugins.form.grouping.advanced_parameters.view') : t('plugins.form.grouping.advanced_parameters.hide')"
      >
        <ConditionField />
      </RevealCollapse>
    </EntityFormBlock>

    <EntityFormBlock
      v-if="editorMode === 'code'"
      :description="t('plugins.form.sections.code_mode.description')"
      :title="t('plugins.form.sections.code_mode.title')"
    >
      <slot name="code-editor">
        <CodeEditor />
      </slot>
    </EntityFormBlock>
  </PluginConfigurationForm>
</template>

<script lang="ts">
export type Props<T extends FreeFormPluginData = any> = PluginFormLayoutProps<T>
</script>

<script setup lang="ts" generic="T extends FreeFormPluginData">
import { computed, ref, useAttrs, useTemplateRef } from 'vue'
import { EntityFormBlock } from '@kong-ui-public/entities-shared'
import { KRadio, KSegmentedControl, KTooltip } from '@kong/kongponents'
import { SwitchField, Field, StringArrayField, StringField, RevealCollapse } from '@kong-ui-public/freeform'
import type { FreeFormPluginData } from '../types'
import ScopeEntityField from '../components/ScopeEntityField.vue'
import CodeEditor from '../components/CodeEditor.vue'
import ConditionField from '../components/ConditionField.vue'
import useI18n from '../../../composables/useI18n'
import type { PluginFormLayoutProps } from './provider'
import PluginConfigurationForm from '../components/PluginConfigurationForm.vue'
import { FREE_FORM_CONTROLLED_FIELDS, useEditorMode, usePluginFormModel } from './usePluginFormModel'
import type { EditorMode } from './usePluginFormModel'

defineOptions({ inheritAttrs: false })

const { i18n: { t } } = useI18n()

const { hideEditorModeSwitcher = false, ...props } = defineProps<Props<T>>()
const attrs = useAttrs()

// `v-model:editor-mode` for callers that want to control the mode externally.
const editorModeModel = defineModel<EditorMode>('editorMode')
const {
  editorMode,
  showEditorModeSwitcher,
  editorModeOptions,
  handleEditorModeChange,
} = useEditorMode(editorModeModel, { hideEditorModeSwitcher: () => hideEditorModeSwitcher })

const slots = defineSlots<{
  default: () => any
  'code-editor'?: () => any
  'general-info-title'?: () => any
  'general-info-description'?: () => any
  'general-info-extra'?: () => any
  'plugin-config-title'?: () => any
  'plugin-config-description'?: () => any
  'plugin-config-extra'?: () => any
  'field-renderers'?: () => any
  /** Content slots for multi-section layouts (`configSections`) */
  [sectionSlot: `section-${string}`]: (() => any) | undefined
}>()

const formRef = useTemplateRef<any>('form')

const {
  enableConditionField,
  hasConfigFields,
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

/**
 * General Info is the last numbered step. It follows the configured sections,
 * or the single default config step when the schema has config fields, or
 * directly after Scope when there are none.
 */
const generalInfoStep = computed(() => 2 + (props.configSections?.length ?? (hasConfigFields.value ? 1 : 0)))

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

const advancedCollapsed = ref(true)
</script>

<style lang="scss" scoped>
.ff-standard-layout {
  display: flex;
  flex-direction: column;
  gap: var(--kui-space-80, $kui-space-80);

  .radio-group {
    width: 100%;
  }

  .scope .radio-group,
  .disabled-scope :deep(.popover-trigger-wrapper) .radio-group {
    display: grid;
    gap: var(--kui-space-50, $kui-space-50);
    grid-template-columns: repeat(2, 1fr);
  }

  :deep(.form-group) {
    margin-bottom: var(--kui-space-70, $kui-space-70);
  }
}
</style>
