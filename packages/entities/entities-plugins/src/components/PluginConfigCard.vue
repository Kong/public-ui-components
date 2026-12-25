<template>
  <div class="kong-ui-entity-plugin-config-card">
    <!-- Loading -->
    <KSkeleton
      v-if="schemaLoading"
      data-testid="plugin-config-card-loader"
      :table-columns="2"
      type="table"
    />

    <!-- Error fetching record schema -->
    <KEmptyState
      v-else-if="fetchSchemaError"
      data-testid="plugin-config-card-schema-error"
      icon-variant="error"
    >
      <template #default>
        <h3>{{ fetchSchemaError }}</h3>
      </template>
    </KEmptyState>

    <!-- Record content -->
    <EntityBaseConfigCard
      v-else
      :code-block-record-formatter="codeBlockRecordFormatter"
      :config="config"
      :config-card-doc="configCardDoc"
      :config-schema="configSchema"
      :entity-type="SupportedEntityType.Plugin"
      :fetch-url="fetchUrl"
      :hide-title="hideTitle"
      :plugin-config-key="PLUGIN_CONFIG_KEY"
      :plugin-config-schema="pluginConfigSchema"
      :record-resolver="resolveRecord"
      @fetch:error="(err: any) => $emit('fetch:error', err)"
      @fetch:success="handleFetchSuccess"
      @loading="(val: boolean) => $emit('loading', val)"
    >
      <template #name="slotProps">
        <div class="name-cell-wrapper">
          <PluginIcon
            class="plugin-icon"
            :name="getPropValue('rowValue', slotProps)"
            :size="24"
          />
          <span class="info-name">
            {{ pluginMetaData.getDisplayName(getPropValue('rowValue', slotProps)) }}
          </span>
        </div>
      </template>

      <template #consumer="slotProps">
        <span v-if="!getPropValue('rowValue', slotProps)">–</span>
        <InternalLinkItem
          v-else-if="showNameAsLink"
          :item="referenceLinkItem('consumer', getPropValue('rowValue', slotProps).id, config.getConsumerViewRoute)"
          @navigation-click="() => $emit('navigation-click', getPropValue('rowValue', slotProps).id, 'consumer')"
        />
        <KCopy
          v-else
          :copy-tooltip="t('copy.tooltip', { label: getPropValue('row', slotProps).label })"
          data-testid="consumer-copy-uuid"
          :text="getPropValue('rowValue', slotProps).id"
        />
      </template>

      <template #route="slotProps">
        <span v-if="!getPropValue('rowValue', slotProps)">–</span>
        <InternalLinkItem
          v-else-if="showNameAsLink"
          :item="referenceLinkItem('route', getPropValue('rowValue', slotProps).id, config.getRouteViewRoute)"
          @navigation-click="() => $emit('navigation-click', getPropValue('rowValue', slotProps).id, 'route')"
        />
        <KCopy
          v-else
          :copy-tooltip="t('copy.tooltip', { label: getPropValue('row', slotProps).label })"
          data-testid="route-copy-uuid"
          :text="getPropValue('rowValue', slotProps).id"
        />
      </template>
      <template #service="slotProps">
        <span v-if="!getPropValue('rowValue', slotProps)">–</span>
        <InternalLinkItem
          v-else-if="showNameAsLink"
          :item="referenceLinkItem('service', getPropValue('rowValue', slotProps).id, config.getServiceViewRoute)"
          @navigation-click="() => $emit('navigation-click', getPropValue('rowValue', slotProps).id, 'service')"
        />
        <KCopy
          v-else
          :copy-tooltip="t('copy.tooltip', { label: getPropValue('row', slotProps).label })"
          data-testid="service-copy-uuid"
          :text="getPropValue('rowValue', slotProps).id"
        />
      </template>
      <template #consumer_group="slotProps">
        <span v-if="!getPropValue('rowValue', slotProps)">–</span>
        <InternalLinkItem
          v-else-if="showNameAsLink"
          :item="referenceLinkItem('consumer_group', getPropValue('rowValue', slotProps).id, config.getConsumerGroupViewRoute)"
          @navigation-click="() => $emit('navigation-click', getPropValue('rowValue', slotProps).id, 'consumer_group')"
        />
        <KCopy
          v-else
          :copy-tooltip="t('copy.tooltip', { label: getPropValue('row', slotProps).label })"
          data-testid="consumer-group-copy-uuid"
          :text="getPropValue('rowValue', slotProps).id"
        />
      </template>
      <template #partials="slotProps">
        <span v-if="!getPropValue('rowValue', slotProps)">–</span>
        <InternalLinkItem
          v-else-if="showNameAsLink"
          :item="{
            key: getPropValue('rowValue', slotProps)?.[0]?.id,
            value: getPropValue('rowValue', slotProps)?.[0]?.id + (getPropValue('rowValue', slotProps)?.[0]?.name ? '/' + getPropValue('rowValue', slotProps)?.[0]?.name : ''),
            type: ConfigurationSchemaType.LinkInternal,
          }"
          @navigation-click="() => $emit('navigation-click', getPropValue('rowValue', slotProps)?.[0]?.id, 'partial')"
        />
        <KCopy
          v-else
          :copy-tooltip="t('copy.tooltip', { label: getPropValue('row', slotProps).label })"
          data-testid="partial-copy-uuid"
          :text="getPropValue('rowValue', slotProps)?.[0].id"
        />
      </template>

      <template
        v-if="config.pluginType === 'datakit' && config.app === 'konnect'"
        #config-card-item-nodes="slotProps"
      >
        <DatakitConfigCardCanvas
          :item="slotProps.row"
          :plugin-data="slotProps.record"
          :schema="schema"
        />
      </template>
    </EntityBaseConfigCard>
  </div>
</template>

<script setup lang="ts">
import { PluginIcon } from '@kong-ui-public/entities-plugins-icon'
import {
  ConfigurationSchemaSection,
  ConfigurationSchemaType,
  EntityBaseConfigCard,
  InternalLinkItem,
  SupportedEntityType,
  useAxios,
  useErrors,
  useHelpers,
  useSchemaProvider,
} from '@kong-ui-public/entities-shared'
import { computed, onBeforeMount, ref } from 'vue'
import { omit } from 'lodash-es'

import useI18n from '../composables/useI18n'
import usePluginHelpers from '../composables/usePluginHelpers'
import { usePluginMetaData } from '../composables/usePluginMeta'
import { useReferenceEntityNames } from '../composables/useReferenceEntityNames'
import endpoints from '../plugins-endpoints'
import { PluginScope } from '../types'
import DatakitConfigCardCanvas from './free-form/plugins/datakit/DatakitConfigCardCanvas.vue'

import '@kong-ui-public/entities-shared/dist/style.css'

import type { ReferenceField } from '../composables/useReferenceEntityNames'
import type {
  ConfigurationSchema,
  PluginConfigurationSchema,
  RecordItem,
} from '@kong-ui-public/entities-shared'
import type { AxiosError } from 'axios'
import type { PropType } from 'vue'
import type { RouteLocationRaw } from 'vue-router'

import type { KongManagerPluginEntityConfig, KonnectPluginEntityConfig } from '../types'


const PLUGIN_CONFIG_KEY = 'config'

const emit = defineEmits<{
  (e: 'loading', isLoading: boolean): void
  (e: 'fetch:error', error: AxiosError): void
  (e: 'error:fetch-schema', error: AxiosError): void
  (e: 'fetch:success', data: Record<string, any>): void
  (e: 'navigation-click', data: string, direction: 'route' | 'consumer' | 'consumer_group' | 'service' | 'partial'): void
}>()

// Component props - This structure must exist in ALL entity components, with the exclusion of unneeded action props (e.g. if you don't need `canDelete`, just exclude it)
const props = defineProps({
  /** The base konnect or kongManger config. Pass additional config props in the shared entity component as needed. */
  config: {
    type: Object as PropType<KonnectPluginEntityConfig | KongManagerPluginEntityConfig>,
    required: true,
    validator: (config: KonnectPluginEntityConfig | KongManagerPluginEntityConfig): boolean => {
      if (!config || !['konnect', 'kongManager'].includes(config?.app)) return false
      if (config.app === 'konnect' && !config.controlPlaneId) return false
      if (config.app === 'kongManager' && typeof config.workspace !== 'string') return false
      if (!config.entityId || !config.pluginType) return false
      return true
    },
  },
  /**
   * External link for documentation that determines visibility of Documentation button
   */
  configCardDoc: {
    type: String,
    default: '',
    required: false,
  },
  showNameAsLink: {
    type: Boolean,
    default: false,
  },
  /**
   * Control visibility of card title content
   */
  hideTitle: {
    type: Boolean,
    default: false,
  },
  /** The type of the entity with which the plugin is associated */
  scopedEntityType: {
    type: String,
    required: false,
    default: '',
  },
  /** The id of the entity with which the plugin is associated */
  scopedEntityId: {
    type: String as PropType<string | null>,
    required: false,
    default: null,
  },
  /** Whether to expand partial in config */
  expandPartial: {
    type: Boolean,
    default: true,
  },
})

const { i18n: { t } } = useI18n()
const pluginMetaData = usePluginMetaData()
const { setFieldType } = usePluginHelpers()
const { getPropValue } = useHelpers()

const fetchUrl = computed<string>(() => {
  let url = endpoints.item[props.config.app]?.[props.scopedEntityType ? 'forEntity' : 'all']
    .replace(/{entityType}/gi, props.scopedEntityType)
    .replace(/{entityId}/gi, props.scopedEntityId ?? '')
    .concat(props.expandPartial ? '?expand_partials=true' : '')

  if (props.config.app === 'konnect') {
    const separator = props.expandPartial ? '&' : '?'
    url = url.concat(`${separator}__ui_data=true`)
  }

  return url
})

/**
 * KM-2996 rollout gate — see `showScopeName` on the config. Read through a computed so a host
 * that flips it once its flag service resolves re-renders the rows.
 */
const scopeNameEnabled = computed<boolean>(() => !!props.config.showScopeName)

// schema for the basic properties
const configSchema = computed((): ConfigurationSchema => {
  const customSchema: ConfigurationSchema = {}
  const apiSchema = schema.value?.fields || []

  for (let i = 0; i < apiSchema.length; i++) {
    const field = schema.value.fields[i] as Record<string, any>
    const key = Object.keys(field)?.[0]

    setFieldType(customSchema, key, field[key])
  }

  return {
    ...customSchema,
    instance_name: {
      section: ConfigurationSchemaSection.Basic,
      order: 1.5,
    },
    consumer: {
      label: scopeNameEnabled.value ? t('plugins.fields.consumer') : t('plugins.fields.consumer_id'),
      section: ConfigurationSchemaSection.Basic,
      order: 6,
    },
    route: {
      label: scopeNameEnabled.value ? t('plugins.fields.route') : t('plugins.fields.route_id'),
      section: ConfigurationSchemaSection.Basic,
      order: 6,
    },
    service: {
      label: scopeNameEnabled.value ? t('plugins.fields.service') : t('plugins.fields.service_id'),
      section: ConfigurationSchemaSection.Basic,
      order: 6,
    },
    consumer_group: {
      label: scopeNameEnabled.value ? t('plugins.fields.consumer_group') : t('plugins.fields.consumer_group_id'),
      section: ConfigurationSchemaSection.Basic,
      order: 6,
    },
    protocols: {
      type: ConfigurationSchemaType.BadgeTag,
      section: ConfigurationSchemaSection.Basic,
      order: 7,
    },
  }
})

const apiPluginSchema = computed((): Array<Record<string, any>> => {
  if (!schema.value?.fields) {
    return []
  }

  const configField = schema.value.fields?.find((rec: Record<string, any>) => {
    const key = Object.keys(rec)?.[0]

    return key === PLUGIN_CONFIG_KEY
  })

  return configField?.[PLUGIN_CONFIG_KEY]?.fields || []
})

// Schema for the plugin config section
const pluginConfigSchema = computed((): PluginConfigurationSchema => {
  const customSchema: PluginConfigurationSchema = {}

  if (!apiPluginSchema.value) {
    return customSchema
  }

  for (let i = 0; i < apiPluginSchema.value?.length; i++) {
    const field = apiPluginSchema.value[i] as Record<string, any>
    const key = Object.keys(field)?.[0]
    const rec = field[key]

    // prioritize required fields
    if (rec.required) {
      customSchema[key] = {
        order: 1,
      }
    }

    setFieldType(customSchema, key, rec)
  }

  return customSchema
})

const resolveRecord = (data: Record<string, any>): Record<string, any> => {
  const scopes: PluginScope[] | undefined = pluginMetaData.pluginMetaData[props.config.pluginType]?.scope

  // Missing `scope` indicates an unknown plugin. We'd better not touch the data.
  if (!scopes)
    return data

  return Object.fromEntries(Object.entries(data).filter(([key, value]) => {
    // If a scoped field is falsy (e.g., empty), and the plugin doesn't support that scope, remove it.
    // Keeping non-empty scoping fields in case, in the very rare case, we made a mistake in the metadata.
    if (value) return true

    if (key === 'service' && !scopes.includes(PluginScope.SERVICE))
      return false

    if (key === 'route' && !scopes.includes(PluginScope.ROUTE))
      return false

    if (key === 'consumer' && !scopes.includes(PluginScope.CONSUMER))
      return false

    if (key === 'consumer_group' && !scopes.includes(PluginScope.CONSUMER_GROUP))
      return false

    return true
  }))
}

const codeBlockRecordFormatter = (record: Record<string, any>) => {
  return omit(record, '__ui_data')
}

const { getMessageFromError } = useErrors()
const { axiosInstance } = useAxios(props.config?.axiosRequestConfig)

const { resolveReferenceNames, getReferenceName, isReferenceNameLoading } = useReferenceEntityNames({
  config: props.config,
  axiosInstance,
  onError: (err: AxiosError) => emit('fetch:error', err),
})

/**
 * With `showScopeName` on, the resolved name surfaces as a router-link with the id underneath for
 * reference, falling back to the bare id until (or unless) a name is available.
 * With it off, we keep the pre-KM-2996 behavior: the bare id as an emit-only button, no name lookup.
 */
const referenceLinkItem = (field: ReferenceField, id: string, getViewRoute?: (id: string) => RouteLocationRaw): RecordItem => ({
  key: id,
  value: scopeNameEnabled.value ? getReferenceName(field) || id : id,
  to: scopeNameEnabled.value ? getViewRoute?.(id) : undefined,
  subtitle: scopeNameEnabled.value && getReferenceName(field) ? id : undefined,
  subtitleLoading: scopeNameEnabled.value && isReferenceNameLoading(field),
  type: ConfigurationSchemaType.LinkInternal,
})

const handleFetchSuccess = (entity: Record<string, any>) => {
  emit('fetch:success', entity)

  // Names are only ever displayed via InternalLinkItem, so skip the lookups entirely otherwise.
  // Reads the flag at fetch time: a host that flips `showScopeName` after this point relabels the
  // rows and renders links, but shows ids until the card refetches.
  if (scopeNameEnabled.value && props.showNameAsLink) {
    resolveReferenceNames(entity)
  }
}

const schemaUrl = computed<string>(() => {
  let url = `${props.config.apiBaseUrl}${endpoints.form[props.config.app].pluginSchema}`

  if (props.config.app === 'konnect') {
    url = url.replace(/{controlPlaneId}/gi, props.config?.controlPlaneId || '')
  }

  return url
    .replace(/\/{workspace}/gi, props.config?.workspace ? `/${props.config.workspace}` : '')
    .replace(/{plugin}/gi, props.config.pluginType) // replace the plugin type
})

const schema = ref<Record<string, any>>({})
useSchemaProvider(schema)
const schemaLoading = ref(false)
const fetchSchemaError = ref('')
onBeforeMount(async () => {
  schemaLoading.value = true

  try {
    const { data } = await axiosInstance.get(schemaUrl.value)

    schema.value = data
  } catch (error: any) {
    fetchSchemaError.value = getMessageFromError(error)
    // Emit the error for the host app
    emit('error:fetch-schema', error)
  } finally {
    schemaLoading.value = false
  }
})
</script>

<style lang="scss" scoped>
.name-cell-wrapper {
  align-items: center;
  display: flex;

  .plugin-icon {
    margin-right: 12px;
  }

  .info-name {
    color: var(--kui-color-text-neutral-stronger, $kui-color-text-neutral-stronger);
    font-size: var(--kui-font-size-30, $kui-font-size-30);
    font-weight: 600;
    line-height: 20px;
  }
}
</style>
