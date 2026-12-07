<template>
  <CollapsibleSection
    v-model:expanded="expanded"
    :label="t('plugins.free-form.metering-and-billing.sections.subject.title')"
  >
    <div
      class="ff-mb-subject"
      :class="{ 'ff-mb-subject-advanced': isAdvanced }"
      data-testid="ff-mb-subject"
    >
      <!--
        Picks `config.subject.look_up_value_in` in basic mode. A plain `KSelect`, not an
        `EnumField`: "Advanced expression" is not a value the Gateway accepts there, so the
        select must be able to show an option that never reaches the data.
      -->
      <FieldControl
        v-slot="{ error, errorMessage }"
        name="config.subject.look_up_value_in"
      >
        <KSelect
          class="ff-mb-subject-mode"
          data-testid="ff-config.subject.look_up_value_in"
          :error="error"
          :help="errorMessage || modeHelp"
          :items="modeItems"
          :kpop-attributes="{ 'data-testid': 'ff-enum-config.subject.look_up_value_in-items' }"
          :label="t('plugins.free-form.metering-and-billing.fields.look_up_value_in.label')"
          :model-value="selectedMode"
          @update:model-value="handleModeChange"
        />
      </FieldControl>

      <template v-if="!isAdvanced">
        <StringField
          v-if="showSubjectField"
          :help="t('plugins.free-form.metering-and-billing.fields.subject_field.help')"
          :label="t('plugins.free-form.metering-and-billing.fields.subject_field.label')"
          name="config.subject.field"
          :placeholder="t('plugins.free-form.metering-and-billing.fields.subject_field.placeholder')"
        />
      </template>

      <template v-else>
        <ExpressionCelField
          v-if="expression.available.value"
          :label="t('plugins.free-form.metering-and-billing.fields.subject_advanced.expression.label')"
          :label-attributes="{ info: t('plugins.free-form.metering-and-billing.fields.subject_advanced.expression.info') }"
          name="expressions.subject_advanced"
        >
          <template #help>
            <i18nT keypath="plugins.free-form.metering-and-billing.fields.subject_advanced.expression.help">
              <template #from>
                <code>x-tenant-id</code>
              </template>
              <template #to>
                <code>http.headers.x_tenant_id</code>
              </template>
              <template #link>
                <KExternalLink
                  hide-icon
                  :href="externalLinks.condition"
                >
                  {{ t('plugins.free-form.metering-and-billing.fields.subject_advanced.expression.learn') }}
                </KExternalLink>
              </template>
            </i18nT>
          </template>
        </ExpressionCelField>

        <div
          class="ff-mb-subject-chip-row"
          data-testid="ff-mb-subject-examples"
        >
          <span class="ff-mb-subject-chip-label">
            {{ t('plugins.free-form.metering-and-billing.fields.subject_advanced.examples.label') }}
          </span>
          <button
            v-for="example in examples"
            :key="example.expression"
            class="ff-mb-subject-chip"
            type="button"
            @click="applyExample(example.expression)"
          >
            {{ example.label }}
          </button>
        </div>

        <StringField
          :error="fallbackMissing"
          :error-message="t('plugins.free-form.metering-and-billing.fields.subject_advanced.fallback.required')"
          :expression-editor="false"
          :help="t('plugins.free-form.metering-and-billing.fields.subject_advanced.fallback.help')"
          :label="t('plugins.free-form.metering-and-billing.fields.subject_advanced.fallback.label')"
          name="config.subject_advanced"
          :placeholder="t('plugins.free-form.metering-and-billing.fields.subject_advanced.fallback.placeholder')"
          required
        />

        <KAlert
          v-if="hasIncompatibleDataPlane"
          appearance="warning"
          data-testid="ff-mb-subject-dp-version-alert"
          show-icon
        >
          <strong>{{ t('plugins.free-form.metering-and-billing.fields.subject_advanced.dp_warning.title') }}</strong>
          {{ t('plugins.free-form.metering-and-billing.fields.subject_advanced.dp_warning.body') }}
        </KAlert>
      </template>
    </div>
  </CollapsibleSection>
</template>

<script setup lang="ts">
import { computed, inject, ref, watch } from 'vue'
import { cloneDeep, isPlainObject, set } from 'lodash-es'
import { KAlert, KExternalLink, KSelect } from '@kong/kongponents'
import { StringField, useExpressionField, useFormShared } from '@kong-ui-public/freeform'
import type { SelectItem } from '@kong/kongponents'
import { FORMS_CONFIG } from '../../const'
import { allTargetsSupport } from '../../cel-editor'
import CollapsibleSection from '../../components/CollapsibleSection.vue'
import ExpressionCelField from '../../components/ExpressionCelField'
import FieldControl from '../../components/FieldControl.vue'
import externalLinks from '../../../../external-links'
import useI18n from '../../../../composables/useI18n'
import type { FreeFormPluginData } from '../../types'
import type { KongManagerPluginFormConfig, KonnectPluginFormConfig } from '../../../../types'

/**
 * "Who to bill (subject)": a lookup in the request (`config.subject`), or a CEL
 * expression (`config.subject_advanced` and its twin `expressions.subject_advanced`).
 *
 * The expression is the primary control and the plain `config.subject_advanced` is its
 * fallback, so the pair is laid out here rather than by `ExpressionEditor`, which shows the
 * plain value first and the expression collapsed beneath it.
 */

interface SubjectConfig {
  subject?: { look_up_value_in?: string | null, field?: string | null } | null
  subject_advanced?: string | null
}

// Not a value of `look_up_value_in`: it only exists in the select
const ADVANCED = '__advanced'
const BY_LOOKUP_FIELD = ['header', 'query']
// What billing falls back to when the expression gives no subject; prefilled so the
// field is never left empty (and the form never submits an expression without it)
const DEFAULT_FALLBACK = 'unattributed'
// Data planes older than this drop `subject_advanced`
const MIN_DP_VERSION = '3.17.0.0-rc.1'

const { i18n: { t }, i18nT } = useI18n()

// Read/write formData directly instead of useFormData(): the latter provides its own
// field path to descendants, which would corrupt relative path resolution for the
// `<Field>`s rendered below this component (same reasoning as PrincipalsSection).
const { formData, getSchema, getSelectItems, getDefault, getEmptyValue } = useFormShared<FreeFormPluginData<SubjectConfig>>()

const formsConfig = inject<KonnectPluginFormConfig | KongManagerPluginFormConfig | undefined>(FORMS_CONFIG, undefined)
const expression = useExpressionField('config.subject_advanced')

const expanded = ref(true)

/**
 * One-click expressions, so each has to work as it stands on either host.
 *
 * That rules out two kinds of example. `principal.*` is Kong Identity, a Konnect concept,
 * so it reads as dead wording in Kong Manager. `kong.ctx.shared.*` holds whatever a
 * higher-priority plugin put there and the Gateway populates no key of its own, so an
 * example reading one type-checks and then falls through to its fallback on every request —
 * worse than offering no example at all. What is left is the request, the authenticated
 * Consumer, and the Route, which every Gateway fills in.
 */
const examples = computed(() => [
  { label: t('plugins.free-form.metering-and-billing.fields.subject_advanced.examples.tenant_header'), expression: 'http.headers.x_tenant_id != null ? http.headers.x_tenant_id : consumer.username' },
  { label: t('plugins.free-form.metering-and-billing.fields.subject_advanced.examples.consumer_route'), expression: 'consumer.username + \':\' + route.name' },
  // Header names are lowercase, with `_` for `-`: `X-Customer-ID` is `x_customer_id`
  { label: t('plugins.free-form.metering-and-billing.fields.subject_advanced.examples.normalize_header'), expression: 'http.headers.x_customer_id' },
  { label: t('plugins.free-form.metering-and-billing.fields.subject_advanced.examples.fixed'), expression: '\'acme-corp\'' },
])

// Older control planes return a schema without `subject_advanced`: no advanced option at all
const advancedSupported = computed(() => !!getSchema('config.subject_advanced'))

const hasLiteral = computed(() => {
  const literal = formData.config?.subject_advanced
  return typeof literal === 'string' && literal !== ''
})

// Not persisted: it starts from the data (a saved plugin with a fallback subject opens in
// advanced mode) and follows it when the data arrives later. Clearing the fallback
// subject while typing does not leave advanced mode, only the select does.
const advanced = ref(hasLiteral.value)
watch(hasLiteral, (has) => {
  if (has) advanced.value = true
})
const isAdvanced = computed(() => advancedSupported.value && advanced.value)

const modeItems = computed<SelectItem[]>(() => [
  ...getSelectItems('config.subject.look_up_value_in'),
  ...(advancedSupported.value
    ? [{ label: t('plugins.free-form.metering-and-billing.fields.subject_mode.advanced'), value: ADVANCED }]
    : []),
])

const selectedMode = computed(() => isAdvanced.value
  ? ADVANCED
  : formData.config?.subject?.look_up_value_in ?? '')

const modeHelp = computed(() => isAdvanced.value
  ? t('plugins.free-form.metering-and-billing.fields.subject_mode.help')
  : t('plugins.free-form.metering-and-billing.fields.look_up_value_in.help'))

// The `field` input only applies to a lookup by name (the old render rule)
const showSubjectField = computed(() => BY_LOOKUP_FIELD.includes(formData.config?.subject?.look_up_value_in ?? ''))

// An expression needs its fallback: the Gateway rejects `expressions.X` while `config.X` is unset
const fallbackMissing = computed(() => !hasLiteral.value && !!expression.hasExpression.value)

// The basic subject as it was before switching to advanced mode, for switching back
let basicSubject: SubjectConfig['subject'] | undefined

function handleModeChange(value: string | number | null) {
  if (value === ADVANCED) {
    enterAdvanced()
    return
  }
  if (isAdvanced.value) leaveAdvanced()
  setLookUp(typeof value === 'string' ? value : null)
}

function setLookUp(value: string | null) {
  const config = formData.config
  if (!config) return
  if (isPlainObject(config.subject)) {
    config.subject!.look_up_value_in = value
  } else {
    config.subject = { ...getDefault('config.subject'), look_up_value_in: value }
  }
}

// The Gateway still validates `config.subject` while the expression is on (a lookup by
// `header` needs its `field`), and its inputs are hidden here: a half-filled subject would
// fail the save with an error the user cannot see. So the basic subject goes back to its
// schema default meanwhile.
function enterAdvanced() {
  const config = formData.config
  if (!config) return
  basicSubject = cloneDeep(config.subject)
  config.subject = getDefault('config.subject')
  if (!hasLiteral.value) config.subject_advanced = DEFAULT_FALLBACK
  advanced.value = true
}

function leaveAdvanced() {
  const config = formData.config
  if (!config) return
  advanced.value = false
  config.subject_advanced = getEmptyValue()
  if (isPlainObject(formData.expressions)) {
    formData.expressions!.subject_advanced = getEmptyValue()
  }
  if (basicSubject !== undefined) {
    config.subject = basicSubject
    basicSubject = undefined
  }
}

function applyExample(text: string) {
  set(formData, ['expressions', 'subject_advanced'], text)
}

// Only a known version below the minimum warns: no data planes (or an unknown Gateway) is
// nothing to be incompatible with
const hasIncompatibleDataPlane = computed(() => {
  if (!formsConfig) return false
  const known = formsConfig.app === 'kongManager' ? !!formsConfig.gatewayInfo : !!formsConfig.dataPlaneVersions?.length
  return known && !allTargetsSupport(formsConfig, MIN_DP_VERSION)
})
</script>

<style lang="scss" scoped>
.ff-mb-subject {
  display: flex;
  flex-direction: row;
  flex-wrap: wrap;
  gap: var(--kui-space-60, $kui-space-60);

  > * {
    flex: 1 1 calc(50% - var(--kui-space-60, $kui-space-60));
    min-width: 0;
  }

  &-advanced {
    flex-direction: column;
    flex-wrap: nowrap;

    > * {
      flex: 0 0 auto;
    }
  }

  &-chip-row {
    align-items: center;
    display: flex;
    flex-wrap: wrap;
    gap: var(--kui-space-40, $kui-space-40);
  }

  &-chip-label {
    color: var(--kui-color-text, $kui-color-text);
    font-size: var(--kui-font-size-20, $kui-font-size-20);
    font-weight: var(--kui-font-weight-semibold, $kui-font-weight-semibold);
  }

  &-chip {
    background: var(--kui-color-background, $kui-color-background);
    border: var(--kui-border-width-10, $kui-border-width-10) solid var(--kui-color-border, $kui-color-border);
    border-radius: var(--kui-border-radius-20, $kui-border-radius-20);
    color: var(--kui-color-text, $kui-color-text);
    cursor: pointer;
    font-family: inherit;
    font-size: var(--kui-font-size-20, $kui-font-size-20);
    padding: var(--kui-space-20, $kui-space-20) var(--kui-space-40, $kui-space-40);

    &:hover {
      background: var(--kui-color-background-neutral-weakest, $kui-color-background-neutral-weakest);
    }
  }
}
</style>
