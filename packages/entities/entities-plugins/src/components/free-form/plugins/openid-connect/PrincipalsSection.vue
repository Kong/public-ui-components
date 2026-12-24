<template>
  <div
    class="oidc-principals-section"
    data-testid="oidc-principals-section"
  >
    <div class="principals-header">
      {{ t('plugins.free-form.openid-connect.principals.header') }}
    </div>
    <div class="principals-description">
      {{ t('plugins.free-form.openid-connect.principals.description') }}
      <KExternalLink href="https://developer.konghq.com/plugins/openid-connect/">
        {{ t('plugins.free-form.openid-connect.principals.learn_more') }}
      </KExternalLink>
    </div>

    <!--
      The mode decides `config.principals`, e.g. its directory, which the form sets and
      no control shows, so the errors of the record and of the directory show here
    -->
    <FieldControl
      v-slot="{ ownErrors: principalsErrors }"
      name="config.principals"
    >
      <FieldControl
        v-slot="{ ownErrors: directoryErrors }"
        name="directory"
      >
        <div class="oidc-auth-mode">
          <div
            class="oidc-auth-mode-radio-group"
            data-testid="oidc-auth-mode-radio-group"
          >
            <KRadio
              v-model="selectedMode"
              card
              card-orientation="horizontal"
              data-testid="oidc-auth-mode-kong-identity"
              :selected-value="MODE_KONG_IDENTITY"
            >
              <div class="auth-mode-card-content">
                <KeyIcon :size="`var(--kui-icon-size-40, ${KUI_ICON_SIZE_40})`" />
                <div class="auth-mode-card-label">
                  {{ t('plugins.free-form.openid-connect.principals.kong_identity_label') }}
                </div>
                <div class="auth-mode-card-description">
                  {{ kongIdentityDescription }}
                </div>
              </div>
            </KRadio>
            <KRadio
              v-model="selectedMode"
              card
              card-orientation="horizontal"
              data-testid="oidc-auth-mode-external"
              :selected-value="MODE_EXTERNAL"
            >
              <div class="auth-mode-card-content">
                <WorldIcon :size="`var(--kui-icon-size-40, ${KUI_ICON_SIZE_40})`" />
                <div class="auth-mode-card-label">
                  {{ t('plugins.free-form.openid-connect.principals.external_label') }}
                </div>
                <div class="auth-mode-card-description">
                  {{ t('plugins.free-form.openid-connect.principals.external_description') }}
                </div>
              </div>
            </KRadio>
          </div>
          <FieldErrors
            :errors="[...principalsErrors, ...directoryErrors]"
            path="config.principals"
          />
        </div>
      </FieldControl>
    </FieldControl>

    <!-- While the first directory/principals lookup is in flight, show a skeleton in place of
         the guide (cold fetch only — cached refreshes stay silent). -->
    <KSkeleton
      v-if="principalsSkeletonVisible && selectedMode === MODE_KONG_IDENTITY"
      class="principals-create-guide-skeleton"
      data-testid="principals-create-guide-loading"
    />
    <!-- Add/Create Principals guide: principal lookup runs after token verification in
         either mode, so the empty-directory guide applies to Kong Identity and External alike. -->
    <div
      v-else-if="principalsGuideVisible && selectedMode === MODE_KONG_IDENTITY"
      class="principals-create-guide"
      data-testid="principals-create-guide"
    >
      <div class="principals-create-guide-title">
        {{ t('plugins.free-form.openid-connect.principals.guide.title') }}
      </div>
      <div class="principals-create-guide-description">
        {{ t('plugins.free-form.openid-connect.principals.guide.description') }}
      </div>
      <div class="principals-create-guide-actions">
        <KButton
          appearance="primary"
          data-testid="principals-create-principal"
          @click="leavePromptType = 'principal'"
        >
          <AddIcon decorative />
          {{ t('plugins.free-form.openid-connect.principals.guide.create') }}
        </KButton>
        <KButton
          appearance="secondary"
          data-testid="principals-learn-more"
          @click="$emit('click:learn-more', 'kong-identity')"
        >
          <BookIcon decorative />
          {{ t('plugins.free-form.openid-connect.principals.guide.learn_more') }}
        </KButton>
      </div>
    </div>

    <template v-if="selectedMode === MODE_KONG_IDENTITY">
      <!-- Picks `config.issuer`: the field a reveal of it lands on, and that shows its errors -->
      <FieldControl
        v-slot="{ error, errorMessage }"
        name="config.issuer"
      >
        <KSelect
          v-if="hasAuthServersAccess"
          class="principals-directory-select"
          data-testid="principals-directory-select"
          enable-filtering
          :error="error"
          :help="errorMessage || undefined"
          :items="kongIdentityServerItems"
          :label="t('plugins.free-form.openid-connect.principals.auth_server.label')"
          :label-attributes="{
            info: t('plugins.free-form.openid-connect.principals.auth_server.info'),
            tooltipAttributes: { maxWidth: '300' },
          }"
          :loading="kongIdentityServersLoading"
          :model-value="selectedServer?.id"
          :placeholder="t('plugins.free-form.openid-connect.principals.auth_server.placeholder')"
          required
          @update:model-value="handleServerChange"
        >
          <template
            v-if="canCreateAuthServer"
            #dropdown-footer-text
          >
            <button
              class="create-action"
              data-testid="create-auth-server-action"
              type="button"
              @click.stop="leavePromptType = 'authServer'"
            >
              <AddIcon :size="`var(--kui-icon-size-20, ${KUI_ICON_SIZE_20})`" />
              <div class="create-action-content">
                <span>{{ t('plugins.free-form.openid-connect.principals.auth_server.create') }}</span>
                <div class="create-action-hint">
                  {{ t('plugins.free-form.openid-connect.principals.auth_server.create_hint') }}
                </div>
              </div>
            </button>
          </template>
        </KSelect>
        <KInput
          v-else
          data-testid="kong-identity-issuer-input"
          :error="error"
          :error-message="errorMessage"
          :help="t('plugins.free-form.openid-connect.principals.auth_server.no_access_help')"
          :label="t('plugins.free-form.openid-connect.principals.auth_server.label')"
          :label-attributes="{
            info: t('plugins.free-form.openid-connect.principals.auth_server.info'),
            tooltipAttributes: { maxWidth: '300' },
          }"
          :model-value="issuer ?? undefined"
          :placeholder="t('plugins.free-form.openid-connect.principals.auth_server.issuer_placeholder')"
          required
          @update:model-value="issuer = $event"
        />
      </FieldControl>

      <div
        v-for="(clientId, index) in clientIds"
        :key="clientRowKeys[index]"
        class="client-row"
        :class="{ 'client-row-with-label': index === 0 }"
      >
        <FieldControl
          v-slot="{ error, errorMessage }"
          :name="`config.client_id.${index}`"
        >
          <KInput
            v-if="!hasAuthServersAccess"
            autocomplete="new-password"
            class="principals-client-select"
            data-testid="principals-client-id-input"
            :error="error"
            :error-message="errorMessage"
            :label="index === 0 ? t('plugins.free-form.openid-connect.principals.client.label') : undefined"
            :model-value="clientId ?? undefined"
            :placeholder="t('plugins.free-form.openid-connect.principals.client.id_placeholder')"
            @update:model-value="handleClientChange(index, $event)"
          />
          <KSelect
            v-else
            class="principals-client-select"
            data-testid="principals-client-select"
            :disabled="!selectedServer"
            enable-filtering
            :error="error"
            :help="errorMessage || undefined"
            :items="getClientItemsForRow(index)"
            :label="index === 0 ? t('plugins.free-form.openid-connect.principals.client.label') : undefined"
            :loading="clientsLoading"
            :model-value="clientId ?? undefined"
            :placeholder="t('plugins.free-form.openid-connect.principals.client.placeholder')"
            @update:model-value="handleClientChange(index, $event)"
          >
            <template
              v-if="canCreateAuthServerClient"
              #dropdown-footer-text
            >
              <button
                class="create-action"
                data-testid="create-client-action"
                type="button"
                @click.stop="leavePromptType = 'client'"
              >
                <AddIcon :size="`var(--kui-icon-size-20, ${KUI_ICON_SIZE_20})`" />
                <div class="create-action-content">
                  <span>{{ t('plugins.free-form.openid-connect.principals.client.create') }}</span>
                  <div class="create-action-hint">
                    {{ t('plugins.free-form.openid-connect.principals.client.create_hint') }}
                  </div>
                </div>
              </button>
            </template>
          </KSelect>
        </FieldControl>
        <div class="principals-client-secret-wrapper">
          <FieldControl
            v-slot="{ error, errorMessage }"
            :name="`config.client_secret.${index}`"
          >
            <component
              :is="useSecretInput ? SecretInput : KInput"
              autocomplete="new-password"
              class="principals-client-secret"
              data-testid="principals-client-secret"
              :disabled="hasAuthServersAccess && !selectedServer"
              :error="error"
              :error-message="errorMessage"
              :label="index === 0 ? t('plugins.free-form.openid-connect.principals.client.secret_label') : undefined"
              :model-value="clientSecrets[index] ?? undefined"
              :placeholder="t('plugins.free-form.openid-connect.principals.client.secret_placeholder')"
              v-bind="useSecretInput ? {} : { showPasswordMaskToggle: true, type: 'password' }"
              @update:model-value="handleClientSecretChange(index, $event)"
            />
          </FieldControl>
          <component
            :is="autofillSlot"
            v-if="autofillSlot"
            :schema="{ model: 'config-client_secret', referenceable: true }"
            :update="(val: string) => handleClientSecretChange(index, val)"
            :value="clientSecrets[index]"
          />
        </div>
        <button
          :aria-label="t('plugins.free-form.openid-connect.principals.client.remove')"
          class="remove-client-btn"
          data-testid="remove-client-action"
          :disabled="isRemoveClientDisabled"
          type="button"
          @click="removeClientRow(index)"
        >
          <CloseIcon :size="`var(--kui-icon-size-30, ${KUI_ICON_SIZE_30})`" />
        </button>
      </div>

      <KButton
        appearance="tertiary"
        class="add-client-inline"
        data-testid="add-client-action"
        :disabled="hasAuthServersAccess && !selectedServer"
        icon
        type="button"
        @click="addClientRow()"
      >
        <AddIcon />
        {{ t('plugins.free-form.openid-connect.principals.client.add') }}
      </KButton>

      <!-- Principal lookup is opt-in (off by default) in Kong Identity mode too: the
           in-collapse toggle enables it, then it runs after token verification. -->
      <PrincipalLookupSettings
        :data-plane-incompatible="hasIncompatibleDataPlane"
        :on-enabled-change="handleUsePrincipalLookupChange"
      >
        <slot />
      </PrincipalLookupSettings>
    </template>

    <template v-else>
      <div
        v-for="(clientId, index) in clientIds"
        :key="clientRowKeys[index]"
        class="client-row"
        :class="{ 'client-row-with-label': index === 0 }"
      >
        <FieldControl
          v-slot="{ error, errorMessage }"
          :name="`config.client_id.${index}`"
        >
          <div class="external-client-field">
            <KInput
              autocomplete="new-password"
              class="external-client-input"
              data-testid="external-client-id"
              :error="error"
              :error-message="errorMessage"
              :label="index === 0 ? t('plugins.free-form.openid-connect.principals.client.id_label') : undefined"
              :model-value="clientId ?? undefined"
              :placeholder="t('plugins.free-form.openid-connect.principals.client.id_placeholder')"
              @update:model-value="handleClientChange(index, $event)"
            >
              <!-- Schema help text is markdown-rendered, sanitized HTML — render it via the
                   label tooltip slot (labelAttributes.info is plain-text only). -->
              <template
                v-if="index === 0 && clientIdInfo"
                #label-tooltip
              >
                <!-- eslint-disable-next-line vue/no-v-html -->
                <div v-html="clientIdInfo" />
              </template>
            </KInput>
            <component
              :is="autofillSlot"
              v-if="autofillSlot"
              :schema="{ model: 'config-client_id', referenceable: true }"
              :update="(val: string) => handleClientChange(index, val)"
              :value="clientId"
            />
          </div>
        </FieldControl>
        <FieldControl
          v-slot="{ error, errorMessage }"
          :name="`config.client_secret.${index}`"
        >
          <div class="external-client-field">
            <component
              :is="useSecretInput ? SecretInput : KInput"
              autocomplete="new-password"
              class="external-client-input"
              data-testid="external-client-secret"
              :error="error"
              :error-message="errorMessage"
              :label="index === 0 ? t('plugins.free-form.openid-connect.principals.client.secret_label') : undefined"
              :model-value="clientSecrets[index] ?? undefined"
              :placeholder="t('plugins.free-form.openid-connect.principals.client.secret_placeholder')"
              v-bind="useSecretInput ? {} : { showPasswordMaskToggle: true, type: 'password' }"
              @update:model-value="handleClientSecretChange(index, $event)"
            >
              <template
                v-if="index === 0 && clientSecretInfo"
                #label-tooltip
              >
                <!-- eslint-disable-next-line vue/no-v-html -->
                <div v-html="clientSecretInfo" />
              </template>
            </component>
            <component
              :is="autofillSlot"
              v-if="autofillSlot"
              :schema="{ model: 'config-client_secret', referenceable: true }"
              :update="(val: string) => handleClientSecretChange(index, val)"
              :value="clientSecrets[index]"
            />
          </div>
        </FieldControl>
        <button
          :aria-label="t('plugins.free-form.openid-connect.principals.client.remove')"
          class="remove-client-btn"
          data-testid="remove-external-client-action"
          :disabled="clientIds.length <= 1"
          type="button"
          @click="removeClientRow(index)"
        >
          <CloseIcon :size="`var(--kui-icon-size-30, ${KUI_ICON_SIZE_30})`" />
        </button>
      </div>

      <KButton
        appearance="tertiary"
        class="add-client-inline"
        data-testid="add-external-client-action"
        icon
        type="button"
        @click="addClientRow()"
      >
        <AddIcon />
        {{ t('plugins.free-form.openid-connect.principals.client.add') }}
      </KButton>

      <Field name="config.issuer" />

      <PrincipalLookupSettings
        :data-plane-incompatible="hasIncompatibleDataPlane"
        :on-enabled-change="handleUsePrincipalLookupChange"
      >
        <!-- No directory / no principals: guide the user to set up Kong Identity, inside the
             additional settings (the toggle above is disabled in this state). -->
        <template #banner>
          <KSkeleton
            v-if="principalsCreationGuideVisible === undefined"
            class="principals-create-guide-skeleton"
            data-testid="principals-create-guide-loading"
          />
          <div
            v-else-if="principalsCreationGuideVisible"
            class="principals-create-guide"
            data-testid="principals-create-guide"
          >
            <div class="principals-create-guide-title">
              {{ t('plugins.free-form.openid-connect.principals.guide.title') }}
            </div>
            <div class="principals-create-guide-description">
              {{ t('plugins.free-form.openid-connect.principals.guide.description_external') }}
            </div>
            <div class="principals-create-guide-actions">
              <KButton
                appearance="primary"
                data-testid="principals-create-principal"
                @click="leavePromptType = 'principal'"
              >
                <AddIcon decorative />
                {{ t('plugins.free-form.openid-connect.principals.guide.create') }}
              </KButton>
              <KButton
                appearance="secondary"
                data-testid="principals-learn-more"
                @click="$emit('click:learn-more', 'kong-identity')"
              >
                <BookIcon decorative />
                {{ t('plugins.free-form.openid-connect.principals.guide.learn_more') }}
              </KButton>
            </div>
          </div>
        </template>
        <slot />
      </PrincipalLookupSettings>
    </template>

    <KPrompt
      :action-button-text="t('plugins.free-form.openid-connect.principals.leave_prompt.action')"
      :message="t('plugins.free-form.openid-connect.principals.leave_prompt.message')"
      :title="t('plugins.free-form.openid-connect.principals.leave_prompt.title')"
      :visible="!!leavePromptType"
      @cancel="leavePromptType = null"
      @proceed="handleLeaveConfirmed"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, inject, nextTick, onMounted, ref, watch } from 'vue'
import { KButton, KExternalLink, KInput, KPrompt, KRadio, KSelect, KSkeleton } from '@kong/kongponents'
import FieldControl from '../../components/FieldControl.vue'
import { AddIcon, BookIcon, CloseIcon, KeyIcon, WorldIcon } from '@kong/icons'
import { KUI_ICON_SIZE_20, KUI_ICON_SIZE_30, KUI_ICON_SIZE_40 } from '@kong/design-tokens'
import { AUTOFILL_SLOT, FORMS_CONFIG } from '../../const'
import type { AutofillSlot } from '../../types'
import { useAxios } from '@kong-ui-public/entities-shared'
import { SecretInput } from '@kong-ui-public/misc-widgets'
import '@kong-ui-public/misc-widgets/dist/style.css'
import useI18n from '../../../../composables/useI18n'
import { USE_SECRET_INPUT_KEY } from '../../../../constants'
import { Field, FieldErrors, useFormShared } from '@kong-ui-public/freeform'
import { FORM_EDITING } from '../../const'
import { usePluginContext } from '../../plugin-context'
import PrincipalLookupSettings from './PrincipalLookupSettings.vue'
import { AUTH_METHODS, KONG_IDENTITY_METHODS, isKongIdentityIssuer } from './AuthMethodsField.vue'

import type { ComputedRef } from 'vue'
import type { EntityCreateEvent, KonnectPluginFormConfig } from '../../../../types'
import type { FreeFormPluginData } from '../../types'
import type { OidcConfigSubset, OidcPrincipals, OidcPrincipalsJit, PrincipalsMode } from './types'

const MODE_KONG_IDENTITY = 'kong-identity'
const MODE_EXTERNAL = 'external'

const useSecretInput = inject(USE_SECRET_INPUT_KEY, computed(() => false))

const KONG_IDENTITY_SERVERS_ENDPOINT = '/v1/auth-servers/_computed'

// Kong Identity principals require Gateway 3.15+ on the data plane.
const KONG_IDENTITY_MIN_DP_VERSION = { major: 3, minor: 15 }

const isVersionBelowMinDpVersion = (version: string): boolean => {
  const [major, minor] = version.split('.').map(Number)
  if (Number.isNaN(major) || Number.isNaN(minor)) return false
  if (major !== KONG_IDENTITY_MIN_DP_VERSION.major) return major < KONG_IDENTITY_MIN_DP_VERSION.major
  return minor < KONG_IDENTITY_MIN_DP_VERSION.minor
}

interface KongIdentityServer {
  id: string
  name: string
  issuer?: string
}

interface KongIdentityClient {
  id: string
  name: string
  client_id?: string
}

const emit = defineEmits<{
  'mode-change': [mode: PrincipalsMode]
  'click:learn-more': [entity: string]
  'click:create-entity': [payload: EntityCreateEvent]
}>()

defineSlots<{
  /** Auth methods + session management, rendered at the bottom of the additional-settings collapse */
  default?: () => any
}>()

const { i18n: { t } } = useI18n()

const formsConfig = inject<KonnectPluginFormConfig | undefined>(FORMS_CONFIG)
const autofillSlot = inject<AutofillSlot | undefined>(AUTOFILL_SLOT, undefined)
const isEditingRef = inject<ComputedRef<boolean> | undefined>(FORM_EDITING, undefined)
const isEditing = computed(() => isEditingRef?.value ?? false)

// Read/write formData directly instead of useFormData(): the latter provides its own
// field path to descendants, which would corrupt relative path resolution for the
// `<Field name="config.issuer">` and slot content rendered below this component.
const { formData, getLabelAttributes, getEmptyValue, getSchema, getDefault, getFieldVersionInfo, isSchemaDefaulted, onArrayItemRemoved } = useFormShared<FreeFormPluginData<OidcConfigSubset>>()

// Seed the `principals` record on create, so the lookup fields start from the
// gateway's defaults instead of blank. FreeForm leaves the record absent (see
// `currentPrincipals`), and the selectedMode watcher, which also writes these
// defaults, only runs on a mode change, so a create that stayed in its initial
// mode never got them. That is the usual path in AI Manager, which mounts this
// form fresh, with an empty config, whenever the auth strategy type switches to
// OIDC.
//
// It runs during setup, before the lookup settings set themselves up, so their
// one-time `sub` prefill finds the record to write into, and before the `jit`
// prefill below, whose own prefill needs the record to exist. It only fills keys
// that are missing: switching the auth strategy type away and back keeps the
// config entered so far, and that must survive.
if (!isEditing.value && formData.config) {
  const principals: Record<string, unknown> = { ...(formData.config.principals ?? {}) }
  for (const [key, value] of Object.entries(principalsFieldDefaults())) {
    if (principals[key] == null) {
      principals[key] = value
    }
  }
  formData.config.principals = principals as OidcPrincipals
}

// `config.principals.jit` is a required record, so the form always submits one with
// `all_claims` prefilled: "share all" is the intended starting point and the user
// narrows it down by picking the sub-and-iss radio.
//
// Seeded here, not in PrincipalLookupSettings: that component is torn down and
// recreated when the auth mode switches, so a setup-time prefill there re-applies over
// the user's radio pick. This section survives the switch.
//
// A blank create never arrives with an empty record — the engine fills the model from
// schema defaults first (`isSchemaDefaulted`), writing the schema's own
// `all_claims: false` — so the prefill has to overwrite that fill. Host-supplied data
// (edit, clone draft) is the user's: only a missing record is filled in, which is the
// OIDC plugin saved before `jit` existed. Skipped while the version lock is on, where
// every control is disabled and a prefilled record would be config the user can't undo.
if (getSchema('$.config.principals.jit') && !getFieldVersionInfo('$.config.principals.jit')
  && formData.config?.principals
  && (!formData.config.principals.jit || isSchemaDefaulted.value)) {
  formData.config.principals.jit = {
    ...getDefault('$.config.principals.jit') as OidcPrincipalsJit,
    all_claims: true,
  }
}

const issuer = computed<string | null>({
  get: () => formData.config?.issuer ?? null,
  set: (value) => {
    if (formData.config) formData.config.issuer = value
  },
})

// A cleared field is `null` on the model but still needs one row on screen, so the getter
// fabricates `[null]`. The setter is that getter's inverse: a lone empty row is the
// fabrication coming back (the inputs echo it on re-render) and clears the field again,
// while extra rows are ones the user actually added and pass through. Writing `null` clears.
const clientIds = computed<Array<string | null>, Array<string | null> | null>({
  get: () => {
    const ids = formData.config?.client_id
    return Array.isArray(ids) && ids.length > 0 ? ids : [null]
  },
  set: (value) => {
    if (formData.config) {
      formData.config.client_id = value && (value.length > 1 || value[0]) ? value : getEmptyValue()
    }
  },
})

const clientSecrets = computed<Array<string | null>, Array<string | null> | null>({
  get: () => {
    const secrets = formData.config?.client_secret
    return Array.isArray(secrets) && secrets.length > 0 ? secrets : [null]
  },
  set: (value) => {
    if (formData.config) {
      formData.config.client_secret = value && (value.length > 1 || value[0]) ? value : getEmptyValue()
    }
  },
})

// Client rows hold plain strings, so `useItemKeys` (identity based) can't tell them apart.
// Keep a parallel list of stable keys instead, so that component state (e.g. a revealed
// secret) stays with its row when another row is removed.
let clientRowKeyCounter = 0
const clientRowKeys = ref<string[]>([])
watch(() => clientIds.value.length, (length) => {
  const keys = clientRowKeys.value.slice(0, length)
  while (keys.length < length) {
    keys.push(`client-row-${clientRowKeyCounter++}`)
  }
  clientRowKeys.value = keys
}, { immediate: true, flush: 'sync' })

// Decide the initial radio mode from the existing record. On edit we infer the auth source
// from the issuer; on create we default to Kong Identity and let the user toggle the radios.
const selectedMode = ref<PrincipalsMode>(
  isEditing.value
    ? (isKongIdentityIssuer(issuer.value) ? MODE_KONG_IDENTITY : MODE_EXTERNAL)
    : MODE_KONG_IDENTITY,
)

const kongIdentityServers = ref<KongIdentityServer[]>([])
const kongIdentityServersLoading = ref(false)
const clients = ref<KongIdentityClient[]>([])
const clientsLoading = ref(false)
const selectedServer = ref<KongIdentityServer | null>(null)
const leavePromptType = ref<'authServer' | 'client' | 'principal' | null>(null)
let restoringServer = false

interface KongIdentityModeCache {
  issuer: string | null
  clientId: Array<string | null> | null
  clientSecret: Array<string | null> | null
  selectedServer: KongIdentityServer | null
  clients: KongIdentityClient[]
}

interface ExternalModeCache {
  issuer: string | null
  clientId: Array<string | null> | null
  clientSecret: Array<string | null> | null
}

// Preserve what the user typed in each mode so toggling back and forth doesn't
// throw their entries away.
const kongIdentityCache = ref<KongIdentityModeCache | null>(null)
const externalCache = ref<ExternalModeCache | null>(null)
// AI Manager ships its own gateway, so the Kong Identity card cites the AI Gateway
// version principals landed in rather than the data plane 3.15 baseline.
const openidConnectContext = usePluginContext('openid-connect')

const kongIdentityDescription = computed(() => openidConnectContext?.source === 'ai-manager'
  ? t('plugins.free-form.openid-connect.principals.kong_identity_description_ai_manager')
  : t('plugins.free-form.openid-connect.principals.kong_identity_description'))

const clientIdInfo = computed(() => getLabelAttributes('config.client_id').info)
const clientSecretInfo = computed(() => getLabelAttributes('config.client_secret').info)

const kongIdentityServerItems = computed(() =>
  kongIdentityServers.value.map(s => ({ label: s.name, value: s.id })),
)

const clientItems = computed(() =>
  clients.value.map(c => ({ label: c.name, value: c.client_id || c.id })),
)

const isRemoveClientDisabled = computed(() =>
  (hasAuthServersAccess.value && !selectedServer.value) || clientIds.value.length <= 1,
)

// Without auth-server access, the Kong Identity server/client dropdowns fall back to
// free-text inputs.
const hasAuthServersAccess = computed(() => formsConfig?.isKongIdentityAuthServersAvailable !== false)

// Separate, narrower permissions for creating (not just viewing) an auth server or a
// client under one — each hides its own "Create..." dropdown action when unavailable.
const canCreateAuthServer = computed(() => formsConfig?.canCreateAuthServer !== false)
const canCreateAuthServerClient = computed(() => formsConfig?.canCreateAuthServerClient !== false)

// Host-precomputed: directory access → directory resolved → principals (list) access →
// principals list empty → create-principal permission. `undefined` means the host hasn't
// resolved it yet.
const principalsCreationGuideVisible = computed(() => formsConfig?.principalsCreationGuideVisible)

// Shown as soon as the host resolves that no principals exist yet, regardless of whether
// the "Use principal lookup" toggle is on — the guide is what gets the user to create one.
const principalsGuideVisible = computed(() => principalsCreationGuideVisible.value === true)

const principalsSkeletonVisible = computed(() => principalsCreationGuideVisible.value === undefined)

// True when at least one connected data plane node can't process Kong Identity
// principals (Gateway 3.15+ required). Drives a warning alert, not field hiding. Suppressed
// while the creation guide applies — there's nothing to be incompatible with until a
// principal exists, so the guide takes priority over the DP warning.
const hasIncompatibleDataPlane = computed(() =>
  !principalsGuideVisible.value && (formsConfig?.dataPlaneVersions ?? []).some(isVersionBelowMinDpVersion),
)

// Immediate so it runs on mount when the host resolves principalsDirectoryName late.
// Guards on isEditing so saved edit-load values are never overwritten on mount;
// explicit mode switches are handled by the selectedMode watcher directly.
watch(() => formsConfig?.principalsDirectoryName, (name) => {
  if (isEditing.value || selectedMode.value !== MODE_KONG_IDENTITY || name == null) return
  if (formData.config?.principals) {
    formData.config.principals.directory = name
  }
}, { immediate: true })

onMounted(() => {
  // Principal lookup is opt-in (off by default) in both modes via the "Use principal
  // lookup" toggle, so create doesn't need to force principals.enabled either way.
  if (!isEditing.value) {
    nextTick(() => {
      applyAuthMethodsForMode(selectedMode.value)
      emit('mode-change', selectedMode.value)
    })
  }
  fetchKongIdentityServers()
})

async function fetchKongIdentityServers() {
  if (formsConfig?.isKongIdentityAuthServersAvailable === false) return
  try {
    kongIdentityServersLoading.value = true
    const { axiosInstance } = useAxios(formsConfig?.axiosRequestConfig)
    const url = `${formsConfig?.apiBaseUrl}${KONG_IDENTITY_SERVERS_ENDPOINT}`
    const resp = await axiosInstance.get(url)
    kongIdentityServers.value = resp.data?.data ?? []
    // If editing with an existing issuer, try to match a server
    if (issuer.value && !selectedServer.value) {
      const matched = kongIdentityServers.value.find(s => s.issuer === issuer.value) || null
      if (matched) {
        restoringServer = true
        selectedServer.value = matched
        fetchClients(matched.id)
      }
    }
  } catch {
    kongIdentityServers.value = []
  } finally {
    kongIdentityServersLoading.value = false
  }
}

async function fetchClients(serverId: string) {
  try {
    clientsLoading.value = true
    const { axiosInstance } = useAxios(formsConfig?.axiosRequestConfig)
    const url = `${formsConfig?.apiBaseUrl}/v1/auth-servers/${serverId}/clients`
    const resp = await axiosInstance.get(url)
    clients.value = resp.data?.data ?? []
  } catch {
    clients.value = []
  } finally {
    clientsLoading.value = false
  }
}

function handleServerChange(serverId: string | null) {
  // Skip if this is the KSelect reacting to programmatic selectedServer restore
  if (restoringServer) {
    restoringServer = false
    return
  }
  // Find the selected server and prefill issuer
  selectedServer.value = kongIdentityServers.value.find(s => s.id === serverId) || null
  if (selectedServer.value?.issuer) {
    issuer.value = selectedServer.value.issuer
  }
  // Reset client selection when server changes
  clientIds.value = null
  clientSecrets.value = null
  clients.value = []
  clientsLoading.value = !!serverId
  if (serverId) {
    fetchClients(serverId)
  }
}

function handleClientChange(index: number, clientId: string | null) {
  const next = [...clientIds.value]
  next[index] = clientId
  clientIds.value = next
}

function handleClientSecretChange(index: number, value: string) {
  const next = [...clientSecrets.value]
  next[index] = value
  clientSecrets.value = next
}

function addClientRow() {
  clientIds.value = [...clientIds.value, null]
  clientSecrets.value = [...clientSecrets.value, null]
}

function removeClientRow(index: number) {
  if (clientIds.value.length <= 1) return

  const nextIds = [...clientIds.value]
  nextIds.splice(index, 1)
  const nextSecrets = [...clientSecrets.value]
  nextSecrets.splice(index, 1)
  clientRowKeys.value = clientRowKeys.value.filter((_, i) => i !== index)

  // As `ArrayField` does: drop the removed row's errors, and move those of the rows after
  // it. A lone empty row left is no value (see the setters), so its errors go too.
  for (const [path, next] of [['config.client_id', nextIds], ['config.client_secret', nextSecrets]] as const) {
    onArrayItemRemoved(path, index)
    if (next.length === 1 && !next[0]) {
      onArrayItemRemoved(path, 0)
    }
  }

  clientIds.value = nextIds
  clientSecrets.value = nextSecrets
}

function getClientItemsForRow(index: number) {
  const selectedIds = clientIds.value
  return clientItems.value.map(item => ({
    ...item,
    disabled: selectedIds.some((id, i) => i !== index && id === item.value),
  }))
}

// The schema marks the `principals` record optional and gives it no default of its own,
// so FreeForm leaves it absent on create (`null`, or no key at all under
// `emptyFieldValue: 'undefined'`). `getDefault` forces the record and fills in its
// fields' defaults, where `getEmptyOrDefault` would return the empty value for it.
// Only the record's own scalar fields are kept: its nested records (`jit`, `actors`)
// each have their own prefill, which honours their version lock.
function principalsFieldDefaults(): Partial<OidcPrincipals> {
  const defaults: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(getDefault('config.principals') ?? {})) {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      defaults[key] = value
    }
  }
  return defaults as Partial<OidcPrincipals>
}

function currentPrincipals(): OidcPrincipals {
  return formData.config?.principals ?? (principalsFieldDefaults() as OidcPrincipals)
}

function handleUsePrincipalLookupChange(enabled: boolean) {
  // The directory/principals are already checked on mount (and cached), so toggling
  // lookup on/off just flips the flag — no extra network request.
  if (formData.config) {
    formData.config.principals = { ...currentPrincipals(), enabled }
  }
}

function handleLeaveConfirmed() {
  const type = leavePromptType.value
  leavePromptType.value = null
  // The consuming app owns navigation to the create pages; we only confirm intent
  // (unsaved-changes prompt) and emit. Client creation needs the auth server context.
  if (type === 'authServer') {
    emit('click:create-entity', { type: 'auth-server' })
  } else if (type === 'client') {
    emit('click:create-entity', { type: 'client', authServerId: selectedServer.value?.id })
  } else if (type === 'principal') {
    emit('click:create-entity', { type: 'principal' })
  }
}

// Auto-select the auth methods that match the mode: Kong Identity restricts to its four
// supported methods; External selects everything. Session stays in `auth_methods` but is
// presented separately, so preserve it on edit and default it on create/switch.
function applyAuthMethodsForMode(mode: PrincipalsMode) {
  const currentSession = (formData.config?.auth_methods ?? []).includes('session')
  const session = mode === MODE_EXTERNAL || !isEditing.value ? true : currentSession
  const methods = mode === MODE_KONG_IDENTITY ? [...KONG_IDENTITY_METHODS] : [...AUTH_METHODS]
  if (session) {
    methods.push('session')
  }
  if (formData.config) {
    formData.config.auth_methods = methods
  }
}

// React to mode switches (both radio cards write the same `selectedMode` ref via
// v-model). `oldMode` is the mode being left; the watcher only fires on actual
// changes, so re-selecting the same mode is a no-op.
watch(selectedMode, (newMode, oldMode) => {
  // Stash what the user entered in the mode being left, so it can be restored if they
  // toggle back instead of being lost.
  if (oldMode === MODE_KONG_IDENTITY) {
    kongIdentityCache.value = {
      issuer: issuer.value,
      clientId: clientIds.value,
      clientSecret: clientSecrets.value,
      selectedServer: selectedServer.value,
      clients: clients.value,
    }
  } else {
    externalCache.value = {
      issuer: issuer.value,
      clientId: clientIds.value,
      clientSecret: clientSecrets.value,
    }
  }

  // Restore the mode being entered from its cache, or clear if it's never been visited.
  if (newMode === MODE_KONG_IDENTITY) {
    const cached = kongIdentityCache.value
    if (formData.config) {
      formData.config.issuer = cached?.issuer ?? getEmptyValue()
    }
    // Through the setters, which turn the lone empty row the getters cached back into
    // an empty field: written as is, `[null]` would be submitted
    clientIds.value = cached?.clientId ?? null
    clientSecrets.value = cached?.clientSecret ?? null
    if (cached?.selectedServer) {
      restoringServer = true
    }
    selectedServer.value = cached?.selectedServer ?? null
    clients.value = cached?.clients ?? []
  } else {
    const cached = externalCache.value
    if (formData.config) {
      formData.config.issuer = cached?.issuer ?? getEmptyValue()
    }
    clientIds.value = cached?.clientId ?? null
    clientSecrets.value = cached?.clientSecret ?? null
    selectedServer.value = null
    clients.value = []
  }

  // Principal lookup is opt-in (the "Use principal lookup" toggle) in both modes, so it
  // starts off; other principals defaults are restored regardless.
  if (formData.config) {
    const principals = currentPrincipals()
    // Kong Identity adopts the host-resolved directory name; External stays 'default'
    // until the user opts in.
    const dir = newMode === MODE_KONG_IDENTITY
      ? formsConfig?.principalsDirectoryName ?? principals.directory
      : 'default'

    formData.config.principals = {
      ...principals,
      enabled: false,
      error_on_miss: true,
      match_consumer: true,
      match_consumer_groups: true,
      directory: dir,
    }
  }

  applyAuthMethodsForMode(newMode)
  emit('mode-change', newMode)
})
</script>

<style lang="scss" scoped>
.oidc-principals-section {
  display: flex;
  flex-direction: column;
}

.principals-header {
  color: var(--kui-color-text, $kui-color-text);
  font-size: var(--kui-font-size-40, $kui-font-size-40);
  font-weight: var(--kui-font-weight-semibold, $kui-font-weight-semibold);
  line-height: var(--kui-line-height-40, $kui-line-height-40);
  margin-bottom: var(--kui-space-40, $kui-space-40);
}

.principals-description {
  color: var(--kui-color-text-neutral, $kui-color-text-neutral);
  margin-bottom: var(--kui-space-50, $kui-space-50);

  // inline-flex keeps the "Learn more" text and its external-link icon on the same line
  // (so the icon wraps together with the text instead of dropping to its own line).
  a {
    align-items: center;
    display: inline-flex;
  }
}

.principals-create-guide {
  align-items: center;
  background-color: var(--kui-color-background-decorative-purple-weakest, $kui-color-background-decorative-purple-weakest);
  border-radius: var(--kui-border-radius-30, $kui-border-radius-30);
  display: flex;
  flex-direction: column;
  gap: var(--kui-space-40, $kui-space-40);
  margin-bottom: var(--kui-space-60, $kui-space-60);
  padding: var(--kui-space-80, $kui-space-80);
  text-align: center;
}

.principals-create-guide-title {
  color: var(--kui-color-text, $kui-color-text);
  font-size: var(--kui-font-size-40, $kui-font-size-40);
  font-weight: var(--kui-font-weight-semibold, $kui-font-weight-semibold);
}

.principals-create-guide-description {
  color: var(--kui-color-text-neutral, $kui-color-text-neutral);
  max-width: 640px;
}

.principals-create-guide-actions {
  display: flex;
  gap: var(--kui-space-40, $kui-space-40);
  margin-top: var(--kui-space-20, $kui-space-20);
}

.oidc-auth-mode {
  margin-bottom: var(--kui-space-60, $kui-space-60);
}

.oidc-auth-mode-radio-group {
  display: flex;
  flex-direction: row;
  gap: var(--kui-space-40, $kui-space-40);
}

.create-action {
  align-items: flex-start;
  background: none;
  border: none;
  color: var(--kui-color-text-primary, $kui-color-text-primary);
  cursor: pointer;
  display: flex;
  font-family: inherit;
  font-size: var(--kui-font-size-30, $kui-font-size-30);
  font-weight: var(--kui-font-weight-medium, $kui-font-weight-medium);
  gap: var(--kui-space-20, $kui-space-20);
  padding: 0;
  text-align: left;

  &:focus-visible {
    box-shadow: var(--kui-shadow-focus, $kui-shadow-focus);
  }

  .create-action-hint {
    color: var(--kui-color-text-neutral, $kui-color-text-neutral);
    font-size: var(--kui-font-size-20, $kui-font-size-20);
    margin-top: var(--kui-space-20, $kui-space-20);
  }
}

.client-row {
  align-items: flex-start;
  display: flex;
  gap: var(--kui-space-40, $kui-space-40);
  margin-top: var(--kui-space-40, $kui-space-40);

  .principals-client-select {
    flex: 1;
    margin-top: 0;
  }

  .principals-client-secret-wrapper {
    flex: 1;
  }

  .principals-client-secret {
    width: 100%;
  }
}

.remove-client-btn {
  align-items: center;
  background: none;
  border: none;
  color: var(--kui-color-text-primary, $kui-color-text-primary);
  cursor: pointer;
  display: flex;
  flex-shrink: 0;
  margin-top: var(--kui-space-30, $kui-space-30);
  padding: var(--kui-space-20, $kui-space-20);

  &:hover {
    color: var(--kui-color-text-danger, $kui-color-text-danger);
  }

  &:disabled,
  &:disabled:hover {
    color: var(--kui-color-text-disabled, $kui-color-text-disabled);
    cursor: not-allowed;
  }
}

.client-row-with-label .remove-client-btn {
  margin-top: 34px;
}

.add-client-inline {
  align-self: flex-start;
  margin: var(--kui-space-40, $kui-space-40) 0;
}

// External auth server mode: client_id + client_secret share a row.
.external-client-field {
  flex: 1;
  min-width: 0;

  .external-client-input {
    width: 100%;
  }

  // Schema help text renders as sanitized HTML (see #label-tooltip above) and is commonly
  // wrapped in a <p>; reset its default browser margin so it doesn't show as blank space
  // above/below the tooltip text.
  :deep(.k-tooltip p) {
    margin: 0;
  }
}

.principals-directory-select,
.principals-client-select {
  :deep(.dropdown-footer.dropdown-footer-sticky) {
    pointer-events: auto;
  }
}

.auth-mode-card-content {
  align-items: flex-start;
  display: flex;
  flex-direction: column;
  gap: var(--kui-space-20, $kui-space-20);
  text-align: left;

  .auth-mode-card-label {
    color: var(--kui-color-text, $kui-color-text);
    font-size: var(--kui-font-size-30, $kui-font-size-30);
    font-weight: var(--kui-font-weight-semibold, $kui-font-weight-semibold);
  }

  .auth-mode-card-description {
    color: var(--kui-color-text-neutral, $kui-color-text-neutral);
    font-size: var(--kui-font-size-20, $kui-font-size-20);
    font-weight: var(--kui-font-weight-regular, $kui-font-weight-regular);
  }
}

.oidc-auth-mode-radio-group :deep(.k-radio.radio-card.checked.card-horizontal) {
  .auth-mode-card-label {
    color: var(--kui-color-text-primary, $kui-color-text-primary);
  }
}
</style>
