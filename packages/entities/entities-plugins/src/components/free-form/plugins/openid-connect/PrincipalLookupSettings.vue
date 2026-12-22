<template>
  <!-- Two sibling collapses. They live here, not in PrincipalsSection, because
       that component renders this one once per auth mode and would have to
       repeat both. Each is a RevealCollapse, so the form opens whichever one
       holds a field it reveals, e.g. from the error summary. -->

  <!-- Principal lookup. The content needs the `principals` schema fields, so the
       collapse goes with them instead of being left behind empty. -->
  <RevealCollapse
    v-if="showPrincipalsFields"
    class="principals-collapse"
    data-testid="principals-lookup-settings"
    :trigger-label="t('plugins.free-form.openid-connect.lookup.collapse_label')"
  >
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
          <!-- The slot's content goes inside the switch's own `<label for>`, so
               it holds the text and the tooltip directly: a nested `<KLabel>`
               here would render a `<label>` inside a `<label>`, which is invalid
               and costs the native click-the-label-to-toggle behaviour. -->
          <template #label>
            <span data-testid="principals-lookup-label">
              {{ t('plugins.free-form.openid-connect.lookup.toggle_label') }}
            </span>
            <KTooltip
              class="label-tooltip"
              max-width="300"
              :text="t('plugins.free-form.openid-connect.lookup.toggle_info')"
              :tooltip-id="lookupTooltipId"
              @click.prevent
            >
              <InfoIcon
                :aria-describedby="lookupTooltipId"
                class="tooltip-trigger-icon"
                :color="`var(--kui-color-text-neutral, ${KUI_COLOR_TEXT_NEUTRAL})`"
                tabindex="0"
              />
            </KTooltip>
          </template>
        </KInputSwitch>
        <FieldErrors
          :errors="ownErrors"
          path="config.principals.enabled"
        />
      </div>
    </FieldControl>
    <!-- What the lookup does, under the toggle that turns it on rather than on
         the method select below: it describes the whole section, and the select
         only picks how the lookup matches. -->
    <p
      class="principals-section-description"
      data-testid="principals-lookup-description"
    >
      {{ t('plugins.free-form.openid-connect.lookup.section_description') }}
    </p>
    <!-- The one control in this section that is deliberately NOT narrowed to
         "subject principal": `error_on_miss` is a single flag that the gateway
         enforces twice, once when the subject is not found and once when an
         actor is not found (an actor miss rejects with "actor not found in Kong
         Identity"). Its label and options stay generic because they govern
         both, and the option descriptions name the subject principal and the
         actor so the shared scope is visible. It sits above the fields that
         concern the subject alone — consumer linking and just-in-time
         provisioning most visibly, which is why those do say "subject
         principal" — because it is not something the lookup method or the
         claim changes. -->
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
    <div class="principals-field-group">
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

      <KSelect
        class="principals-lookup-method-select"
        data-testid="principals-lookup-method"
        :disabled="fieldsDisabled"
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
    </div>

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

    <!-- principals.actors — delegated principals. Same two gates as jit: the
         lookup toggle (the gateway rejects `actors.enabled` without
         `principals.enabled`, so disabling is how that entity check is made
         visible) and the min_ai_gateway_version lock. Unlike jit the record is
         optional and never prefilled, so everything below `enabled` only
         exists once the user turns it on — see `handleActorsToggle`. -->
    <FieldControl
      v-if="showActorsSettings"
      v-slot="{ ownErrors: actorsErrors }"
      name="config.principals.actors"
    >
      <div class="actors-settings">
        <FieldControl
          v-slot="{ ownErrors: actorsEnabledErrors }"
          name="enabled"
        >
          <div class="principals-field-group">
            <KInputSwitch
              data-testid="principals-actors-enabled"
              :disabled="actorsDisabled"
              :model-value="actorsEnabled"
              @update:model-value="handleActorsToggle"
            >
              <!-- Text and tooltip go straight into the switch's own label, as
                   above: no nested `<KLabel>`. -->
              <template #label>
                <span data-testid="principals-actors-label">
                  {{ t('plugins.free-form.openid-connect.actors.toggle_label') }}
                </span>
                <KTooltip
                  class="label-tooltip"
                  max-width="300"
                  :text="actorsToggleInfo"
                  :tooltip-id="actorsTooltipId"
                  @click.prevent
                >
                  <InfoIcon
                    :aria-describedby="actorsTooltipId"
                    class="tooltip-trigger-icon"
                    :color="`var(--kui-color-text-neutral, ${KUI_COLOR_TEXT_NEUTRAL})`"
                    tabindex="0"
                  />
                </KTooltip>
              </template>
            </KInputSwitch>
            <FieldErrors
              :errors="[...actorsErrors, ...actorsEnabledErrors]"
              path="config.principals.actors"
            />
          </div>
        </FieldControl>

        <template v-if="actorsEnabled">
          <!-- `actor` is the gateway's and the API's word for the principals the
               toggle above delegates to, and this is the first place the user
               sees it. Tie the two together in plain sight, under the toggle,
               rather than only in its tooltip, which many users never open. -->
          <p
            class="principals-section-description"
            data-testid="principals-actors-description"
          >
            {{ t('plugins.free-form.openid-connect.actors.section_description') }}
          </p>

          <FieldControl
            v-slot="{ ownErrors: sourcesErrors }"
            name="sources"
          >
            <div class="principals-field-group">
              <KLabel
                :info="t('plugins.free-form.openid-connect.actors.sources.info')"
                :tooltip-attributes="{ maxWidth: '300' }"
              >
                {{ t('plugins.free-form.openid-connect.actors.sources.label') }}
              </KLabel>

              <div
                v-for="(source, index) in actorSources"
                :key="index"
                class="actor-source-row"
              >
                <div class="actor-source-fields">
                  <FieldControl
                    v-slot="{ error, errorMessage }"
                    :name="`${index}.type`"
                  >
                    <KSelect
                      class="actor-source-type-select"
                      data-testid="principals-actors-source-type"
                      :disabled="actorsDisabled"
                      :error="error"
                      :help="errorMessage || undefined"
                      :items="actorSourceTypeItems"
                      :label="t('plugins.free-form.openid-connect.actors.sources.type.label')"
                      :label-attributes="actorsVersionLabelAttributes"
                      :model-value="source.type ?? undefined"
                      :placeholder="t('plugins.free-form.openid-connect.actors.sources.type.placeholder')"
                      @update:model-value="handleActorSourceTypeChange(index, $event)"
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
                  </FieldControl>

                  <!-- `claim` is required for a claim source and rejected for the
                       others, so the input only exists for that type. -->
                  <FieldControl
                    v-if="source.type === 'claim'"
                    v-slot="{ error, errorMessage }"
                    :name="`${index}.claim`"
                  >
                    <KInput
                      data-testid="principals-actors-source-claim"
                      :disabled="actorsDisabled"
                      :error="error || !!actorClaimError(index)"
                      :error-message="errorMessage || actorClaimError(index)"
                      :help="t('plugins.free-form.openid-connect.actors.sources.claim.help')"
                      :label="t('plugins.free-form.openid-connect.actors.sources.claim.label')"
                      :label-attributes="actorsVersionLabelAttributes"
                      :model-value="actorClaimInputs[index] ?? ''"
                      :placeholder="t('plugins.free-form.openid-connect.actors.sources.claim.placeholder')"
                      @update:model-value="handleActorClaimChange(index, $event)"
                    />
                  </FieldControl>

                  <!-- Only the act chain walks a depth; the other types ignore it. -->
                  <FieldControl
                    v-else-if="source.type === 'act_chain'"
                    v-slot="{ error, errorMessage }"
                    :name="`${index}.max_depth`"
                  >
                    <KInput
                      data-testid="principals-actors-source-max-depth"
                      :disabled="actorsDisabled"
                      :error="error"
                      :error-message="errorMessage"
                      :help="t('plugins.free-form.openid-connect.actors.sources.max_depth.help')"
                      :label="t('plugins.free-form.openid-connect.actors.sources.max_depth.label')"
                      :label-attributes="actorsVersionLabelAttributes"
                      :max="actorMaxDepthRange.max"
                      :min="actorMaxDepthRange.min"
                      :model-value="source.max_depth ?? ''"
                      type="number"
                      @update:model-value="handleActorMaxDepthChange(index, $event)"
                    />
                  </FieldControl>
                </div>

                <!-- One source is the common case and the list can't go empty
                     while the block is on (`len_min 1`), so the last row has
                     nothing to remove and offers no button. -->
                <button
                  v-if="actorSources.length > 1"
                  :aria-label="t('plugins.free-form.openid-connect.actors.sources.remove')"
                  class="remove-actor-source-btn"
                  data-testid="remove-actor-source-action"
                  :disabled="actorsDisabled"
                  type="button"
                  @click="removeActorSourceRow(index)"
                >
                  <CloseIcon :size="`var(--kui-icon-size-30, ${KUI_ICON_SIZE_30})`" />
                </button>
              </div>

              <KButton
                appearance="tertiary"
                class="add-actor-source"
                data-testid="add-actor-source-action"
                :disabled="actorsDisabled || actorSources.length >= maxActorSources"
                icon
                type="button"
                @click="addActorSourceRow()"
              >
                <AddIcon />
                {{ t('plugins.free-form.openid-connect.actors.sources.add') }}
              </KButton>

              <FieldErrors
                :errors="[...sourcesErrors, ...actorSourcesErrors]"
                path="config.principals.actors.sources"
              />
            </div>
          </FieldControl>

          <!-- An absent `principal_by` means the actors inherit the subject's
               lookup, so the select states that choice instead of leaving it to
               an empty input, and only the custom one reveals the name. -->
          <div class="principals-field-group">
            <KSelect
              class="principals-actors-principal-by-select"
              data-testid="principals-actors-principal-by-method"
              :disabled="actorsDisabled"
              :items="actorsPrincipalByMethodItems"
              :label="t('plugins.free-form.openid-connect.actors.principal_by.method.label')"
              :label-attributes="actorsVersionLabelAttributes"
              :model-value="actorsPrincipalByMethod"
              :placeholder="t('plugins.free-form.openid-connect.actors.principal_by.method.placeholder')"
              @update:model-value="handleActorsPrincipalByMethodChange"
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
              v-if="actorsPrincipalByMethod === 'custom'"
              v-slot="{ error, errorMessage }"
              name="principal_by"
            >
              <KInput
                class="principals-actors-principal-by-input"
                data-testid="principals-actors-principal-by"
                :disabled="actorsDisabled"
                :error="error"
                :error-message="errorMessage"
                :help="t('plugins.free-form.openid-connect.actors.principal_by.help')"
                :label="t('plugins.free-form.openid-connect.actors.principal_by.label')"
                :label-attributes="actorsVersionLabelAttributes"
                :model-value="actorsPrincipalBy ?? undefined"
                :placeholder="t('plugins.free-form.openid-connect.actors.principal_by.placeholder')"
                @update:model-value="handleActorsPrincipalByChange"
              />
            </FieldControl>
          </div>
        </template>
      </div>
    </FieldControl>
  </RevealCollapse>

  <!-- Additional settings: the sibling advanced settings hosted in the default
       slot (the OIDC auth methods + session management). They are unrelated to
       principal access, so this collapse renders even when the one above does
       not. -->
  <RevealCollapse
    class="principals-collapse"
    data-testid="principals-additional-settings"
    :trigger-label="t('plugins.free-form.openid-connect.advanced_fields.collapse_label')"
  >
    <slot />
  </RevealCollapse>
</template>
<script setup lang="ts">
import { computed, inject, ref, useId, watch } from 'vue'
import { isEqual } from 'lodash-es'
import { KAlert, KButton, KCheckbox, KInput, KInputSwitch, KLabel, KRadio, KSelect, KTooltip } from '@kong/kongponents'
import { AddIcon, CloseIcon, InfoIcon } from '@kong/icons'
import { KUI_COLOR_TEXT_NEUTRAL, KUI_ICON_SIZE_30 } from '@kong/design-tokens'
import useI18n from '../../../../composables/useI18n'
import { FieldErrors, RevealCollapse, useFormShared } from '@kong-ui-public/freeform'
import FieldControl from '../../components/FieldControl.vue'
import type { ArrayFieldSchema, EmptyValue, FieldError, NumberLikeFieldSchema, RecordFieldSchema } from '@kong-ui-public/freeform'
import { FORM_EDITING } from '../../const'
import { encodeClaimPath, parseClaimPath } from './claimPath'

import type { ComputedRef } from 'vue'
import type { FreeFormPluginData } from '../../types'
import type {
  OidcConfigSubset,
  OidcPrincipals,
  OidcPrincipalsActorSource,
  OidcPrincipalsActorSourceType,
  OidcPrincipalsActors,
  OidcPrincipalsJit,
} from './types'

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

// The two switch labels own their info tooltips inline rather than through
// KLabel (see the template), so they mint the ids that tie each trigger icon to
// its tooltip the way KLabel does.
const lookupTooltipId = useId()
const actorsTooltipId = useId()

const isEditingRef = inject<ComputedRef<boolean> | undefined>(FORM_EDITING, undefined)

// Read/write formData directly instead of useFormData(): the latter provides its own
// field path to descendants, which would corrupt relative path resolution for the
// sibling advanced settings rendered in the default slot (e.g. OIDC auth methods).
// PrincipalsSection owns the jit record's prefill: it survives the auth-mode
// switch that tears this component down.
const { formData, getDefault, getEmptyValue, getSchema, getFieldVersionInfo, onArrayItemRemoved } = useFormShared<FreeFormPluginData<OidcConfigSubset>>()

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
const tokenClaimInput = ref(encodeClaimPath(principalClaim.value))

function handleTokenClaimChange(rawValue: string) {
  tokenClaimInput.value = rawValue
  principalClaim.value = parseClaimPath(rawValue.trim(), getEmptyValue())
}

// Re-sync the display only when the model changes from elsewhere (e.g. switching the
// lookup method clears the claim), never while it reflects the user's own typing.
// Both sides are normalized through `?? null` before comparing: `emptyFieldValue:
// 'undefined'` can make either side `undefined` while the other is `null`, and without
// this the mismatch would resync the display and clobber in-progress typing.
watch(principalClaim, (claim) => {
  const parsedInput = parseClaimPath(tokenClaimInput.value.trim(), getEmptyValue())
  if (!isEqual(claim ?? null, parsedInput ?? null)) {
    tokenClaimInput.value = encodeClaimPath(claim)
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

// ── Actor principals (config.principals.actors) ──────────────────────────────

// Schema-driven like jit: the record appears as it rolls out, and both hosts
// (gateway-manager, ai-manager) render it once it is there.
const showActorsSettings = computed(() => !!getSchema('$.config.principals.actors'))

// The same two gates as jit. The lookup gate is load-bearing here rather than
// cosmetic: the gateway's entity check rejects `actors.enabled` unless
// `principals.enabled` is true, so the controls go inert instead of letting the
// user build a config that can only fail on save.
const actorsVersionInfo = computed(() => getFieldVersionInfo('$.config.principals.actors'))
const actorsDisabled = computed(() => fieldsDisabled.value || !!actorsVersionInfo.value)

const actorsVersionLabelAttributes = computed(() => actorsVersionInfo.value
  ? { info: actorsVersionInfo.value.tooltip, tooltipAttributes: { maxWidth: '300' } }
  : undefined)

// The switch owns the only tooltip the block has while it is off, so the version
// lock leads there — it is what explains why nothing can be turned on.
const actorsToggleInfo = computed(() => {
  const info = t('plugins.free-form.openid-connect.actors.toggle_info')
  return actorsVersionInfo.value ? `${actorsVersionInfo.value.tooltip} ${info}` : info
})

const actorsRecord = computed<OidcPrincipalsActors | null | undefined>(() => formData.config?.principals?.actors)
const actorsEnabled = computed(() => actorsRecord.value?.enabled === true)
const actorsPrincipalBy = computed(() => actorsRecord.value?.principal_by)

const actorSources = computed<OidcPrincipalsActorSource[]>(() => {
  const sources = actorsRecord.value?.sources
  return Array.isArray(sources) ? sources : []
})

// Read the cap and the depth bounds off the schema so a change in kong-ee lands
// here without an edit.
const maxActorSources = computed(() => getSchema<ArrayFieldSchema>('$.config.principals.actors.sources')?.len_max ?? 5)

// Paths into an array ELEMENT are written without the `$.` root: the schema map
// is keyed from `config` down, so a leading `$` makes every segment unresolvable
// and leaves the `0` index un-generalized, missing the element schema entirely.
const ACTOR_MAX_DEPTH_PATH = 'config.principals.actors.sources.0.max_depth'

const actorMaxDepthRange = computed(() => {
  const [min, max] = getSchema<NumberLikeFieldSchema>(ACTOR_MAX_DEPTH_PATH)?.between ?? []
  return { min, max }
})

const actorSourceTypeItems = [
  {
    label: t('plugins.free-form.openid-connect.actors.sources.type.client_id_label'),
    value: 'client_id',
    description: t('plugins.free-form.openid-connect.actors.sources.type.client_id_description'),
  },
  {
    label: t('plugins.free-form.openid-connect.actors.sources.type.claim_label'),
    value: 'claim',
    description: t('plugins.free-form.openid-connect.actors.sources.type.claim_description'),
  },
  {
    label: t('plugins.free-form.openid-connect.actors.sources.type.act_chain_label'),
    value: 'act_chain',
    description: t('plugins.free-form.openid-connect.actors.sources.type.act_chain_description'),
  },
]

// What the user entered before turning the block off, so turning it back on in
// the same session doesn't cost them the rows (see `handleActorsToggle`).
let cachedActors: Pick<OidcPrincipalsActors, 'sources' | 'principal_by'> | null = null

// Deliberately no prefill, unlike jit: the record is optional (`required =
// false`) and off by default, and a config saved before it existed must come
// back out of the form unchanged. It is materialized here instead, the moment
// the user opts in, so the writes below have somewhere to land.
function handleActorsToggle(enabled: boolean) {
  const principals = formData.config?.principals
  if (!principals) return

  if (!principals.actors) {
    principals.actors = getDefault('$.config.principals.actors') as OidcPrincipalsActors
  }
  const actors = principals.actors
  actors.enabled = enabled

  if (!enabled) {
    // A half-filled row would otherwise still ship and be rejected on a field
    // the user can no longer see, so clear rather than leave it behind.
    if (hasValue(actors.sources) || hasValue(actors.principal_by)) {
      cachedActors = { sources: actors.sources, principal_by: actors.principal_by }
    }
    actors.sources = getEmptyValue()
    actors.principal_by = getEmptyValue()
    // The name is gone with the record, so the method goes back to inherit
    // unless the cache below brings one back.
    actorsCustomPrincipalBySelected.value = false
    return
  }

  if (cachedActors) {
    actors.sources = cachedActors.sources
    actors.principal_by = cachedActors.principal_by
    cachedActors = null
  }
  // The gateway requires at least one source while the record is on, so open
  // with a row to fill in rather than an empty list and an error.
  if (actorSources.value.length === 0) {
    setActorSources([{}])
  }
}

function setActorSources(next: OidcPrincipalsActorSource[]) {
  const actors = formData.config?.principals?.actors
  if (!actors) return
  // Unset rather than `[]`: the schema requires len_min 1 when sources is present.
  actors.sources = next.length > 0 ? next : getEmptyValue()
}

// Rows are replaced, never mutated in place, so the watcher below sees every change.
function updateActorSource(index: number, patch: Partial<OidcPrincipalsActorSource>) {
  setActorSources(actorSources.value.map((source, i) => i === index ? { ...source, ...patch } : source))
}

function addActorSourceRow() {
  setActorSources([...actorSources.value, {}])
}

function removeActorSourceRow(index: number) {
  const next = [...actorSources.value]
  next.splice(index, 1)
  // As `ArrayField` does: drop the removed row's errors, and move those of the
  // rows after it along with them.
  onArrayItemRemoved('config.principals.actors.sources', index)
  setActorSources(next)
}

function handleActorSourceTypeChange(index: number, value: string | null) {
  const type = (value ?? getEmptyValue()) as OidcPrincipalsActorSourceType | EmptyValue
  const source = actorSources.value[index]
  updateActorSource(index, {
    type,
    // `claim` is rejected for any type but `claim`, and `max_depth` is only read
    // by the act chain — neither survives a type change. The depth is seeded
    // with the schema default so the shown value is the submitted one.
    claim: type === 'claim' ? source?.claim ?? getEmptyValue() : getEmptyValue(),
    max_depth: type === 'act_chain'
      ? source?.max_depth ?? getDefault(ACTOR_MAX_DEPTH_PATH)
      : getEmptyValue(),
  })
}

function handleActorMaxDepthChange(index: number, rawValue: string) {
  const trimmed = `${rawValue}`.trim()
  const depth = Number(trimmed)
  updateActorSource(index, {
    max_depth: trimmed === '' || !Number.isFinite(depth) ? getEmptyValue() : depth,
  })
}

const actorsPrincipalByMethodItems = [
  {
    label: t('plugins.free-form.openid-connect.actors.principal_by.method.inherit_label'),
    value: 'inherit',
    description: t('plugins.free-form.openid-connect.actors.principal_by.method.inherit_description'),
  },
  {
    label: t('plugins.free-form.openid-connect.actors.principal_by.method.custom_label'),
    value: 'custom',
    description: t('plugins.free-form.openid-connect.actors.principal_by.method.custom_description'),
  },
]

// `principal_by` is the only trace the method leaves on the model — absent means
// the actors inherit the subject's lookup — so the choice is read off it. A
// selected-but-still-empty custom choice is indistinguishable from inherit
// there, so the ref keeps that option chosen until a name is typed (as the jit
// cards do), without writing anything to the payload.
const actorsCustomPrincipalBySelected = ref(false)

const actorsPrincipalByMethod = computed<'inherit' | 'custom'>(() =>
  hasValue(actorsPrincipalBy.value) || actorsCustomPrincipalBySelected.value ? 'custom' : 'inherit',
)

function handleActorsPrincipalByMethodChange(value: string | null) {
  actorsCustomPrincipalBySelected.value = value === 'custom'
  if (value !== 'custom') {
    const actors = formData.config?.principals?.actors
    if (actors) {
      actors.principal_by = getEmptyValue()
    }
  }
}

function handleActorsPrincipalByChange(value: string) {
  const actors = formData.config?.principals?.actors
  if (actors) {
    actors.principal_by = value || getEmptyValue()
  }
}

// One raw string per row, parallel by index: the claim inputs bind to it and the
// model derives from it one-way, for the same reason as the principal claim
// above (re-encoding on every keystroke would corrupt an in-progress escape).
const actorClaimInputs = ref<string[]>(actorSources.value.map(source => encodeClaimPath(source.claim)))

function handleActorClaimChange(index: number, rawValue: string) {
  actorClaimInputs.value[index] = rawValue
  updateActorSource(index, { claim: parseClaimPath(rawValue.trim(), getEmptyValue()) })
}

// Re-sync a row's display only when its model value came from elsewhere — a row
// was added or removed and the rest shifted up, a type change cleared the claim,
// the block was turned back on and restored the cache — never while it reflects
// the user's own typing. Mapping the new list also resizes the array.
watch(actorSources, (sources) => {
  actorClaimInputs.value = sources.map((source, index) => {
    const raw = actorClaimInputs.value[index] ?? ''
    return isEqual(source.claim ?? null, parseClaimPath(raw.trim(), getEmptyValue()) ?? null)
      ? raw
      : encodeClaimPath(source.claim)
  })
})

// The entity checks the gateway runs on the record, mirrored so they show while
// the user is still editing instead of only after a rejected save. The fourth
// check (actors.enabled requires principals.enabled) is covered by `actorsDisabled`.
const actorSourcesErrors = computed<FieldError[]>(() => {
  if (!actorsEnabled.value || actorsDisabled.value) return []

  const path = 'config.principals.actors.sources'
  const errors: FieldError[] = []
  if (actorSources.value.length === 0) {
    errors.push({ path, message: t('plugins.free-form.openid-connect.actors.sources.required') })
  }
  // Multiple `claim` sources are allowed — one per claim that may name an actor
  // — but the other two resolve a single actor each, so they can only appear once.
  const countOfType = (type: OidcPrincipalsActorSourceType) =>
    actorSources.value.filter(source => source.type === type).length
  if (countOfType('client_id') > 1) {
    errors.push({ path, message: t('plugins.free-form.openid-connect.actors.sources.duplicate_client_id') })
  }
  if (countOfType('act_chain') > 1) {
    errors.push({ path, message: t('plugins.free-form.openid-connect.actors.sources.duplicate_act_chain') })
  }
  return errors
})

function actorClaimError(index: number): string {
  const source = actorSources.value[index]
  if (actorsDisabled.value || source?.type !== 'claim' || hasValue(source.claim)) return ''
  return t('plugins.free-form.openid-connect.actors.sources.claim.required')
}
</script>

<style lang="scss" scoped>
// Shared by both collapses so they sit, and space their sections, alike.
.principals-collapse {
  margin-top: var(--kui-space-70, $kui-space-70);

  :deep(.collapse-hidden-content) {
    display: flex;
    flex-direction: column;
    gap: var(--kui-space-70, $kui-space-70);
  }
}

.principals-field-group {
  display: flex;
  flex-direction: column;
  gap: var(--kui-space-40, $kui-space-40);

  // The select sits under the token claim input, and the custom identity name
  // input under the select: a step below what they follow, rather than at the
  // tighter gap the group puts between peer controls.
  .principals-lookup-method-select {
    margin-top: var(--kui-space-40, $kui-space-40);

    :deep(.k-label) {
      margin-top: 0;
    }
  }

  .principals-custom-identity-name-input,
  .principals-actors-principal-by-input,
  .principals-jit-claims-input {
    margin-top: var(--kui-space-40, $kui-space-40);
  }

  .principals-actors-principal-by-select :deep(.k-label) {
    margin-top: 0;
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

// The info icons on the two switch labels are rendered here, not by KLabel, so
// KLabel's own scoped rules for `.label-tooltip` can't reach them. Repeat them
// against the same tokens: 16px icon, the help cursor that says it is a hint
// rather than a control, and the gap that separates it from the label text.
.label-tooltip {
  margin-left: var(--kui-space-40, $kui-space-40);

  .tooltip-trigger-icon {
    cursor: help;
    height: var(--kui-icon-size-30, $kui-icon-size-30) !important;
    width: var(--kui-icon-size-30, $kui-icon-size-30) !important;
  }

  // The tooltip renders inside the label, which is semibold; its own text is not.
  :deep(.k-tooltip) {
    font-weight: var(--kui-font-weight-regular, $kui-font-weight-regular);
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

// The actors block nests its own sections (the toggle, the source list, the
// custom identity name) inside one FieldControl, so they miss the spacing the
// collapse puts between the sections above. Repeat it here, rather than the
// tighter `principals-field-group` gap that belongs between controls within a
// section, so a revealed section sits the same distance from its toggle as
// every other section in this form.
.actors-settings {
  display: flex;
  flex-direction: column;
  gap: var(--kui-space-70, $kui-space-70);
}

// What a section does, under the toggle that turns it on: it belongs to that
// toggle, so it pulls up against it rather than taking the full gap the
// surrounding flex column puts between sections.
.principals-section-description {
  color: var(--kui-color-text-neutral, $kui-color-text-neutral);
  font-size: var(--kui-font-size-20, $kui-font-size-20);
  line-height: var(--kui-line-height-20, $kui-line-height-20);
  margin: calc(-1 * var(--kui-space-60, $kui-space-60)) 0 0;
}

.actor-source-row {
  align-items: flex-start;
  display: flex;
  gap: var(--kui-space-40, $kui-space-40);
}

.actor-source-fields {
  display: flex;
  flex: 1;
  gap: var(--kui-space-40, $kui-space-40);
  min-width: 0;

  // Share the row evenly between the type select and whatever the type reveals
  > * {
    flex: 1;
    min-width: 0;
  }

  .actor-source-type-select :deep(.k-label) {
    margin-top: 0;
  }
}

// Every row carries labels (unlike the client rows, which label the first one
// only), so the button clears the label line on all of them.
.remove-actor-source-btn {
  align-items: center;
  background: none;
  border: none;
  color: var(--kui-color-text-primary, $kui-color-text-primary);
  cursor: pointer;
  display: flex;
  flex-shrink: 0;
  margin-top: 34px;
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

.add-actor-source {
  align-self: flex-start;
}
</style>
