<template>
  <!-- Keeps its content mounted while collapsed, so a reveal of a field in it opens it -->
  <KCollapse
    ref="collapse"
    v-model="collapsed"
    class="principals-advanced-settings"
    data-testid="principals-advanced-settings"
    :trigger-label="t('plugins.free-form.openid-connect.lookup.collapse_label')"
  >
    <!-- Principal-lookup-specific content requires the `principals` schema fields; sibling
         advanced settings (e.g. OIDC auth methods, in the default slot below) are unrelated
         and always render regardless. -->
    <template v-if="showPrincipalsFields">
      <slot name="banner" />
      <KAlert
        v-if="dataPlaneIncompatible"
        appearance="warning"
        class="principals-dp-version-alert"
        data-testid="oidc-principals-dp-version-alert"
        :message="t('plugins.free-form.openid-connect.principals.dp_version_alert')"
        show-icon
      />
      <FieldControl
        v-slot="{ ownErrors }"
        name="config.principals.enabled"
      >
        <div class="principals-field-group">
          <KInputSwitch
            data-testid="use-principal-lookup"
            :disabled="disabled"
            :model-value="lookupEnabled"
            @update:model-value="handleEnableToggle"
          >
            <template #label>
              <KLabel
                :info="t('plugins.free-form.openid-connect.lookup.toggle_info')"
                :tooltip-attributes="{ maxWidth: '300' }"
              >
                {{ t('plugins.free-form.openid-connect.lookup.toggle_label') }}
              </KLabel>
            </template>
          </KInputSwitch>
          <FieldErrors
            :errors="ownErrors"
            path="config.principals.enabled"
          />
        </div>
      </FieldControl>
      <div class="principals-field-group">
        <KSelect
          class="principals-lookup-method-select"
          data-testid="principals-lookup-method"
          :disabled="fieldsDisabled"
          :help="t('plugins.free-form.openid-connect.lookup.method.help')"
          :items="lookupMethodItems"
          :label="t('plugins.free-form.openid-connect.lookup.method.label')"
          :model-value="selectedLookupMethod"
          :placeholder="t('plugins.free-form.openid-connect.lookup.method.placeholder')"
          @update:model-value="handleLookupMethodChange"
        >
          <template #item-template="{ item }">
            <div class="lookup-method-item">
              <div class="lookup-method-item-label">
                {{ item.label }}
              </div>
              <div class="lookup-method-item-description">
                {{ (item as any).description }}
              </div>
            </div>
          </template>
        </KSelect>

        <FieldControl
          v-if="selectedLookupMethod === 'custom-identity'"
          v-slot="{ error, errorMessage }"
          name="config.principals.principal_by"
        >
          <KInput
            class="principals-custom-identity-name-input"
            data-testid="principals-custom-identity-name"
            :disabled="fieldsDisabled"
            :error="error"
            :error-message="errorMessage"
            :help="t('plugins.free-form.openid-connect.lookup.custom_identity_name.help')"
            :label="t('plugins.free-form.openid-connect.lookup.custom_identity_name.label')"
            :model-value="principalBy ?? undefined"
            :placeholder="t('plugins.free-form.openid-connect.lookup.custom_identity_name.placeholder')"
            @update:model-value="principalBy = $event"
          />
        </FieldControl>

        <FieldControl
          v-slot="{ error, errorMessage }"
          name="config.principals.principal_claim"
        >
          <KInput
            class="principals-token-claim-input"
            data-testid="principals-token-claim"
            :disabled="fieldsDisabled"
            :error="error"
            :error-message="errorMessage"
            :help="tokenClaimHelp"
            :label="t('plugins.free-form.openid-connect.lookup.token_claim.label')"
            :model-value="tokenClaimInput"
            :placeholder="t('plugins.free-form.openid-connect.lookup.token_claim.placeholder')"
            @update:model-value="handleTokenClaimChange"
          />
        </FieldControl>
      </div>
      <FieldControl
        v-slot="{ ownErrors }"
        name="config.principals.error_on_miss"
      >
        <div class="principals-field-group">
          <KLabel>{{ t('plugins.free-form.openid-connect.lookup.error_on_miss.label') }}</KLabel>
          <KRadio
            data-testid="principals-error-on-miss-true"
            :description="t('plugins.free-form.openid-connect.lookup.error_on_miss.reject_description')"
            :disabled="fieldsDisabled"
            :label="t('plugins.free-form.openid-connect.lookup.error_on_miss.reject_label')"
            :model-value="errorOnMiss ?? null"
            :selected-value="true"
            @change="errorOnMiss = true"
          />
          <KRadio
            data-testid="principals-error-on-miss-false"
            :description="t('plugins.free-form.openid-connect.lookup.error_on_miss.continue_description')"
            :disabled="fieldsDisabled"
            :label="t('plugins.free-form.openid-connect.lookup.error_on_miss.continue_label')"
            :model-value="errorOnMiss ?? null"
            :selected-value="false"
            @change="errorOnMiss = false"
          />
          <FieldErrors
            :errors="ownErrors"
            path="config.principals.error_on_miss"
          />
        </div>
      </FieldControl>

      <FieldControl
        v-slot="{ ownErrors }"
        name="config.principals.match_consumer"
      >
        <div class="principals-field-group">
          <KCheckbox
            data-testid="principals-match-consumer"
            :disabled="fieldsDisabled"
            :model-value="matchConsumer ?? false"
            @update:model-value="matchConsumer = $event"
          >
            {{ t('plugins.free-form.openid-connect.lookup.match_consumer.label') }}
            <template #description>
              {{ t('plugins.free-form.openid-connect.lookup.match_consumer.description') }}
              <KExternalLink
                class="principals-learn-more-link"
                hide-icon
                href="https://developer.konghq.com/identity/principals/"
                rel="noopener noreferrer"
                target="_blank"
              >
                {{ t('plugins.free-form.openid-connect.lookup.match_consumer.link') }}
              </KExternalLink>
            </template>
          </KCheckbox>
          <FieldErrors
            :errors="ownErrors"
            path="config.principals.match_consumer"
          />
        </div>
      </FieldControl>

      <FieldControl
        v-slot="{ ownErrors }"
        name="config.principals.match_consumer_groups"
      >
        <div class="principals-field-group">
          <KCheckbox
            data-testid="principals-match-consumer-groups"
            :disabled="fieldsDisabled"
            :model-value="matchConsumerGroups ?? false"
            @update:model-value="matchConsumerGroups = $event"
          >
            {{ t('plugins.free-form.openid-connect.lookup.match_consumer_groups.label') }}
            <template #description>
              {{ t('plugins.free-form.openid-connect.lookup.match_consumer_groups.description') }}
              <KExternalLink
                class="principals-learn-more-link"
                hide-icon
                href="https://developer.konghq.com/identity/principals/"
                rel="noopener noreferrer"
                target="_blank"
              >
                {{ t('plugins.free-form.openid-connect.lookup.match_consumer_groups.link') }}
              </KExternalLink>
            </template>
          </KCheckbox>
          <FieldErrors
            :errors="ownErrors"
            path="config.principals.match_consumer_groups"
          />
        </div>
      </FieldControl>

      <!-- principals.jit — the claims are shared with the Kong Identity
           principal lookup, so the fields follow the lookup toggle above and
           the min_ai_gateway_version lock. The cards set `all_claims`, so the
           errors of the record and of `all_claims` show under them; `claims`
           shows its own on its input. -->
      <FieldControl
        v-if="showJitSettings"
        v-slot="{ ownErrors: jitErrors }"
        name="config.principals.jit"
      >
        <div class="principals-field-group">
          <KLabel
            data-testid="principals-jit-label"
            :info="t('plugins.free-form.openid-connect.jit.section_info')"
            :tooltip-attributes="{ maxWidth: '300' }"
          >
            {{ t('plugins.free-form.openid-connect.jit.section_label') }}
          </KLabel>

          <FieldControl
            v-slot="{ ownErrors: allClaimsErrors }"
            name="all_claims"
          >
            <div>
              <div class="principals-jit-card-group">
                <KRadio
                  card
                  card-orientation="horizontal"
                  data-testid="principals-jit-all-claims"
                  :description="t('plugins.free-form.openid-connect.jit.all_claims.description')"
                  :disabled="jitDisabled"
                  :label="t('plugins.free-form.openid-connect.jit.all_claims.label')"
                  :label-attributes="jitVersionLabelAttributes"
                  :model-value="jitSharingMode"
                  selected-value="all"
                  @change="handleJitSharingChange('all')"
                />
                <KRadio
                  card
                  card-orientation="horizontal"
                  data-testid="principals-jit-subset-claims"
                  :description="t('plugins.free-form.openid-connect.jit.subset_claims.description')"
                  :disabled="jitDisabled"
                  :label="t('plugins.free-form.openid-connect.jit.subset_claims.label')"
                  :label-attributes="jitVersionLabelAttributes"
                  :model-value="jitSharingMode"
                  selected-value="subset"
                  @change="handleJitSharingChange('subset')"
                />
                <KRadio
                  card
                  card-orientation="horizontal"
                  data-testid="principals-jit-custom-claims"
                  :description="t('plugins.free-form.openid-connect.jit.custom_claims.description')"
                  :disabled="jitDisabled"
                  :label="t('plugins.free-form.openid-connect.jit.custom_claims.label')"
                  :label-attributes="jitVersionLabelAttributes"
                  :model-value="jitSharingMode"
                  selected-value="custom"
                  @change="handleJitSharingChange('custom')"
                />
              </div>
              <FieldErrors
                :errors="[...jitErrors, ...allClaimsErrors]"
                path="config.principals.jit"
              />
            </div>
          </FieldControl>
          <FieldControl
            v-if="jitSharingMode === 'custom'"
            v-slot="{ error, errorMessage }"
            name="claims"
          >
            <KInput
              class="principals-jit-claims-input"
              data-testid="principals-jit-claims"
              :disabled="jitDisabled"
              :error="error"
              :error-message="errorMessage"
              :help="t('plugins.free-form.openid-connect.jit.claims.help')"
              :label="t('plugins.free-form.openid-connect.jit.claims.label')"
              :label-attributes="jitVersionLabelAttributes"
              :model-value="claimsInput"
              :placeholder="t('plugins.free-form.openid-connect.jit.claims.placeholder')"
              @update:model-value="handleClaimsChange"
            />
          </FieldControl>
        </div>
      </FieldControl>
    </template>

    <!-- Host slot for sibling advanced settings (the OIDC auth methods + session
         management), rendered at the bottom so the form shows a single "additional
         settings" section instead of multiple collapses. Always rendered — unrelated
         to principals fields. -->
    <slot />
  </KCollapse>
</template>
<script setup lang="ts">
import { computed, inject, ref, useTemplateRef, watch } from 'vue'
import { isEqual } from 'lodash-es'
import { KAlert, KCheckbox, KCollapse, KInput, KInputSwitch, KLabel, KRadio, KSelect } from '@kong/kongponents'
import useI18n from '../../../../composables/useI18n'
import { FieldErrors, useFormShared, useRevealContainer } from '@kong-ui-public/freeform'
import FieldControl from '../../components/FieldControl.vue'
import type { EmptyValue, RecordFieldSchema } from '@kong-ui-public/freeform'
import { FORM_EDITING } from '../../const'

import type { ComputedRef } from 'vue'
import type { FreeFormPluginData } from '../../types'
import type { OidcConfigSubset, OidcPrincipals, OidcPrincipalsJit } from './types'

const { showPrincipalsFields = true, ...props } = defineProps<{
  /** Whether the fields are gated (loading, or no principals exist in the directory yet). */
  disabled?: boolean
  /** Whether a connected data plane node can't process Kong Identity principals (Gateway 3.15+ required). */
  dataPlaneIncompatible?: boolean
  /**
   * Whether the principal-lookup-specific content (banner, toggle, lookup method,
   * error-on-miss, linked consumer settings) renders at all.
   */
  showPrincipalsFields?: boolean
  /** Called when the opt-in toggle changes; the parent owns flipping principals.enabled. */
  onEnabledChange?: (enabled: boolean) => void
}>()

const { i18n: { t } } = useI18n()

const isEditingRef = inject<ComputedRef<boolean> | undefined>(FORM_EDITING, undefined)

// The collapse keeps its content mounted (`v-show`), so a reveal of a field in it (e.g.
// from the error summary) finds the field and opens the collapse.
const collapsed = ref(true)
const collapse = useTemplateRef<InstanceType<typeof KCollapse>>('collapse')
useRevealContainer({
  el: () => collapse.value?.$el,
  open: () => {
    collapsed.value = false
  },
})

// Read/write formData directly instead of useFormData(): the latter provides its own
// field path to descendants, which would corrupt relative path resolution for the
// sibling advanced settings rendered in the default slot (e.g. OIDC auth methods).
// PrincipalsSection owns the jit record's prefill: it survives the auth-mode
// switch that tears this component down.
const { formData, getEmptyValue, getSchema, getFieldVersionInfo } = useFormShared<FreeFormPluginData<OidcConfigSubset>>()

function usePrincipalsField<K extends keyof OidcPrincipals>(key: K) {
  return computed<OidcPrincipals[K] | undefined>({
    get: () => formData.config?.principals?.[key],
    set: (value) => {
      if (formData.config?.principals) {
        formData.config.principals[key] = value as OidcPrincipals[K]
      }
    },
  })
}

const lookupEnabledValue = usePrincipalsField('enabled')
const principalBy = usePrincipalsField('principal_by')
const principalClaim = usePrincipalsField('principal_claim')
const errorOnMiss = usePrincipalsField('error_on_miss')
const matchConsumer = usePrincipalsField('match_consumer')
const matchConsumerGroups = usePrincipalsField('match_consumer_groups')

const lookupEnabled = computed(() => lookupEnabledValue.value === true)

// Fields are inert when lookup is off.
const fieldsDisabled = computed(() => props.disabled || !lookupEnabled.value)

// ── JIT provisioning (config.principals.jit) ──────────────────────────────────

// The record appears in the schema as it rolls out (dev first, then
// production), so rendering is purely schema-driven — gateway-manager now
// supports jit as well, so there is no host check.
const jitSchema = computed(() => getSchema('$.config.principals.jit') as RecordFieldSchema | undefined)
const showJitSettings = computed(() => !!jitSchema.value)

// Two gates, both shared with the fields above. The claims ride along with the
// principal lookup, so they are inert when it is off; and the AI Gateway
// schema tags the record with min_ai_gateway_version, which locks the fields
// below 2.3 (fails open when the host pins no runtime version, like every
// other annotated field).
const jitVersionInfo = computed(() => getFieldVersionInfo('$.config.principals.jit'))
const jitDisabled = computed(() => fieldsDisabled.value || !!jitVersionInfo.value)

// The version lock as a label info icon, since neither control owns a tooltip
// of its own. Undefined unless the runtime is below 2.3.
const jitVersionLabelAttributes = computed(() => jitVersionInfo.value
  ? { info: jitVersionInfo.value.tooltip, tooltipAttributes: { maxWidth: '300' } }
  : undefined)

function useJitField<K extends keyof OidcPrincipalsJit>(key: K) {
  return computed<OidcPrincipalsJit[K] | undefined>({
    get: () => formData.config?.principals?.jit?.[key],
    set: (value) => {
      const jit = formData.config?.principals?.jit
      if (jit) {
        jit[key] = value as OidcPrincipalsJit[K]
      }
    },
  })
}

const allClaims = useJitField('all_claims')
const jitClaims = useJitField('claims')

// Three sharing options, one per payload shape:
//   all    → { all_claims: true }                        (every verified claim)
//   subset → { all_claims: false }                       (sub + iss)
//   custom → { all_claims: false, claims: [...] }        (the named claims only)
// A selected-but-empty custom choice is indistinguishable from subset on the
// model, so `customClaimsSelected` keeps radio 3 checked until a claim is
// typed — the payload stays subset-shaped until then.
const customClaimsSelected = ref(false)

const jitSharingMode = computed<'all' | 'subset' | 'custom' | null>(() => {
  if (allClaims.value === true) return 'all'
  if (hasValue(jitClaims.value)) return 'custom'
  if (allClaims.value === false) return customClaimsSelected.value ? 'custom' : 'subset'
  return null
})

// Leaving custom (either direction) makes the claims list meaningless — null
// it out so the payload never ships a value the (now hidden) input last held.
// The typed claims are cached so returning to custom restores them.
let cachedClaims: string[] | null = null

function handleJitSharingChange(mode: 'all' | 'subset' | 'custom') {
  if (mode === 'custom') {
    customClaimsSelected.value = true
    allClaims.value = false
    if (cachedClaims) {
      jitClaims.value = cachedClaims
      // Sync the display eagerly; the watcher would too, but this keeps the
      // restore deterministic and avoids a flash of the stale (cleared) text.
      claimsInput.value = encodeClaims(cachedClaims)
      cachedClaims = null
    }
    return
  }

  customClaimsSelected.value = false
  allClaims.value = mode === 'all'
  // Only overwrite the stash with a list the user actually had; claims is
  // already empty on a second consecutive leave-custom click, and nulling
  // there would drop the list stashed by the earlier switch.
  if (Array.isArray(jitClaims.value) && jitClaims.value.length > 0) {
    cachedClaims = [...jitClaims.value]
  }
  jitClaims.value = getEmptyValue()
}

const encodeClaims = (claims: string[] | null | undefined): string =>
  Array.isArray(claims) ? claims.filter(Boolean).join(', ') : ''

function parseClaims(value: string): string[] | EmptyValue {
  const parts = value.split(',').map(part => part.trim()).filter(Boolean)
  return parts.length > 0 ? parts : getEmptyValue()
}

// The input binds to the raw string and the model derives from it one-way:
// re-encoding the display on every keystroke would eat the separator the
// user is still typing (e.g. the trailing comma of "sub, ").
const claimsInput = ref(encodeClaims(jitClaims.value))

function handleClaimsChange(rawValue: string) {
  claimsInput.value = rawValue
  jitClaims.value = parseClaims(rawValue)
}

// Re-sync the display only when the model changes from elsewhere (e.g. an
// all/subset switch nulls the stashed claims), never while it reflects the
// user's typing.
watch(jitClaims, (claims) => {
  if (!isEqual(claims ?? null, parseClaims(claimsInput.value) ?? null)) {
    claimsInput.value = encodeClaims(claims)
  }
})

const lookupMethodItems = [
  {
    label: t('plugins.free-form.openid-connect.lookup.method.kong_identity_label'),
    value: 'kong-identity',
    description: t('plugins.free-form.openid-connect.lookup.method.kong_identity_description'),
  },
  {
    label: t('plugins.free-form.openid-connect.lookup.method.custom_identity_label'),
    value: 'custom-identity',
    description: t('plugins.free-form.openid-connect.lookup.method.custom_identity_description'),
  },
]

const hasValue = (value: unknown): boolean => {
  if (value === undefined || value === null || value === '') return false
  if (Array.isArray(value)) return value.length > 0
  return true
}

// principal_by is the true discriminator: it's only set for a custom-identity
// (type=custom) lookup. A principal_claim on its own is just an OIDC lookup
// against a non-`sub` claim, which is still the kong-identity method.
const selectedLookupMethod = ref<string>(hasValue(principalBy.value) ? 'custom-identity' : 'kong-identity')

// principal_claim is the value source in both modes (default `sub`), but in
// custom-identity mode that value is matched against the Custom identity name,
// so call out the pairing there.
const tokenClaimHelp = computed(() =>
  selectedLookupMethod.value === 'custom-identity'
    ? t('plugins.free-form.openid-connect.lookup.token_claim.help_custom')
    : t('plugins.free-form.openid-connect.lookup.token_claim.help'),
)

function encodeTokenClaim(claim: string[] | string | null | undefined): string {
  if (Array.isArray(claim) && claim.length > 0) {
    // Escape literal backslashes and dots within each part before joining
    return claim.map(part => part.replace(/[\\.]/g, m => `\\${m}`)).join('.')
  }
  if (typeof claim === 'string' && claim) {
    return claim
  }
  return ''
}

// Split on unescaped dots; `\.` and `\\` are escapes for literal dots/backslashes,
// any other backslash is kept as-is.
function parseTokenClaim(value: string): string[] | EmptyValue {
  if (!value) return getEmptyValue()
  const parts: string[] = []
  let current = ''
  for (let i = 0; i < value.length; i++) {
    const ch = value[i]
    if (ch === '\\' && (value[i + 1] === '.' || value[i + 1] === '\\')) {
      current += value[i + 1]
      i++
    } else if (ch === '.') {
      parts.push(current)
      current = ''
    } else {
      current += ch
    }
  }
  parts.push(current)
  const result = parts.map(part => part.trim()).filter(Boolean)
  // Unset rather than `[]`: the schema requires len_min 1 when the claim is present,
  // and an absent principal_claim already resolves to the gateway default (`sub`).
  return result.length > 0 ? result : getEmptyValue()
}

// One-time prefill on create: if principal_claim has never been set, write the gateway
// default `sub` into the model so users see it explicitly rather than an implicit default
// (and the shown value is the submitted one). Only fires once, on setup — later clears stay
// cleared. Skipped on edit: an absent claim on a saved record already resolves to `sub`, so
// writing it would dirty the form on load for no change in behavior.
if (!isEditingRef?.value && !hasValue(principalClaim.value)) {
  principalClaim.value = ['sub']
}

// The input binds to the raw string and the model derives from it one-way: re-encoding
// the display on every keystroke would corrupt in-progress escape sequences (a dangling
// `\` would round-trip into `\\`).
const tokenClaimInput = ref(encodeTokenClaim(principalClaim.value))

function handleTokenClaimChange(rawValue: string) {
  tokenClaimInput.value = rawValue
  principalClaim.value = parseTokenClaim(rawValue.trim())
}

// Re-sync the display only when the model changes from elsewhere (e.g. switching the
// lookup method clears the claim), never while it reflects the user's own typing.
// Both sides are normalized through `?? null` before comparing: `emptyFieldValue:
// 'undefined'` can make either side `undefined` while the other is `null`, and without
// this the mismatch would resync the display and clobber in-progress typing.
watch(principalClaim, (claim) => {
  const parsedInput = parseTokenClaim(tokenClaimInput.value.trim())
  if (!isEqual(claim ?? null, parsedInput ?? null)) {
    tokenClaimInput.value = encodeTokenClaim(claim)
  }
})

function handleLookupMethodChange(value: string | null) {
  selectedLookupMethod.value = value ?? 'kong-identity'
  if (value !== 'custom-identity') {
    principalBy.value = getEmptyValue()
    principalClaim.value = getEmptyValue()
  }
}

function handleEnableToggle(enabled: boolean) {
  if (props.onEnabledChange) {
    props.onEnabledChange(enabled)
  } else {
    lookupEnabledValue.value = enabled
  }
}
</script>

<style lang="scss" scoped>
.principals-advanced-settings {
  margin-top: var(--kui-space-70, $kui-space-70);

  :deep(.collapse-hidden-content) {
    display: flex;
    flex-direction: column;
    gap: var(--kui-space-70, $kui-space-70);
  }

  .principals-lookup-method-select :deep(.k-label) {
    margin-top: 0;
  }
}

.principals-field-group {
  display: flex;
  flex-direction: column;
  gap: var(--kui-space-40, $kui-space-40);

  .principals-token-claim-input,
  .principals-custom-identity-name-input,
  .principals-jit-claims-input {
    margin-top: var(--kui-space-40, $kui-space-40);
  }

  .principals-jit-card-group {
    display: flex;
    flex-direction: row;
    flex-wrap: wrap;
    gap: var(--kui-space-50, $kui-space-50);

    // Let the cards share the row evenly rather than hug their content
    > * {
      flex: 1;
      min-width: 220px;
    }

    // Card option labels read as section headers at the theme's label size
    // (14px in electric-lime); pin them to the helper-text scale so the cards
    // stay compact options. (.k-radio.radio-card out-specifies kongponents.)
    :deep(.k-radio.radio-card .radio-label) {
      font-size: var(--kui-font-size-20, $kui-font-size-20);
    }
  }

  .principals-learn-more-link {
    color: var(--kui-color-text-primary, $kui-color-text-primary);
    font-weight: var(--kui-font-weight-regular, $kui-font-weight-regular);
    gap: var(--kui-space-20, $kui-space-20);

    &:hover {
      color: var(--kui-color-text-primary-strong, $kui-color-text-primary-strong);
    }

    &:focus-visible {
      color: var(--kui-color-text-primary-stronger, $kui-color-text-primary-stronger);
    }

    &:active {
      color: var(--kui-color-text-primary-strongest, $kui-color-text-primary-strongest);
    }
  }
}

.lookup-method-item {
  display: flex;
  flex-direction: column;
  gap: var(--kui-space-10, $kui-space-10);
}

.lookup-method-item-label {
  color: var(--kui-color-text, $kui-color-text);
  font-weight: var(--kui-font-weight-semibold, $kui-font-weight-semibold);
}

.lookup-method-item-description {
  color: var(--kui-color-text-neutral, $kui-color-text-neutral);
}
</style>
