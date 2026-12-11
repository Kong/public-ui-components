<template>
  <div
    class="kong-ui-entities-plugin-form-container"
    :class="{
      'new-form-layout': usesFreeformLayout,
      'sticky-form-actions': stickyActions,
      'has-error-summary': stickyActions && fieldErrors.hasErrors.value,
      'has-form-error': stickyActions && !!errorMessage,
    }"
    :style="stickyActionsStyle"
  >
    <KSkeleton
      v-if="schemaLoading"
      type="form"
    />

    <KEmptyState
      v-else-if="fetchSchemaError"
      :action-button-visible="false"
      data-testid="plugin-form-schema-error"
      icon-variant="error"
    >
      <template #default>
        <h3>
          {{ t('errors.load_schema') }}
        </h3>
      </template>
    </KEmptyState>

    <EntityBaseForm
      v-else
      :can-submit="canSubmit"
      :config="config"
      :edit-id="pluginId"
      :entity-type="SupportedEntityType.Plugin"
      :error-message="errorMessage"
      :fetch-url="fetchUrl"
      :form-fields="getRequestBody"
      :is-readonly="form.isReadonly"
      no-validate
      :wrapper-component="noCardWrapper ? 'div' : undefined"
      @cancel="handleClickCancel"
      @fetch:error="(err: any) => $emit('error', err)"
      @fetch:success="initForm"
      @loading="(val: boolean) => $emit('loading', val)"
    >
      <!-- Having a hidden form here allows us to @submit like a native html form -->
      <form
        hidden
        @submit="saveFormData"
      />

      <template v-if="treatAsCredential">
        <CredentialConfigurationForm
          v-if="loadedSchema && (formType === EntityBaseFormType.Create || record)"
          :config="config"
          :credential-type="(pluginType as CredentialType)"
          :editing="formType === EntityBaseFormType.Edit"
          :record="record"
          :schema="loadedSchema"
          @update:loading="(val: boolean) => formLoading = val"
          @update:model-value="handleCredentialUpdate"
        />
      </template>

      <PluginEntityForm
        v-else-if="loadedSchema?.fields"
        :config="config"
        :developer="developer"
        :editing="formType === EntityBaseFormType.Edit"
        :enable-vault-secret-picker="props.enableVaultSecretPicker"
        :plugin-name="pluginType"
        :raw-schema="loadedSchema"
        :record="record"
        :scope-options="scopeOptions"
        :source-plugin="clonedSourcePlugin ?? undefined"
        @click:create-entity="(payload: EntityCreateEvent) => $emit('click:create-entity', payload)"
        @click:learn-more="(entity: string) => $emit('click:learn-more', entity)"
        @global-action="(name: GlobalAction, payload: any) => $emit('globalAction', name, payload)"
        @model-updated="handleUpdate"
        @validity-change="handleValidityChange"
      />

      <template #form-actions>
        <!-- if isWizardStep is true we don't want any buttons displayed (default EntityBaseForm buttons included) -->
        <div v-if="isWizardStep" />
        <PluginFormActionsWrapper
          v-else
          :teleport-target="actionsTeleportTarget"
        >
          <div
            ref="actions"
            class="plugin-form-actions"
          >
            <KButton
              v-if="!hideViewConfigAction"
              appearance="tertiary"
              :data-testid="`plugin-${isEditing ? 'edit' : 'create'}-form-view-configuration`"
              @click="toggle()"
            >
              {{ t('actions.view_configuration') }}
            </KButton>
            <KButton
              appearance="secondary"
              class="form-action-button"
              :data-testid="`plugin-${isEditing ? 'edit' : 'create'}-form-cancel`"
              :disabled="form.isReadonly"
              @click="handleClickCancel"
            >
              {{ t('actions.cancel') }}
            </KButton>
            <KButton
              appearance="primary"
              :data-testid="`plugin-${isEditing ? 'edit' : 'create'}-form-submit`"
              :disabled="!canSubmit || form.isReadonly"
              type="submit"
              @click="saveFormData"
            >
              {{ t('actions.save') }}
            </KButton>
          </div>
        </PluginFormActionsWrapper>
      </template>
    </EntityBaseForm>

    <KSlideout
      :close-on-blur="false"
      data-testid="form-view-configuration-slideout"
      :has-overlay="false"
      :offset-top="60"
      :title="t('view_configuration.title')"
      :visible="isToggled"
      @close="toggle"
    >
      <div>
        {{ t('view_configuration.message') }}
      </div>
      <KTabs
        v-model="configTab"
        data-testid="form-view-configuration-slideout-tabs"
        :tabs="tabs"
      >
        <template #json>
          <JsonCodeBlock
            :config="config"
            :entity-record="viewConfigurationRecord"
            :fetcher-url="submitUrl"
            :request-method="props.pluginId ? 'put' : 'post'"
          />
        </template>
        <template #yaml>
          <YamlCodeBlock
            :deck-callout-preference-key="isDeckEnabled ? deckCalloutPreferenceKey : undefined"
            :entity-record="viewConfigurationRecord"
            @deck-callout:click-cta="configTab = '#deck'"
          />
        </template>
        <template #terraform>
          <TerraformCodeBlock
            :credential-type="credentialType"
            :entity-record="viewConfigurationRecord"
            :entity-type="SupportedEntityType.Plugin"
          />
        </template>
        <template #deck>
          <div
            v-if="Boolean(deckCustomizationOptions)"
            class="button-customize-deck-wrapper"
          >
            <KButton
              appearance="secondary"
              class="button-customize-deck"
              @click="isDeckCustomizationVisible = true"
            >
              {{ t('plugins.form.button_deck_customize') }}
            </KButton>
          </div>

          <DeckCodeBlock
            :app="config.app"
            :control-plane-name="config.app === 'konnect' ? config.controlPlaneName : undefined"
            :customization-options="deckCustomizationOptions"
            :entity-record="viewConfigurationRecord"
            :entity-type="SupportedEntityType.Plugin"
            :geo-api-server-url="config.app === 'konnect' ? config.geoApiServerUrl : undefined"
            :is-customization-modal-visible="isDeckCustomizationVisible"
            :kong-admin-api-url="config.app === 'kongManager' ? config.apiBaseUrl : undefined"
            :workspace="config.workspace || undefined"
            @customization-close="isDeckCustomizationVisible = false"
          />
        </template>
      </KTabs>
    </KSlideout>
  </div>
</template>

<script setup lang="ts">
import {
  EntityBaseForm,
  EntityBaseFormType,
  JsonCodeBlock,
  TerraformCodeBlock,
  YamlCodeBlock,
  DeckCodeBlock,
  SupportedEntityType,
  useAxios,
  useBaseFormDeckOptions,
  useErrors,
  useHelpers,
} from '@kong-ui-public/entities-shared'
import '@kong-ui-public/entities-shared/dist/style.css'
import type { Tab } from '@kong/kongponents'
import { isAxiosError, type AxiosError, type AxiosResponse } from 'axios'
import { computed, onBeforeMount, provide, reactive, ref, toRef, useTemplateRef, type PropType, inject } from 'vue'
import { useRouter } from 'vue-router'
import composables from '../composables'
import { CREDENTIAL_METADATA, CREDENTIAL_SCHEMAS, PLUGIN_METADATA } from '../definitions/metadata'
import endpoints from '../plugins-endpoints'
import {
  PluginScope,
  type KongManagerPluginFormConfig,
  type KonnectPluginFormConfig,
  type PluginFormFields,
  type PluginFormState,
  type PluginOrdering,
  type CredentialType,
  type PluginValidityChangeEvent,
  type EntityCreateEvent,
} from '../types'
import type { FreeFormPluginData, RedisPartialPath } from './free-form/types'
import type { PluginScopeEntityField, PluginScopeName, PluginScopeOptions } from './free-form/types'
import { REFERENCE_FIELD_CONFIG } from '../composables/useReferenceEntityNames'
import CredentialConfigurationForm from './CredentialConfigurationForm.vue'
import PluginEntityForm from './PluginEntityForm.vue'
import PluginFormActionsWrapper from './PluginFormActionsWrapper.vue'
import { usePluginFormFieldErrors } from './free-form/field-errors'
import { PLUGIN_FORM_AGENT_VALIDATE } from './free-form/agent'
import type { PluginFormValidateResult } from './free-form/agent'
import { getPluginConfig } from './free-form/plugin-registry'
import cloneDeep from 'lodash-es/cloneDeep'
import isEqual from 'lodash-es/isEqual'
import unset from 'lodash-es/unset'
import { REDIS_PARTIAL_INFO } from '../components/free-form/const'
import { findPartialAt, getRedisPartialPaths, type LinkedPartial } from './free-form/redis-partials'
import { useStickyLayers, type GlobalAction } from '@kong-ui-public/freeform'
import { BEFORE_SAVE_KEY } from './const'
import { PLUGIN_FORM_LAYOUT_STATE } from '@kong-ui-public/entities-shared'
import { FEATURE_FLAGS as PLUGIN_FEATURE_FLAGS, USE_SECRET_INPUT_KEY } from '../constants'

type Permissions = 'canRetrieve' | 'canEdit' | 'canDelete'
type ScopedEntityPermission = Partial<Record<Permissions, boolean>>
type ScopedEntitiesPermissions = Partial<Record<PluginScopeName, ScopedEntityPermission>>

const enabledClonedPlugin = inject<boolean>(PLUGIN_FEATURE_FLAGS.KM_2485_CLONED_PLUGINS, false)
const usesFreeformLayout = ref(false)

provide(PLUGIN_FORM_LAYOUT_STATE, usesFreeformLayout)

const emit = defineEmits<{
  (e: 'cancel'): void
  (e: 'error:fetch-schema', error: AxiosError): void
  (e: 'error', error: AxiosError): void
  (e: 'loading', isLoading: boolean): void
  (e: 'update', data: Record<string, any>): void
  (e: 'model-updated',
    payload: {
      model: Record<string, any>
      data: Record<string, any>
      resourceEndpoint: string
    }
  ): void
  (e: 'globalAction', name: GlobalAction, payload: any): void
  (e: 'click:create-entity', payload: EntityCreateEvent): void
  (e: 'click:learn-more', entity: string): void
}>()

// Component props - This structure must exist in ALL entity components, with the exclusion of unneeded action props (e.g. if you don't need `canDelete`, just exclude it)
const props = defineProps({
  /** The base konnect or kongManger config. Pass additional config props in the shared entity component as needed. */
  config: {
    type: Object as PropType<KonnectPluginFormConfig | KongManagerPluginFormConfig>,
    required: true,
    validator: (config: KonnectPluginFormConfig | KongManagerPluginFormConfig): boolean => {
      if (!config || !['konnect', 'kongManager'].includes(config?.app)) return false
      if (config.app === 'konnect' && !config.controlPlaneId) return false
      if (config.app === 'kongManager' && typeof config.workspace !== 'string') return false
      return true
    },
  },
  /** The plugin schema to be used to generate the form
   * Ex. 'acl'
   */
  pluginType: {
    type: String,
    required: true,
  },
  /** The ID of a specific plugin instance. If a valid Plugin ID is provided, it will put the form in Edit mode instead of Create */
  pluginId: {
    type: String as PropType<string | null>,
    default: null,
  },

  /** Disable scope selection due to the plugin is configured under an entity */
  disableScopeSelection: {
    type: Boolean,
    default: false,
  },

  /** Credentials use */
  credential: {
    type: Boolean,
    default: false,
  },

  /** For Kong Manager portal developers */
  developer: {
    type: Boolean,
    default: false,
  },

  /** Don't render buttons and allow the host app to handle submitting the payload */
  isWizardStep: {
    type: Boolean,
    default: false,
  },

  /**
   * Allow teleporting the action buttons to the specified div.
   */
  actionsTeleportTarget: {
    type: String,
    default: '',
  },

  /**
   * Control if the form is wrapped in KCard or not.
   */
  noCardWrapper: {
    type: Boolean,
    default: false,
  },

  /**
   * Control if the View Configuration action button is hidden.
   */
  hideViewConfigAction: {
    type: Boolean,
    default: false,
  },

  /**
   * Control if the vault secret picker is enabled for applicable fields. (referenceable = true)
   */
  enableVaultSecretPicker: {
    type: Boolean,
    default: false,
  },

  /** Opt in to SecretInput for generic encrypted free-form fields; purpose-specific password forms migrate directly. */
  useSecretInput: {
    type: Boolean,
    default: false,
  },

  /**
   * Custom loaded schema for the plugin
   */
  schema: {
    type: Object as PropType<Record<string, any>>,
    default: null,
  },
  scopedEntitiesPermissions: {
    type: Object as PropType<ScopedEntitiesPermissions>,
    default: null,
  },
})

const router = useRouter()
const { i18n: { t } } = composables.useI18n()
const { getMessageFromError } = useErrors()
const { objectsAreEqual } = useHelpers()

const { axiosInstance } = useAxios(props.config?.axiosRequestConfig)

const { getClonedPlugin: fetchClonedPluginDetail } = composables.useCustomPluginApi({
  axiosInstance: useAxios({
    ...(props.config?.axiosRequestConfig ?? {}),
    konnect: { bypassGlobal404Handler: true }, // force bypassGlobal404Handler for this call
  } as any).axiosInstance,
  apiBaseUrl: props.config.apiBaseUrl,
  app: props.config.app,
  workspace: (props.config as KongManagerPluginFormConfig).workspace,
  controlPlaneId: (props.config as KonnectPluginFormConfig).controlPlaneId,
})

const isToggled = ref(false)
const isEditing = computed(() => !!props.pluginId)
const formType = computed((): EntityBaseFormType => props.pluginId ? EntityBaseFormType.Edit : EntityBaseFormType.Create)
const loadedSchema = ref<Record<string, any> | undefined>(undefined)
const treatAsCredential = computed((): boolean => !!(props.credential && props.config.entityId))
const record = ref<Record<string, any> | undefined>(undefined)
// The paths of the plugin config a Redis partial can be linked at, with their partial type (CE/EE)
const pluginRedisPartials = ref<RedisPartialPath[]>([])
const pluginPartialType = computed(() => pluginRedisPartials.value[0]?.type)
const pluginRedisPath = computed<string | undefined>(() => pluginRedisPartials.value[0]?.path)

const clonedSourcePlugin = ref<string | null>(null)

const enableFieldErrors = inject<boolean>(PLUGIN_FEATURE_FLAGS.KM_3728_PLUGIN_FORM_FIELD_ERRORS, false)

// A failed save shows its errors on the fields, listed in an error summary (both by the layout's form).
// Credentials and opted-out plugins (Datakit) keep the one message.
const fieldErrors = usePluginFormFieldErrors(() => enableFieldErrors
  && !treatAsCredential.value
  && getPluginConfig(clonedSourcePlugin.value ?? props.pluginType)?.fieldErrors !== false)

// With the field errors, the actions stay at the bottom of the viewport while the form scrolls,
// unless the host renders them elsewhere
const stickyActions = computed(() => enableFieldErrors && !props.isWizardStep && !props.actionsTeleportTarget)
const actionsRef = useTemplateRef<HTMLElement>('actions')

// Used by both the plugin form (`PluginEntityForm`) and the credential form
provide(USE_SECRET_INPUT_KEY, toRef(props, 'useSecretInput'))

provide(REDIS_PARTIAL_INFO, {
  redisType: pluginPartialType,
  redisPath: pluginRedisPath,
  redisPartials: pluginRedisPartials,
  isEditing: isEditing.value,
})

const beforeSaveCallbacks: Array<() => boolean> = []
provide(BEFORE_SAVE_KEY, (cb: () => boolean) => {
  beforeSaveCallbacks.push(cb)
  return () => {
    const i = beforeSaveCallbacks.indexOf(cb)
    if (i !== -1) beforeSaveCallbacks.splice(i, 1)
  }
})

const isDeckCustomizationVisible = ref(false)

const {
  isDeckEnabled,
  deckCustomizationOptions,
  deckCalloutPreferenceKey,
} = useBaseFormDeckOptions(
  () => props.config,
  SupportedEntityType.Plugin,
)

const formLoading = ref(false)
const formFieldsOriginal = reactive<PluginFormFields>({
  enabled: true,
  protocols: [],
  tags: [],
})

const form = reactive<PluginFormState>({
  fields: {
    enabled: true,
    protocols: [],
    tags: [],
  },
  isReadonly: false,
  clientErrorMessage: '',
  serverErrorMessage: '',
})

const tabs = ref<Tab[]>([
  {
    title: t('view_configuration.json'),
    hash: '#json',
  },
  {
    title: t('view_configuration.yaml'),
    hash: '#yaml',
  },
])

// terraform only supported in konnect
if (props.config.app === 'konnect') {
  // insert terraform as the second option
  tabs.value.splice(1, 0, {
    title: t('view_configuration.terraform'),
    hash: '#terraform',
  })
}

if (isDeckEnabled.value) {
  tabs.value.push({
    title: t('view_configuration.deck'),
    hash: '#deck',
  })
}

const configTab = ref(tabs.value[0].hash)

const fetchUrl = computed((): string => {
  if (treatAsCredential.value) { // credential
    let submitEndpoint = endpoints.form[props.config.app].credential[formType.value]

    // replace resource endpoint for credentials
    submitEndpoint = submitEndpoint.replace(/{resourceEndpoint}/gi, resourceEndpoint.value)

    return submitEndpoint
  }

  let endpoint: string

  // plugin
  if (props.config.entityType && props.config.entityId) {
    endpoint = endpoints.form[props.config.app].edit.forEntity
      .replace(/{entityType}/gi, props.config.entityType)
      .replace(/{entityId}/gi, props.config.entityId)
  } else {
    endpoint = endpoints.form[props.config.app].edit.all
  }

  // UI data is currently only available on Konnect
  if (props.config.app === 'konnect' && PLUGIN_METADATA[props.pluginType]?.useUIData) {
    return `${endpoint}?__ui_data=true`
  }

  return endpoint
})

const toggle = (): void => {
  isToggled.value = !isToggled.value
}

// The consumer of the credential
const credentialConsumerId = computed((): string | undefined =>
  (props.config.entityType === 'consumers' && props.config.entityId) || record.value?.consumer?.id,
)

// This is specifically used for credential plugins and portal developer plugins
// To create an 'ACL' credential we will end up submitting to a URL like: /<entityType>/<entityId>/acl
const resourceEndpoint = computed((): string => {
  const entityPath: string = props.developer ? 'developers' : 'consumers'

  const type = CREDENTIAL_METADATA[props.pluginType]?.endpoint || '/plugins'

  return `${entityPath}/${props.config.entityId}${props.developer ? '/credentials' : ''}${type}`
})

// The scope options of the free-form layout
const scopeOptions = computed((): PluginScopeOptions => {
  const pluginType = clonedSourcePlugin.value ?? props.pluginType
  const supportsScope = (scope: PluginScope) => PLUGIN_METADATA[pluginType]?.scope.includes(scope) ?? true
  const supported: Record<PluginScopeName, boolean> = {
    service: supportsScope(PluginScope.SERVICE),
    route: supportsScope(PluginScope.ROUTE),
    consumer: supportsScope(PluginScope.CONSUMER),
    consumer_group: !props.config.disableConsumerGroupScope && supportsScope(PluginScope.CONSUMER_GROUP),
  }
  const scopeNames = (Object.keys(REFERENCE_FIELD_CONFIG) as PluginScopeName[]).filter(name => supported[name])

  // The entity the plugin is created or edited under
  const focusedScope = props.config.entityId
    ? scopeNames.find(name => REFERENCE_FIELD_CONFIG[name].entityType === props.config.entityType)
    : undefined

  const getDisabledTooltip = (scopeSelectionDisabled: boolean, dataRetrieveDisabled: boolean, scope: string) => {
    if (scopeSelectionDisabled) {
      return t('plugins.form.disable_source_scope_change', { scope })
    } else if (dataRetrieveDisabled) {
      return t('plugins.form.disable_data_retrieving', { scope })
    }
    return ''
  }

  const scopeTexts: Record<PluginScopeName, { label: string, help: string, plural: string }> = {
    service: {
      label: t('plugins.form.scoping.gateway_service.label'),
      help: t('plugins.form.scoping.gateway_service.help'),
      plural: t('plugins.form.scoping.gateway_service.plural'),
    },
    route: {
      label: t('plugins.form.scoping.route.label'),
      help: t('plugins.form.scoping.route.help'),
      plural: t('plugins.form.scoping.route.plural'),
    },
    consumer: {
      label: t('plugins.form.scoping.consumer.label'),
      help: t('plugins.form.scoping.consumer.help'),
      plural: t('plugins.form.scoping.consumer.plural'),
    },
    consumer_group: {
      label: t('plugins.form.scoping.consumer_group.label'),
      help: t('plugins.form.scoping.consumer_group.help'),
      plural: t('plugins.form.scoping.consumer_group.plural'),
    },
  }

  // The entity keys to search and show
  const searchFields: Record<PluginScopeName, string[]> = {
    service: ['name', 'id'],
    route: ['name', 'id'],
    consumer: ['username', 'custom_id', 'id'],
    consumer_group: ['name', 'id'],
  }

  const entityFields = scopeNames.map((name): PluginScopeEntityField => {
    const { entityType: entity, nameField } = REFERENCE_FIELD_CONFIG[name]
    // disable the selection if the plugin is configured under this entity
    const scopeSelectionDisabled = focusedScope === name && props.disableScopeSelection
    const dataRetrieveDisabled = props.scopedEntitiesPermissions?.[name]?.canRetrieve === false

    return {
      name,
      entity,
      label: scopeTexts[name].label,
      placeholder: t('plugins.form.scoping.placeholder'),
      help: scopeTexts[name].help,
      labelField: nameField,
      fields: searchFields[name],
      disabled: scopeSelectionDisabled || dataRetrieveDisabled,
      disabledTooltip: getDisabledTooltip(scopeSelectionDisabled, dataRetrieveDisabled, entity),
    }
  })

  // TODO: correct string concat
  // e.g. "Specific Gateway Services, Routes, Consumers, and/or Consumer Groups"
  const plurals = scopeNames.map(name => scopeTexts[name].plural)
  const leadingPlurals = plurals.slice(0, -2)
  const trailingText = plurals.slice(-2).join(`${leadingPlurals.length > 0 ? ',' : ''} and/or `)
  const scopedDescription = `Specific ${[...leadingPlurals, trailingText].join(', ')}`

  return {
    disabled: props.disableScopeSelection,
    global: {
      label: t('plugins.form.scoping.global.label'),
      description: t('plugins.form.scoping.global.help'),
    },
    scoped: entityFields.length
      ? { label: t('plugins.form.scoping.label'), description: scopedDescription }
      : undefined,
    entityFields,
    defaults: focusedScope ? { [focusedScope]: { id: props.config.entityId! } } : {},
  }
})

const changesExist = computed(() => {
  // Credential fields are flat, plugin fields are nested (e.g. `config`)
  return treatAsCredential.value
    ? !objectsAreEqual(form.fields, formFieldsOriginal, true)
    : !isEqual(form.fields, formFieldsOriginal)
})

/**
 * Is the form submit button enabled?
 * If the form.fields and formFieldsOriginal are equal when editing, return false
 */
const canSubmit = computed((): boolean => !schemaLoading.value && !formLoading.value && (formType.value === EntityBaseFormType.Create || changesExist.value))

const dynamicOrdering = ref<PluginOrdering>()
// Store the existing record when editing
const initForm = (data: Record<string, any>): void => {
  // FIXME: This is a workaround for the issue FTI-6248, it should be replaced with a better solution
  // When editing a credential, if the user saves the password without changing it, the password will be changed to the hashed password returned by the backend
  // The modification here is to force users to reset the password
  if (props.credential && data.password) {
    data.password = ''
  }

  dynamicOrdering.value = data?.ordering
  record.value = data
}

const submitPayload = ref<Record<string, any>>({})
const baselineSet = ref(false)

// Replace the baseline used to detect changes
const setBaseline = (fields: Record<string, any>) => {
  Object.keys(formFieldsOriginal).forEach((key) => delete formFieldsOriginal[key as keyof PluginFormFields])
  Object.assign(formFieldsOriginal, cloneDeep(fields))
}

// fired whenever the plugin form data is modified
const handleUpdate = (data: FreeFormPluginData) => {
  // The free-form layout always emits `enabled`, `protocols` and `tags`
  form.fields = { ...data, id: record.value?.id || undefined } as PluginFormFields

  // The first emission is the form's initial value, use it as the baseline for change detection.
  // After a save, `saveFormData` updates the baseline with the saved values.
  if (!baselineSet.value) {
    baselineSet.value = true
    setBaseline(form.fields)
  }

  submitPayload.value = data

  // wizard relies on model-updated since action buttons are hidden
  if (props.isWizardStep) {
    emit('model-updated', {
      model: form.fields,
      data,
      resourceEndpoint: resourceEndpoint.value,
    })
  }
}

// fired whenever the credential form data is modified
const handleCredentialUpdate = (model: Record<string, any>) => {
  form.fields = { ...form.fields, ...model, id: record.value?.id || undefined }

  // The first emission is the form's initial value, use it as the baseline for change detection.
  // After a save, `saveFormData` updates the baseline with the saved values.
  if (!baselineSet.value) {
    baselineSet.value = true
    setBaseline(form.fields)
  }

  const original: Record<string, any> = formFieldsOriginal
  const isEmpty = (value: unknown): boolean => value == null || value === ''

  // The form emits `null` for every empty field. Only submit those that are explicitly cleared,
  // i.e. had a value in the baseline, and send them as `null`.
  // An empty field without a baseline value is left out, e.g. the password blanked on edit (FTI-6248).
  submitPayload.value = Object.fromEntries(
    Object.entries(model)
      .filter(([key, value]) => !isEmpty(value) || !isEmpty(original[key]))
      .map(([key, value]) => [key, isEmpty(value) ? null : value]),
  )

  if (props.isWizardStep) {
    emit('model-updated', {
      model: form.fields,
      data: submitPayload.value,
      resourceEndpoint: resourceEndpoint.value,
    })
  }
}

const clientSideErrors = ref(new Map<string, Error | string>())
const errorMessage = computed((): string => {
  return [form.clientErrorMessage, form.serverErrorMessage].filter(Boolean).join('; ')
})

// The sticky actions can save from anywhere in a long form, so the one message of a failed
// save (`form-error`) stays right on them, and the error summary right on it
const { bottoms: stickyBottoms } = useStickyLayers({
  enabled: stickyActions,
  root: () => actionsRef.value?.closest('form'),
  layers: [
    { selector: ':scope > .form-actions' },
    { selector: ':scope > .form-error', shows: () => !!errorMessage.value },
    { selector: '.ff-error-summary-container', shows: () => fieldErrors.hasErrors.value },
  ],
})
const stickyActionsStyle = computed(() => {
  if (!stickyActions.value) {
    return undefined
  }
  const [, formErrorBottom, errorSummaryBottom] = stickyBottoms.value
  return {
    '--kong-ui-plugin-form-actions-height': `${formErrorBottom}px`,
    '--kong-ui-plugin-form-error-summary-bottom': `${errorSummaryBottom}px`,
  }
})

const handleValidityChange = (event: PluginValidityChangeEvent) => {
  if (event.valid) {
    clientSideErrors.value.delete(event.model)
  } else {
    clientSideErrors.value.set(event.model, event.error!)
  }

  form.clientErrorMessage = [...clientSideErrors.value.entries()]
    .map(([model, error]) => `${model}: ${typeof error === 'string' ? error : getMessageFromError(error)}`)
    .join('; ')

  if (form.clientErrorMessage) {
    form.serverErrorMessage = ''
  }
}

/**
 * ---------------
 * Actions
 * ---------------
 */
const handleClickCancel = (): void => {
  if (props.config.cancelRoute) {
    router.push(props.config.cancelRoute)
  } else {
    emit('cancel')
  }
}

/*
 * ---------------
 * Saving
 * ---------------
 */

/**
 * Build the submit URL
 */
const submitUrl = computed((): string => {
  const isScoped = props.config.entityType && props.config.entityId && !props.developer
  // plugin endpoint vs credential endpoint
  const submitEndpoint = !treatAsCredential.value
    ? endpoints.form[props.config.app][formType.value][isScoped ? 'forEntity' : 'all']
    : endpoints.form[props.config.app].credential[formType.value]

  let url = `${props.config.apiBaseUrl}${submitEndpoint}`

  if (props.config.app === 'konnect') {
    url = url.replace(/{controlPlaneId}/gi, props.config.controlPlaneId || '')
  }

  // replace workspace
  url = url.replace(/\/{workspace}/gi, props.config.workspace ? `/${props.config.workspace}` : '')
  // replace resource endpoint for credentials
  url = url.replace(/{resourceEndpoint}/gi, resourceEndpoint.value)
  // Always replace the id when editing
  url = url.replace(/{id}/gi, props.pluginId ?? '')
  // replace entityType and entityId if scoped
  url = url.replace(/{entityType}/gi, props.config.entityType || '')
  url = url.replace(/{entityId}/gi, props.config.entityId || '')

  return url
})

const isCustomPlugin = computed((): boolean => {
  return !Object.keys(PLUGIN_METADATA).includes(props.pluginType)
})

const getRequestBody = computed((): Record<string, any> => {
  const requestBody: Record<string, any> = treatAsCredential.value ? { ...submitPayload.value } : submitPayload.value

  if (treatAsCredential.value) {
    // The credential is already scoped by the request URL, the consumer is also sent to keep the payload the same as before.
    // ex. { consumer: { id: '1234-567-899' } }
    if (credentialConsumerId.value) {
      requestBody.consumer = { id: credentialConsumerId.value }
    }
  }

  // Drop the Redis fields at each path a partial is linked at, so the partial provides them.
  // The other paths keep their dedicated Redis fields.
  const linkedPartials: LinkedPartial[] | null | undefined = submitPayload.value.partials
  const pathCount = pluginRedisPartials.value.length
  pluginRedisPartials.value
    .filter(({ path }) => findPartialAt(linkedPartials, path, pathCount))
    .forEach(({ path }) => unset(requestBody, path))

  return requestBody
})

// Read-only record for the View Configuration feature
const viewConfigurationRecord = computed(() => {
  // __ui_data: Don't show UI data in the configuration view
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { __ui_data, ...record } = { ...getRequestBody.value }
  return record
})

// make the actual API request to save on create/edit
const saveFormData = async (): Promise<void> => {
  // Run before-save guards; any callback returning false blocks submission
  if (!beforeSaveCallbacks.every(cb => cb())) {
    return
  }

  if (form.clientErrorMessage) {
    // if there are still client errors, don't submit the form
    return
  }

  // if save/cancel buttons are hidden, don't submit on hitting Enter
  if (props.isWizardStep) {
    return
  }

  // The errors of the last save no longer hold
  fieldErrors.clear()

  // Declared outside `try` to read the map keys in the errors of a failed save, and
  // assigned inside it, so a payload that can't be cloned still fails the save there
  let payload: Record<string, any> | undefined

  try {
    payload = JSON.parse(JSON.stringify(getRequestBody.value)) as Record<string, any>

    form.isReadonly = true

    let response: AxiosResponse | undefined

    // The inputs stay editable during the request, so keep the values that are sent
    const savedFields = cloneDeep(form.fields)
    if (treatAsCredential.value && props.config.app === 'kongManager' && ['key-auth', 'key-auth-enc'].includes(props.pluginType) && typeof payload.ttl !== 'number') {
      // Kong Manager rejects an empty `ttl`, `0` means no expiration.
      payload.ttl = 0
    }

    if (formType.value === 'create') {
      response = await axiosInstance.post(submitUrl.value, payload)
    } else if (formType.value === 'edit') {
      response = props.config.app === 'konnect' || (pluginPartialType.value && payload.partials)
        // Note 1: Konnect currently uses PUT because PATCH is not fully supported in Koko
        //         If this changes, the `edit` form methods should be re-evaluated/updated accordingly
        // Note 2: Because Konnect uses PUT, we need to include dynamic ordering in the request body
        // Note 3: In Kong Manager, if a plugin supports redis partial and partial value is defined,
        // we need to use PUT to update the plugin to override redis fields
        ? await axiosInstance.put(submitUrl.value, Object.assign({ ordering: dynamicOrdering.value }, payload))
        : await axiosInstance.patch(submitUrl.value, payload)
    }

    // The saved values are the new baseline to detect changes
    setBaseline(savedFields)

    // Emit an update event for the host app to respond to
    emit('update', response?.data)
  } catch (error: any) {
    form.serverErrorMessage = fieldErrors.show(error?.response?.data, payload)
      ? ''
      : getMessageFromError(error)
    // Emit the error for the host app
    emit('error', error)
  } finally {
    form.isReadonly = false
  }
}

/**
 * Validates the plugin with Konnect the way saving it would, without saving it:
 * the `validate` tool of the form's WebMCP tools (`usePluginFormAgentTools`)
 */
async function validateWithKonnect(): Promise<PluginFormValidateResult> {
  const url = `${props.config.apiBaseUrl}${endpoints.form.konnect.pluginValidate}`
    .replace(/{controlPlaneId}/gi, (props.config as KonnectPluginFormConfig).controlPlaneId || '')
  const payload = JSON.parse(JSON.stringify(getRequestBody.value)) as Record<string, any>

  try {
    await axiosInstance.post(url, payload)
    return { valid: true, errors: [] }
  } catch (error: any) {
    const errors = fieldErrors.parse(error?.response?.data, payload)
    return {
      valid: false,
      errors: errors?.length
        ? errors.map(({ path, message }) => ({ path, message }))
        : [{ path: '', message: getMessageFromError(error) }],
    }
  }
}

// Only Konnect has a validation endpoint, and only for plugins
if (props.config.app === 'konnect' && !treatAsCredential.value) {
  provide(PLUGIN_FORM_AGENT_VALIDATE, validateWithKonnect)
}

// for fetching the plugin form schema
const schemaUrl = computed((): string => {
  const pluginType = !treatAsCredential.value ? props.pluginType : CREDENTIAL_METADATA[props.pluginType]?.schemaEndpoint
  const schemaEndpoint = !treatAsCredential.value ? endpoints.form[props.config.app].pluginSchema : endpoints.form[props.config.app].credentialSchema

  let url = `${props.config.apiBaseUrl}${schemaEndpoint}`

  if (props.config.app === 'konnect') {
    url = url.replace(/{controlPlaneId}/gi, props.config.controlPlaneId || '')
  }

  return url
    .replace(/\/{workspace}/gi, props.config.workspace ? `/${props.config.workspace}` : '')
    .replace(/{plugin}/gi, pluginType) // replace the plugin type
})

const credentialType = ref('')
const schemaLoading = ref(false)
const fetchSchemaError = ref('')
onBeforeMount(async () => {
  schemaLoading.value = true

  try {
    // handling for plugin credentials
    if (treatAsCredential.value) {
      const schemaEndpoint = CREDENTIAL_METADATA[props.pluginType]?.schemaEndpoint

      if (props.config.app === 'konnect') {
        // credential schema endpoints don't exist for Konnect, so we use hard-coded schemas
        credentialType.value = schemaEndpoint
        loadedSchema.value = CREDENTIAL_SCHEMAS[schemaEndpoint]
      } else {
        loadedSchema.value = props.schema ?? (await axiosInstance.get(schemaUrl.value)).data
      }
    } else { // handling for standard plugins
      // When the cloned-plugin feature flag is on and the plugin isn't a built-in,
      // resolve its source plugin in parallel with the schema fetch (404 = not a clone).
      const shouldResolveClone = enabledClonedPlugin && isCustomPlugin.value
      const schemaPromise: Promise<any> = props.schema
        ? Promise.resolve(props.schema)
        : axiosInstance.get(schemaUrl.value).then(res => res.data)
      const [data] = await Promise.all([
        schemaPromise,
        shouldResolveClone ? getClonedPlugin(props.pluginType) : Promise.resolve(),
      ])
      loadedSchema.value = data

      if (data) {
        if (data.supported_partials) {
          pluginRedisPartials.value = getRedisPartialPaths(data.supported_partials)
        }
      }
    }
  } catch (error: any) {
    console.error(error)
    fetchSchemaError.value = getMessageFromError(error)
    // Emit the error for the host app
    emit('error:fetch-schema', error)
  } finally {
    schemaLoading.value = false
  }
})

async function getClonedPlugin(clonedPluginName: string): Promise<void> {
  try {
    const detail = await fetchClonedPluginDetail(clonedPluginName)
    clonedSourcePlugin.value = detail?.ref ?? null
  } catch (error: unknown) {
    // A 404 means this custom plugin is not a clone — leave clonedSourcePlugin null and stay quiet.
    if (isAxiosError(error) && error.response?.status === 404) {
      return
    }
    // Any other failure (e.g. a 400 for a bundled plugin missing from PLUGIN_METADATA) should not
    // block the form — treat the plugin as not a clone.
    console.warn(`Failed to resolve cloned plugin "${clonedPluginName}"`, error)
  }
}
</script>

<style lang="scss" scoped>
.kong-ui-entities-plugin-form-container {
  width: 100%;

  .form-action-button {
    margin-left: var(--kui-space-60, $kui-space-60);
  }

  .plugin-form-actions {
    display: flex;
  }

  & :deep(.k-slideout-title) {
    color: var(--kui-color-text, $kui-color-text) !important;
    font-size: var(--kui-font-size-70, $kui-font-size-70) !important;
    font-weight: var(--kui-font-weight-bold, $kui-font-weight-bold) !important;
    line-height: var(--kui-line-height-60, $kui-line-height-60) !important;
    margin-bottom: var(--kui-space-60, $kui-space-60) !important;
  }

  & :deep(.k-card.content-card) {
    padding: var(--kui-space-0, $kui-space-0) var(--kui-space-60, $kui-space-60) !important;
  }

  & :deep(.tab-item > div.tab-link.has-panels) {
    color: var(--kui-color-text-neutral, $kui-color-text-neutral) !important;
    font-size: var(--kui-font-size-30, $kui-font-size-30) !important;
    font-weight: var(--kui-font-weight-bold, $kui-font-weight-bold) !important;
    line-height: var(--kui-line-height-40, $kui-line-height-40) !important;
  }

  & :deep(.tab-item.active > div.tab-link.has-panels) {
    color: var(--kui-color-text, $kui-color-text) !important;
    font-weight: var(--kui-font-weight-semibold, $kui-font-weight-semibold) !important;
  }

  :deep(.slideout-content) {
    overflow-y: unset !important;
  }

  &.new-form-layout {
    .plugin-form-actions {
      flex-direction: row-reverse;
      gap: var(--kui-space-60, $kui-space-60);
      padding-left: var(--kui-space-60, $kui-space-60);
      padding-top: var(--kui-space-70, $kui-space-70);

      > * {
        margin: 0;
        margin-inline-start: unset!important;
      }
    }
  }

  .button-customize-deck-wrapper {
    display: flex;
    flex-direction: row;
    justify-content: flex-end;
    margin-bottom: var(--kui-space-60, $kui-space-60);
  }

  &.sticky-form-actions {
    :deep(.form-actions) {
      background-color: var(--kui-color-background, $kui-color-background);
      border-top: var(--kui-border-width-10, $kui-border-width-10) solid var(--kui-color-border, $kui-color-border);
      bottom: 0;
      position: sticky;
      z-index: 10;
    }

    .plugin-form-actions {
      padding-bottom: var(--kui-space-70, $kui-space-70);
      padding-top: var(--kui-space-70, $kui-space-70);
    }

    // A failed save the fields cannot show keeps its one message right on the actions
    :deep(form > .form-error) {
      bottom: var(--kong-ui-plugin-form-actions-height, 0);
      position: sticky;
      z-index: 10;
    }

    // The error summary or the message sits right on the actions, and is border enough
    &.has-error-summary,
    &.has-form-error {
      :deep(form > .form-actions) {
        border-top: none;
        margin-top: 0;
      }
    }
  }
}
</style>
