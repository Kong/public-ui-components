<template>
  <!--
    `available` again, though `Field.vue` already tested it to dispatch to
    `ExpressionField`: this component is also placed directly by a plugin that
    lays its value input out itself (rate-limiting-advanced's limit rows), where
    nothing has checked. It is what turns the editor off there when the feature
    gate shadows `expressible`, and it keeps a direct caller from binding an
    editor to a twin path the schema never declared — which would put an
    `expressions` entry in the payload for a field that has none.
  -->
  <div
    v-if="expression.available.value"
    v-show="!expression.hide.value"
    class="ff-expression-editor"
    :data-expression-for="expression.expressionPath.value"
    :data-testid="`ff-expression-${path}`"
  >
    <!--
      A twin-side lock leaves no trace on the source field's own tooltip, and
      the version note lives in the expanded editor a locked trigger can never
      reach — without this wrapper the disabled trigger explains nothing.
    -->
    <component
      :is="isLocked ? KTooltip : 'div'"
      v-if="!expanded"
      max-width="300"
      :text="versionInfo?.tooltip"
    >
      <KButton
        appearance="tertiary"
        class="ff-expression-editor-add"
        :data-testid="`ff-expression-add-${path}`"
        :disabled="isLocked"
        @click="expanded = true"
      >
        <AddIcon />
        {{ i18n.t('expression.add') }}
      </KButton>
    </component>
    <div
      v-else
      class="ff-expression-editor-expanded"
    >
      <component
        :is="inputRenderer ?? StringField"
        class="ff-expression-editor-input"
        :disabled="isLocked"
        :label="i18n.t('expression.label')"
        :label-attributes="labelAttributes"
        multiline
        :name="expressionName"
        :placeholder="placeholder ?? ''"
        :rows="3"
        @update:model-value="rewriteThroughComposable"
      >
        <template #tooltip>
          <!-- Replaces the field's own fallback (which reads the twin schema alone):
               the pair locks as one, source first, so the note must come from the
               combined lock. The info tooltip stays regardless. -->
          <p
            v-if="versionInfo"
            class="ff-version-compatibility-note"
          >
            {{ versionInfo.tooltip }}
          </p>
          <!-- eslint-disable-next-line vue/no-v-html, vue/max-attributes-per-line -->
          <div class="ff-label-tooltip-info" v-html="labelAttributes.info" />
        </template>
        <template #help>
          <slot name="help">
            <i18nT keypath="expression.help.text">
              <template #type>
                {{ i18n.t(returnsKey) }}
              </template>
              <template #link>
                <KExternalLink
                  hide-icon
                  :href="externalLinks.condition"
                >
                  {{ i18n.t('expression.help.learn') }}
                </KExternalLink>
              </template>
            </i18nT>
          </slot>
        </template>
      </component>

      <KButton
        appearance="tertiary"
        :aria-label="i18n.t('expression.remove')"
        class="ff-expression-editor-remove"
        :data-testid="`ff-expression-remove-${path}`"
        :disabled="isLocked"
        icon
        @click="remove"
      >
        <CloseIcon />
      </KButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, isRef, ref, toRef, watch } from 'vue'
import { AddIcon, CloseIcon } from '@kong/icons'
import { KButton, KExternalLink, KTooltip } from '@kong/kongponents'
import useI18n from '../../composables/useI18n.ts'
import StringField from './StringField.vue'
import externalLinks from '../../external-links'
import * as utils from '../../utils'
import { generalizePath, useExpressionField, useFieldPath, useFormShared } from '../../composables'

import type { EmptyValue, SharedExpressionEditorFieldProps } from '../../types'

defineOptions({ name: 'ExpressionEditor' })

const { name, placeholder } = defineProps<{
  /**
   * Path of the **source** field this expression can override, not the path of
   * the expression itself — the twin path is derived from it. Accepts the same
   * absolute or parent-relative form as any other field component's `name`.
   *
   * Renders nothing when that field has no twin in the schema.
   */
  name: string
} & SharedExpressionEditorFieldProps>()

defineSlots<{
  /** Replaces the default help text under the textarea. */
  help?: () => any
}>()

const { i18n, i18nT } = useI18n()

const path = useFieldPath(toRef(() => name))
const expression = useExpressionField(path)

const expressionName = computed(() => utils.resolveRoot(expression.expressionPath.value!))
const { fieldRendererRegistry, getSchema, getSchemaMap } = useFormShared()

/**
 * A host replaces the expanded input by registering a component with
 * `FieldRenderer`. Slot renderers are skipped: a slot cannot receive the
 * tooltip and help slots below, so the input would lose them.
 */
const inputRenderer = computed(() => {
  const twinPath = expression.expressionPath.value
  if (!twinPath) return undefined
  const genericPath = generalizePath(twinPath, getSchemaMap())
  for (const [match, renderer] of fieldRendererRegistry) {
    if (isRef(renderer) && match({ path: twinPath, genericPath, schema: getSchema(twinPath)! })) return renderer.value
  }
  return undefined
})

/**
 * Version lock for the value/expression pair, resolved by `useExpressionField`
 * from the source field first, the twin second — the runtime cannot support the
 * expression where it cannot support the field. Locks the trigger, textarea and
 * remove button; the saved expression itself stays in the payload untouched,
 * the same read-only contract as every other version-locked field.
 */
const versionInfo = expression.versionInfo
const isLocked = computed(() => !!versionInfo.value)

/**
 * The expression is collapsed behind a trigger while it has no value, so a
 * field that only ever uses its plain value stays a single input. Seeded from
 * the model rather than kept in sync with it: once expanded the editor stays
 * open while the user clears and retypes, and only `remove` collapses it.
 */
const expanded = ref(expression.hasExpression.value)
watch(expression.hasExpression, (hasExpression) => {
  if (hasExpression) expanded.value = true
})

const RETURNS_KEYS = {
  string: 'expression.returns.string',
  number: 'expression.returns.number',
  integer: 'expression.returns.integer',
  boolean: 'expression.returns.boolean',
} as const

const returnsKey = computed(() => {
  const type = expression.kongType.value
  // Guards against an `expressible_kong_type` the Gateway adds later that has no
  // phrasing here yet — better a vague sentence than a raw i18n key on screen.
  return type && type in RETURNS_KEYS
    ? RETURNS_KEYS[type as keyof typeof RETURNS_KEYS]
    : 'expression.returns.unknown'
})

const labelAttributes = computed(() => ({
  info: i18n.t('expression.info'),
  tooltipAttributes: { maxWidth: '300px', placement: 'top' as const },
  'data-testid': `ff-expression-label-${path.value}`,
}))

/**
 * `StringField`/`CelField` bind the twin path themselves, so their writes bypass this
 * composable: typing into an untouched slot of a twin array would leave holes
 * in front of it, and emptying the input would write the form's null sentinel —
 * neither of which the Gateway accepts. Re-writing the same value through the
 * composable repairs the array around it. A no-op for a scalar twin.
 */
function rewriteThroughComposable(written: string | EmptyValue) {
  expression.value.value = written
}

function remove() {
  expression.clear()
  expanded.value = false
}
</script>

<style lang="scss" scoped>
// Spacing-neutral on purpose: whoever composes the editor owns the gap between
// it and the input it belongs to (`ExpressionField` for an auto-rendered field,
// the plugin's own form otherwise). A margin here would add to theirs.
.ff-expression-editor {
  .ff-expression-editor-add {
    // The trigger reads as part of the field above it, not as a button block.
    padding-left: 0;
    padding-right: 0;
  }

  .ff-expression-editor-expanded {
    // The rule nests the editor under the field it overrides. Only the editor
    // carries it — a rule beside the bare trigger reads as a stray dash.
    border-left: var(--kui-border-width-10, $kui-border-width-10) solid var(--kui-color-border, $kui-color-border);
    display: flex;
    flex-direction: row;
    gap: var(--kui-space-40, $kui-space-40);
    padding-left: var(--kui-space-50, $kui-space-50);
  }

  .ff-expression-editor-input {
    flex-grow: 1;
    // The textarea sits in a flex row with the remove button; without this it
    // refuses to shrink below its intrinsic width on narrow containers.
    min-width: 0;
  }

  .ff-expression-editor-remove {
    // Aligns with the textarea rather than its label.
    align-self: center;
    flex-shrink: 0;
  }
}
</style>
