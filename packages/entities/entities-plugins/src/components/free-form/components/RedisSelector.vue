<template>
  <component
    :is="borderless ? 'div' : ObjectField"
    v-if="useRedisPartial"
    v-bind="wrapperAttrs"
    class="redis-config-card"
    :class="{ 'redis-config-card--borderless': borderless }"
    data-testid="redis-config-card"
  >
    <!-- ObjectField renders the title in its collapsible header; the borderless (div) variant renders it here. -->
    <div
      v-if="borderless"
      class="redis-config-card-title"
    >
      {{ redisCardTitle }}
    </div>
    <!-- The record's own errors: the ObjectField variant shows them in its header -->
    <FieldErrors
      v-if="borderless"
      :errors="ownFieldErrors"
      :path="redisFieldPath"
    />
    <div
      class="redis-config-radio-group"
      data-testid="redis-config-radio-group"
    >
      <KRadio
        v-model="usePartial"
        card
        card-orientation="horizontal"
        data-testid="shared-redis-config-radio"
        :description="sharedRedisRadioDescription"
        :label="sharedRedisRadioLabel"
        :selected-value="true"
      >
        <KBadge
          v-if="isKonnectManagedRedisEnabled"
          appearance="success"
        >
          {{ t('redis.managed_ui.shared_configuration.badge') }}
        </KBadge>
      </KRadio>
      <KRadio
        v-model="usePartial"
        card
        card-orientation="horizontal"
        data-testid="dedicated-redis-config-radio"
        :description="dedicatedRedisRadioDescription"
        :label="dedicatedRedisRadioLabel"
        :selected-value="false"
      />
    </div>

    <!-- Using `v-show` instead of `v-if` to preserve component state and avoid re-fetching options when toggling between shared and dedicated configuration -->
    <div
      v-show="usePartial"
      class="shared-redis-config"
    >
      <div class="shared-redis-config-title">
        {{ t('redis.shared_configuration.title') }}
      </div>
      <!-- The selector is the field at `partials`: its errors (e.g. a partial that no longer exists) show here -->
      <FieldControl
        v-slot="{ error, errorMessage }"
        :exclude="otherPartialIndexes"
        name="$.partials"
      >
        <div
          class="redis-config-select"
          data-testid="redis-config-select"
        >
          <RedisConfigurationSelector
            :create-button-text="redisSelectorCreateButtonText"
            data-testid="redis-config-select-trigger"
            :error="error"
            :help="errorMessage || undefined"
            :is-konnect-managed-redis-enabled="isKonnectManagedRedisEnabled"
            :model-value="selectedRedisConfigItem"
            :placeholder="redisSelectorPlaceholderText"
            :redis-type="redisType"
            :show-create-button="!hideNewRedis"
            @error-change="onRedisSelectorFetchError"
            @toast="toaster"
            @update:model-value="redisConfigSelected"
          />
        </div>
      </FieldControl>
      <RedisConfigCard
        v-if="selectedRedisConfig"
        :config-fields="selectedRedisConfig"
      />
      <p
        v-if="sharedRedisConfigFetchError"
        class="redis-shared-config-error-message"
        data-testid="redis-config-fetch-error"
      >
        {{ getMessageFromError(sharedRedisConfigFetchError) }}
      </p>
    </div>
    <ObjectField
      v-if="!usePartial"
      v-bind="props"
      as-child
      class="redis-dedicated-config"
      :fields-order="redisFieldsOrder"
      :name="formRedisPath"
      :render-rules="redisRenderRules"
      reset-label-path="reset"
    />
  </component>
  <ObjectField
    v-else
    v-bind="props"
    :fields-order="redisFieldsOrder"
    hide-required-asterisk
    :name="formRedisPath"
    :render-rules="redisRenderRules"
  />
</template>

<script setup lang="ts">
import { FieldErrors, ObjectField, useField, useFormData } from '@kong-ui-public/freeform'
import type { RenderRules } from '@kong-ui-public/freeform'
import RedisConfigCard from './RedisConfigCard.vue'
import FieldControl from './FieldControl.vue'
import { createLatestRequestGuard } from '../latest-request-guard'
import { onBeforeMount, inject, computed, ref, watch } from 'vue'
import english from '../../../locales/en.json'
import { createI18n } from '@kong-ui-public/i18n'
import { useAxios, useErrors, type KongManagerBaseFormConfig, type KonnectBaseFormConfig } from '@kong-ui-public/entities-shared'
import type { RedisPartialType, Redis } from '../types'
import { FORMS_CONFIG, partialEndpoints, REDIS_PARTIAL_INFO } from '../const'
import { findPartialAt, isPartialAt, setPartialAt, type LinkedPartial } from '../redis-partials'
import { RedisConfigurationSelector } from '@kong-ui-public/entities-redis-configurations'
import '@kong-ui-public/entities-redis-configurations/dist/style.css'
import { useToaster } from '../../../composables/useToaster'

const { t } = createI18n<typeof english>('en-us', english)

// Redis configuration fields order
const redisFieldsOrder = [
  'host', 'port', 'database', 'username', 'password',
  'sentinel_master', 'sentinel_role', 'sentinel_nodes', 'sentinel_username', 'sentinel_password',
  'cluster_nodes', 'cluster_max_redirections', 'ssl', 'ssl_verify', 'server_name',
  'keepalive_backlog', 'keepalive_pool_size', 'timeout', 'read_timeout', 'send_timeout', 'connect_timeout',
  'connection_is_proxied', 'redis_proxy_type',
  'cloud_authentication',
]

const redisRenderRules: RenderRules = {
  dependencies: {
    'cloud_authentication.aws_cache_name': ['cloud_authentication.auth_provider', 'aws'],
    'cloud_authentication.aws_region': ['cloud_authentication.auth_provider', 'aws'],
    'cloud_authentication.aws_is_serverless': ['cloud_authentication.auth_provider', 'aws'],
    'cloud_authentication.aws_access_key_id': ['cloud_authentication.auth_provider', 'aws'],
    'cloud_authentication.aws_secret_access_key': ['cloud_authentication.auth_provider', 'aws'],
    'cloud_authentication.aws_assume_role_arn': ['cloud_authentication.auth_provider', 'aws'],
    'cloud_authentication.aws_role_session_name': ['cloud_authentication.auth_provider', 'aws'],

    'cloud_authentication.gcp_service_account_json': ['cloud_authentication.auth_provider', 'gcp'],

    'cloud_authentication.azure_client_id': ['cloud_authentication.auth_provider', 'azure'],
    'cloud_authentication.azure_client_secret': ['cloud_authentication.auth_provider', 'azure'],
    'cloud_authentication.azure_tenant_id': ['cloud_authentication.auth_provider', 'azure'],

    'cloud_authentication.oauth': ['cloud_authentication.auth_provider', 'oauth'],
    'cloud_authentication.oauth.username': ['cloud_authentication.oauth.grant_type', 'password'],
    'cloud_authentication.oauth.password': ['cloud_authentication.oauth.grant_type', 'password'],
  },
}


interface RedisSelectorProps {
  defaultRedisConfigItem?: string
  /** The partial type, by default the one of `redisPath` in the plugin schema's `supported_partials` */
  redisType?: RedisPartialType
  /** The field path of the Redis record, e.g. `$.config.redis`, by default the first Redis partial path */
  redisPath?: string
  /** Set by parent from plugin form config */
  isKonnectManagedRedisEnabled?: boolean
  /** Render the partial UI in a plain `div` instead of a collapsible record field */
  borderless?: boolean
}

const props = withDefaults(defineProps<RedisSelectorProps>(), {
  isKonnectManagedRedisEnabled: false,
})

const toaster = useToaster()

const redisPartialInfo = inject(REDIS_PARTIAL_INFO)
const isFormEditing = redisPartialInfo?.isEditing || false
const formRedisPath = computed(() => {
  if (props.redisPath) {
    return props.redisPath
  }
  if (redisPartialInfo?.redisPath?.value) {
    return '$.' + redisPartialInfo.redisPath.value
  }
  return '$.config.redis'
})
// The path of the plugin config the partial is linked at, e.g. `config.redis`
const partialPath = computed(() => formRedisPath.value.replace(/^\$\./, ''))
// The number of Redis partial paths of the plugin: with several, each partial is linked with its path
const partialPathCount = computed(() => redisPartialInfo?.redisPartials?.value.length ?? 1)
const redisType = computed(() => props.redisType
  || redisPartialInfo?.redisPartials?.value.find(partial => partial.path === partialPath.value)?.type
  || redisPartialInfo?.redisType?.value)
// controls the visibility of the redis partial selector
const useRedisPartial = computed(() => !!redisType.value)
const selectedRedisConfig = ref(null)
const usePartial = ref(!isFormEditing)
const { getMessageFromError } = useErrors()

const selectedRedisConfigItem = ref<string | undefined>(props.defaultRedisConfigItem)
// cache redis partial/redis fields in edition
// so that they are reusable when the user switches between partials
const redisFieldsSaved = ref<Redis>({})
const partialIdSaved = ref<string | undefined>()

// initialize getter and setter for redis partial/redis fields
// `partials` may link other partials at the other Redis partial paths of the plugin:
// only the one at this path is read and written here
const { value: partialValue } = useFormData<LinkedPartial[] | null | undefined>('$.partials')
const ownPartialId = computed(() => findPartialAt(partialValue.value, partialPath.value, partialPathCount.value)?.id)

// The indexes in `partials` of the partials at the other paths: their errors aren't about this selector
const otherPartialIndexes = computed(() => (partialValue.value ?? []).flatMap((partial, index) =>
  isPartialAt(partial, partialPath.value, partialPathCount.value) ? [] : [String(index)]))

/** Link the partial `id` at this path, or unlink the partial at this path without an `id` */
const setOwnPartial = (id: string | undefined) => {
  const partials = setPartialAt(partialValue.value, partialPath.value, id, partialPathCount.value)
  // An omitted field doesn't unlink the partials of an existing plugin: `null` does
  partialValue.value = partials.length ? partials : (isFormEditing ? null : undefined)
}

const { value: redisFieldsValue, hide, ownFieldErrors, path: redisFieldPath } = useField<Redis | undefined>(formRedisPath)

const formConfig: KonnectBaseFormConfig | KongManagerBaseFormConfig = inject(FORMS_CONFIG)!
// A Konnect Cloud Gateway can't create a Redis configuration here
const hideNewRedis = computed(() => formConfig.app === 'konnect' && (formConfig as { isCloudGateway?: boolean }).isCloudGateway === true)

const redisCardTitle = computed(() =>
  props.isKonnectManagedRedisEnabled ? t('redis.managed_ui.title') : t('redis.title'),
)

// ObjectField is multi-root and hides itself via `hide`, so `v-show` can't be used on the wrapper;
// only the borderless div needs to be hidden explicitly.
const wrapperAttrs = computed(() => props.borderless
  ? { style: hide?.value ? { display: 'none' } : undefined }
  : { name: formRedisPath.value, required: true, label: redisCardTitle.value })

const sharedRedisRadioDescription = computed(() =>
  props.isKonnectManagedRedisEnabled
    ? t('redis.managed_ui.shared_configuration.description')
    : t('redis.shared_configuration.description'),
)

const sharedRedisRadioLabel = computed(() =>
  props.isKonnectManagedRedisEnabled
    ? t('redis.managed_ui.shared_configuration.label')
    : t('redis.shared_configuration.label'),
)

const dedicatedRedisRadioDescription = computed(() =>
  props.isKonnectManagedRedisEnabled
    ? t('redis.managed_ui.dedicated_configuration.description')
    : t('redis.dedicated_configuration.description'),
)

const dedicatedRedisRadioLabel = computed(() =>
  props.isKonnectManagedRedisEnabled
    ? t('redis.managed_ui.dedicated_configuration.label')
    : t('redis.dedicated_configuration.label'),
)

const redisSelectorCreateButtonText = computed(() =>
  props.isKonnectManagedRedisEnabled ? t('redis.managed_ui.selector.create_new') : undefined,
)

const redisSelectorPlaceholderText = computed(() =>
  props.isKonnectManagedRedisEnabled ? t('redis.managed_ui.selector.placeholder') : undefined,
)

const sharedRedisConfigFetchError = ref<Error | null>(null)

// Bridges `RedisConfigurationSelector` `@error-change` into local state for the inline error `<p>`
const onRedisSelectorFetchError = (error: Error | null) => {
  sharedRedisConfigFetchError.value = error
}

/**
 * Build URL of getting one partial
 */
const getOnePartialUrl = (partialId: string | number): string => {
  let url = `${formConfig.apiBaseUrl}${partialEndpoints[formConfig.app].getOne}`

  if (formConfig.app === 'konnect') {
    url = url.replace(/{controlPlaneId}/gi, formConfig?.controlPlaneId || '')
  }

  url = url
    .replace(/\/{workspace}/gi, formConfig?.workspace ? `/${formConfig.workspace}` : '')
    .replace(/{id}/gi, String(partialId)) // Always replace the id when editing

  return url
}

const { axiosInstance } = useAxios(formConfig?.axiosRequestConfig)

/**
 * When redis partial is selected, update the form field
 */
const handleFormRedisPartialData = () => {
  if (usePartial.value) {
    // when redis partial is selected, update the form field
    if (partialIdSaved.value) {
      setOwnPartial(partialIdSaved.value)
      selectedRedisConfigItem.value = partialIdSaved.value
      // unset redis fields in the form
      redisFieldsValue!.value = undefined
    }
    // save redis Fields
    if (redisFieldsValue?.value) {
      redisFieldsSaved.value = redisFieldsValue.value
    }
  } else {
    if (Object.keys(redisFieldsSaved.value).length) {
      redisFieldsValue!.value = redisFieldsSaved.value
    }
    // save redis partial
    if (ownPartialId.value) {
      partialIdSaved.value = ownPartialId.value
    }
    // unset redis partial value in the form
    setOwnPartial(undefined)
  }
}

// Only the response of the latest selection may update the config card
const partialRequestGuard = createLatestRequestGuard()

const redisConfigSelected = async (val: string | undefined) => {
  // Clear select so previous selct isnt left selected
  if (!val) {
    partialRequestGuard.invalidate()
    selectedRedisConfigItem.value = undefined
    selectedRedisConfig.value = null
    setOwnPartial(undefined)
    return
  }

  selectedRedisConfigItem.value = val
  setOwnPartial(val)
  partialIdSaved.value = val

  // unset redis fields in the form
  redisFieldsValue!.value = undefined
  // show all fields in the same level
  const isCurrent = partialRequestGuard.start()
  // Don't keep showing the previous partial's card while this one loads (or if it fails to load)
  selectedRedisConfig.value = null
  try {
    // a partial created a moment ago can still answer 404, which is handled below
    const configRes = await axiosInstance.get(getOnePartialUrl(val), { konnect: { bypassGlobal404Handler: true } } as any)
    if (!isCurrent()) return
    if (configRes.data.config) {
      const flattenedConfigRes = Object.assign(configRes.data, configRes.data.config)
      delete flattenedConfigRes.config
      selectedRedisConfig.value = flattenedConfigRes
    }
  } catch (error) {
    console.error(error)
  }
}

watch(() => usePartial.value, () => {
  handleFormRedisPartialData()
})

onBeforeMount(() => {
  if (props.defaultRedisConfigItem || ownPartialId.value) {
    const defaultRedisConfigItem = props.defaultRedisConfigItem || ownPartialId.value
    redisConfigSelected(defaultRedisConfigItem)
    usePartial.value = true
  } else if (redisFieldsValue?.value) {
    redisFieldsSaved.value = redisFieldsValue.value
  }
})

watch(() => hide?.value, (newHide) => {
  // If not using partial, do nothing
  if (!usePartial.value) return

  if (newHide && ownPartialId.value) {
    // If the field is being hidden, clear the partial value
    setOwnPartial(undefined)
  } else if (!newHide) {
    // If the field is being shown again, restore the partial value
    if (partialIdSaved.value) {
      redisConfigSelected(partialIdSaved.value)
    }
  }
})
</script>

<style lang="scss" scoped>
.redis-config-card {
  :deep(.form-group:last-child) {
    margin-bottom: 0;
  }

  :deep(.radio-card-wrapper) {
    box-sizing: border-box;
  }

}

// Title for the borderless (div) variant.
.redis-config-card-title {
  font-size: var(--kui-font-size-40, $kui-font-size-40);
  font-weight: var(--kui-font-weight-semibold, $kui-font-weight-semibold);
  margin-bottom: var(--kui-space-60, $kui-space-60);
}

.shared-redis-config-title {
  font-weight: var(--kui-font-weight-semibold, $kui-font-weight-semibold);
  line-height: var(--kui-line-height-30, $kui-line-height-30);
  margin-bottom: var(--kui-space-40, $kui-space-40);
}

.redis-config-radio-group {
  box-sizing: border-box;
  display: flex;
  gap: var(--kui-space-40, $kui-space-40);
  margin-bottom: var(--kui-space-40, $kui-space-40);
}

.redis-config-select {
  margin: var(--kui-space-60, $kui-space-60) 0;
}

.redis-shared-config-error-message {
  color: var(--kui-color-text-danger, $kui-color-text-danger);
}
</style>

<style lang="scss">
// Not scoped: the ObjectField card has several roots, so it doesn't get the scope attribute.
// The card already shows the record's own errors, in either mode.
.redis-dedicated-config > .ff-field-errors {
  display: none;
}
</style>
