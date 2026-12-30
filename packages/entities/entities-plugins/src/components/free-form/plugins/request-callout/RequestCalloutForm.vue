<template>
  <DynamicLayout
    v-bind="props"
    :form-config="formConfig"
    :on-form-change="handleFormChange"
  >
    <template #field-renderers>
      <!-- A render template for `by_lua` fields in any level -->
      <FieldRenderer
        v-slot="rendererProps"
        :match="({ path }) => path.endsWith('by_lua')"
      >
        <StringField
          v-bind="rendererProps"
          autosize
          class="rc-code"
          multiline
          :placeholder="t('plugins.free-form.request-callout.by_lua_placeholder')"
        />
      </FieldRenderer>

      <!-- Set appearance to `cluster_nodes` and `sentinel_nodes` -->
      <FieldRenderer
        v-slot="rendererProps"
        :match="({ path }) => ['cluster_nodes', 'sentinel_nodes']
          .some(n => path.endsWith(n))"
      >
        <ArrayField
          v-bind="rendererProps"
          appearance="card"
        />
      </FieldRenderer>
    </template>

    <ConfigForm />
  </DynamicLayout>
</template>

<script setup lang="ts">
import { AUTOFILL_SLOT, AUTOFILL_SLOT_NAME } from '../../const'
import { computed, provide } from 'vue'
import { cloneDeep } from 'lodash-es'
import ConfigForm from './ConfigForm.vue'
import { mergeFormConfig } from '../_shared/form-config'
import DynamicLayout from '../../layout/DynamicLayout.vue'
import { ArrayField, FieldRenderer, StringField } from '@kong-ui-public/freeform'
import type { FormConfig } from '@kong-ui-public/freeform'
import useI18n from '../../../../composables/useI18n'
import { getCalloutId } from './utils'

import type { PluginFormLayoutProps as Props } from '../../layout/provider'
import { CalloutId, type Callout, type RequestCalloutPlugin } from './types'

const props = defineProps<Props>()

const slots = defineSlots<{
  [K in typeof AUTOFILL_SLOT_NAME]: () => any
}>()

provide(AUTOFILL_SLOT, slots?.[AUTOFILL_SLOT_NAME])

const { i18n: { t } } = useI18n()

function getNameMap(callouts: Callout[], reverse: boolean = false) {
  return callouts.reduce((acc, { [CalloutId]: id, name }) => {
    if (reverse) {
      acc[name] = id as string
    } else {
      acc[id as string] = name
    }
    return acc
  }, {} as Record<string, string>)
}

// Replace callout names in `depends_on` with freshly generated ids
function prepareFormData(data: RequestCalloutPlugin) {
  const pluginConfig = cloneDeep(data)

  if (pluginConfig.config?.callouts) {
    const { callouts } = pluginConfig.config

    callouts.forEach((callout) => {
      // https://konghq.atlassian.net/browse/KAG-6676
      callout.request.body.custom = callout.request.body.custom ?? {}
      callout[CalloutId] = getCalloutId()
    })

    const nameMap = getNameMap(callouts, true)

    callouts.forEach((callout) => {
      callout.depends_on = callout.depends_on.map((name) => nameMap[name])
    })
  }

  return pluginConfig
}

// Keep the host's form config (e.g. `minRuntimeVersion`, `emptyFieldValue`) alongside our own
const formConfig = computed<FormConfig<RequestCalloutPlugin>>(() => mergeFormConfig(
  props.formConfig as FormConfig<RequestCalloutPlugin> | undefined,
  { prepareFormData },
))

function handleFormChange(value: Partial<RequestCalloutPlugin>, fields?: string[]) {
  if (!value) return

  // Replace callout `depends_on` ids with actual callout names
  const pluginConfig = cloneDeep(value) as RequestCalloutPlugin

  if (!pluginConfig.config?.callouts) {
    // If there are no callouts yet, forward the value unchanged.
    props.onFormChange(pluginConfig, fields)
    return
  }

  const nameMap = getNameMap(pluginConfig.config.callouts)

  pluginConfig.config.callouts = pluginConfig.config.callouts.map((callout) => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { [CalloutId]: id, depends_on, ...rest } = callout
    return {
      depends_on: depends_on.map((id) => nameMap[id]).filter(name => name != null),
      ...rest,
    }
  })

  props.onFormChange(pluginConfig, fields)
}
</script>

<style lang="scss" scoped>
.rc-code :deep(textarea) {
  font-family: var(--kui-font-family-code, $kui-font-family-code) !important;
}
</style>
