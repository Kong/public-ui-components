<template>
  <component :is="$slots[FIELD_RENDERERS]" />

  <!-- missing schema alert -->
  <KAlert
    v-if="field.error"
    appearance="danger"
    :message="field.error.message"
  />

  <!-- only render children, no header -->
  <div
    v-else-if="asChild"
    v-show="!hide"
    class="ff-object-field ff-object-field-as-child-wrapper"
    v-bind="$attrs"
    :data-testid="`ff-object-${field.path.value}`"
  >
    <!--
      Only this field's own errors, outside the container of the children: a form may lay
      the children out (e.g. side by side), and the errors are not one of them
    -->
    <FieldErrors
      :errors="field.ownFieldErrors?.value"
      :path="field.path?.value"
    />
    <div class="ff-object-field-as-child">
      <slot>
        <EntityChecksAlert
          :entity-checks="field.schema.value?.entity_checks"
          :path="field.path.value"
          :visible-fields="visibleFieldNames"
        />
        <Field
          v-for="cfield in childFields"
          :key="Object.keys(cfield)[0]"
          :name="Object.keys(cfield)[0]"
        />
      </slot>
    </div>
  </div>

  <!-- render children with wrapper -->
  <div
    v-else
    v-show="!hide"
    class="ff-object-field"
    :class="{
      'ff-object-field-collapsed': !effectiveExpanded,
      'ff-object-field-in-map': isChildOfMap,
    }"
    :data-testid="`ff-object-${field.path.value}`"
    v-bind="$attrs"
  >
    <header
      class="ff-object-field-header"
      :data-testid="`ff-object-header-${field.path.value}`"
    >
      <div class="ff-object-field-header-toggle">
        <!-- Collapse toggle -->
        <button
          :aria-controls="contentId"
          :aria-expanded="effectiveExpanded"
          :aria-label="headerLabel"
          class="ff-object-field-toggle-btn"
          :data-testid="`ff-object-toggle-btn-${field.path.value}`"
          :disabled="!canToggle"
          :style="{ visibility: realAdded ? undefined : 'hidden' }"
          type="button"
          @click.prevent.stop="toggleDisplay"
        >
          <ChevronRightIcon
            class="ff-object-field-toggle-btn-trigger-icon"
            :class="{ 'collapse-expanded': effectiveExpanded }"
            :data-testid="`ff-object-toggle-trigger-icon-${field.path.value}`"
            decorative
            :size="`var(--kui-icon-size-30, ${KUI_ICON_SIZE_30})`"
          />
        </button>

        <KLabel
          class="ff-object-field-label"
          :class="{ 'ff-object-field-label-clickable': canToggle }"
          :data-testid="`ff-label-${field.path.value}`"
          v-bind="{
            ...fieldAttrs,
            required: false,
          }"
          :tooltip-attributes="fieldAttrs.labelAttributes.tooltipAttributes"
          @click.prevent.stop="canToggle && toggleDisplay()"
        >
          <slot
            :label="headerLabel"
            name="label"
          >
            {{ headerLabel }}
          </slot>
          <template
            v-if="fieldAttrs.labelAttributes?.info || versionInfo"
            #tooltip
          >
            <slot name="tooltip">
              <p
                v-if="versionInfo"
                class="ff-version-compatibility-note"
              >
                {{ versionInfo.tooltip }}
              </p>
              <!-- eslint-disable-next-line vue/no-v-html, vue/max-attributes-per-line -->
              <div v-if="fieldAttrs.labelAttributes?.info" class="ff-label-tooltip-info" v-html="fieldAttrs.labelAttributes.info" />
            </slot>
          </template>
        </KLabel>
      </div>

      <!-- Switch button -->
      <KInputSwitch
        v-if="!fieldAttrs.required"
        :data-testid="`ff-object-switch-${field.path.value}`"
        :disabled="isLocked"
        :disabled-tooltip-text="versionInfo?.tooltip"
        :model-value="added as boolean"
        @update:model-value="(value: boolean) => { added = value; handleToggleSwitch(value) }"
      />
    </header>

    <!-- Only this field's own errors: the fields inside show theirs -->
    <FieldErrors
      :errors="field.ownFieldErrors?.value"
      :path="field.path?.value"
    />

    <SlideTransition>
      <div
        v-if="effectiveExpanded"
        class="ff-object-field-content"
        :data-testid="`ff-object-content-${field.path.value}`"
      >
        <slot>
          <EntityChecksAlert
            :entity-checks="field.schema.value?.entity_checks"
            :path="field.path.value"
            :visible-fields="visibleFieldNames"
          />
          <Field
            v-for="cfield in childFields"
            :key="Object.keys(cfield)[0]"
            :name="Object.keys(cfield)[0]"
          />
        </slot>
      </div>
    </SlideTransition>

    <div
      v-if="effectiveExpanded"
      class="indent-guide"
    />
  </div>
</template>

<script setup lang="ts">
import FieldErrors from './FieldErrors.vue'
import { KLabel, type LabelAttributes } from '@kong/kongponents'
import { ChevronRightIcon } from '@kong/icons'
import { KUI_ICON_SIZE_30 } from '@kong/design-tokens'
import { computed, onBeforeMount, toRef, useId, watch } from 'vue'
import SlideTransition from '../SlideTransition.vue'
import { useField, useFieldAttrs, useFormShared, FIELD_RENDERERS } from '../../composables'
import Field from './Field.vue'
import EntityChecksAlert from '../EntityChecksAlert.vue'
import useI18n from '../../composables/useI18n.ts'
import { sortFieldsByBundles, sortFieldsByFieldNames } from '../../utils'

import type { RecordFieldSchema } from '../../form-schema'
import type { RenderRules, ResetLabelPathRule } from '../../types'

const contentId = useId()
const { i18n } = useI18n()

defineOptions({
  inheritAttrs: false,
})

const {
  defaultAdded = true, collapsible = true, omit,
  required = undefined, asChild: defaultAsChild = undefined, resetLabelPath = 'reset',
  fieldsOrder,
  ...props
} = defineProps<{
  name: string
  label?: string
  labelAttributes?: LabelAttributes
  required?: boolean
  defaultAdded?: boolean
  collapsible?: boolean
  appearance?: 'card' | 'default'
  omit?: string[]
  asChild?: boolean
  resetLabelPath?: ResetLabelPathRule
  fieldsOrder?: string[]
  renderRules?: RenderRules
}>()

const { value: fieldValue, hide, versionInfo, ...field } = useField(toRef(props, 'name'), { exclude: () => omit })
const {
  getSchema,
  getDefault,
  useCurrentRenderRules,
} = useFormShared()

const currentRenderRules = useCurrentRenderRules({
  fieldPath: field.path!,
  rules: toRef(props, 'renderRules'),
  omittedFields: toRef(() => omit),
})

defineSlots<{
  default(): any
  label(props: { label: string }): any
  tooltip(): any
}>()

const added = defineModel<boolean>('added')

const expanded = defineModel<boolean>('expanded')

const isLocked = computed(() => !!versionInfo?.value)

// Rendering-only override — a locked object stays visually collapsed without
// mutating `expanded` itself, so the real state comes back once unlocked
// (e.g. the host raises `minRuntimeVersion`).
const effectiveExpanded = computed(() => !isLocked.value && !!expanded.value)

// Determines if the current field is a child element of an array field
const isChildOfArray = computed(() => {
  if (field.ancestors?.value) {
    const parent = field.ancestors.value.parent
    if (parent?.path) {
      return getSchema(parent.path)?.type === 'array'
    }
  }
  return false
})

const isChildOfMap = computed(() => {
  if (field.ancestors?.value) {
    const parent = field.ancestors.value.parent
    if (parent?.path) {
      return getSchema(parent.path)?.type === 'map'
    }
  }
  return false
})

const fieldAttrs = useFieldAttrs(field.path!, () => ({ required, ...props, resetLabelPath }))

// The key input names a map entry, so the record value of an entry gets a generic label
const headerLabel = computed(() => isChildOfMap.value ? i18n.t('map_value_label') : fieldAttrs.value.label)
const realAdded = computed(() => !fieldAttrs.value.required ? added.value ?? defaultAdded : true)
const canToggle = computed(() => realAdded.value && !isLocked.value)

const asChild = computed(() => {
  if (defaultAsChild !== undefined) return defaultAsChild
  return isChildOfArray.value
})

const childFields = computed(() => {
  let fields = (field.schema!.value as RecordFieldSchema).fields

  if (omit) {
    fields = fields.filter(f => !omit.includes(Object.keys(f)[0]))
  }

  if (fieldsOrder) {
    return sortFieldsByFieldNames(fields, fieldsOrder)
  }

  if (currentRenderRules.value?.bundles) {
    fields = sortFieldsByBundles([...fields], currentRenderRules.value.bundles)
  }

  return fields
})

const visibleFieldNames = computed(() => childFields.value.map(f => Object.keys(f)[0]))

function toggleDisplay() {
  expanded.value = !expanded.value
}

// Takes the new value explicitly: when the parent binds `v-model:added`,
// `added.value` still holds the previous value until the parent re-renders.
function handleToggleSwitch(value: boolean) {
  if (value) {
    fieldValue!.value = getDefault(field.path!.value)
  } else {
    fieldValue!.value = field.emptyValue!.value
  }
}

watch(realAdded, (value) => {
  if (!collapsible) {
    return
  }
  expanded.value = value
})

/**
 * Expands for a reveal of a field inside this record. Only view state may
 * change: a record that is switched off is not switched on (that would write
 * data), so the reveal stops at it.
 */
function expandForReveal(target: string | null | undefined) {
  if (!target || target === field.path!.value || !realAdded.value || isLocked.value) {
    return
  }
  expanded.value = true
}

watch(() => field.revealTarget?.value, expandForReveal)

onBeforeMount(() => {
  if (field.error || !fieldValue) return
  const hasValue = fieldValue.value != null

  added.value = hasValue

  // If required or has value, expand by default
  if (fieldAttrs.value.required || hasValue) {
    expanded.value = true
  }

  // Mounted while a reveal is in progress, e.g. as a child of a record that
  // just expanded for it. Runs after `added` is known.
  expandForReveal(field.revealTarget?.value)
})
</script>

<style lang="scss" scoped>
$indent-guide-width: 6px;
$indent-guide-left-offset: -10px;
$indent-guide-top-offset: 20px;

.ff-object-field {
  position: relative;

  .indent-guide {
    bottom: 0;
    left: $indent-guide-left-offset;
    position: absolute;
    top: $indent-guide-top-offset;
    transform: translateX(-50%);
    width: $indent-guide-width;

    &::before {
      border-left: 1px solid var(--kui-color-border-neutral-weaker, $kui-color-border-neutral-weaker);
      bottom: 0;
      content: '';
      left: 50%;
      position: absolute;
      top: 0;
      transform: translateX(-50%);
      width: 0;
    }

    &:hover::before {
      border-left-color: var(--kui-color-border-neutral-weak, $kui-color-border-neutral-weak);
    }
  }

  // The toggle and the indent guide sit in the space-70 left of the field. A map entry is a
  // KCard, and some themes give it less left padding than that (mono-lime: 0 + 8px body
  // padding): move the field right by the missing part only
  &-in-map {
    --kong-ui-ff-map-entry-padding-left: calc(var(--kui-card-padding, var(--kui-space-70, #{$kui-space-70})) + var(--kui-card-body-padding, var(--kui-space-0, #{$kui-space-0})));

    margin-left: max(0px, calc(var(--kui-space-70, $kui-space-70) - var(--kong-ui-ff-map-entry-padding-left)));
  }

  &-as-child-wrapper,
  &-as-child {
    display: flex;
    flex-direction: column;
    gap: var(--kui-space-80, $kui-space-80);
  }

  // .k-label is required to override styles correctly in KM
  &-label.k-label {
    margin-bottom: 0;
    margin-top: 0;
  }

  &-header {
    display: flex;
    flex-direction: column;
    gap: var(--kui-space-40, $kui-space-40);

    &-toggle {
      align-items: center;
      display: flex;
    }

    .k-label.ff-object-field-label-clickable {
      cursor: pointer;
    }
  }

  &-actions {
    align-items: center;
    display: flex;
    gap: var(--kui-space-20, $kui-space-20);
  }

  &-button-expand,
  &-button-collapse {
    .ff-object-field-button-icon {
      transition: transform var(--kui-animation-duration-20, $kui-animation-duration-20) ease-in-out;
    }
  }

  &-button-expand {
    .ff-object-field-button-icon {
      transform: rotate(-90deg);
    }
  }

  &-content {
    display: flex;
    flex-direction: column;
    gap: var(--kui-space-80, $kui-space-80);
    margin-top: var(--kui-space-20, $kui-space-20);
    padding: var(--kui-space-60, $kui-space-60) 0 var(--kui-space-20, $kui-space-20) var(--kui-space-70, $kui-space-70);
  }

  :deep(.k-tooltip p) {
    margin: 0;
  }

  // Separate the description from a preceding version-compatibility note with a
  // blank line — only when both are present (the description is otherwise the sole line).
  :deep(.k-tooltip .ff-version-compatibility-note + .ff-label-tooltip-info) {
    margin-top: var(--kui-space-40, $kui-space-40);
  }

  &-toggle-btn {
    align-items: center;
    background-color: var(--kui-color-background-transparent, $kui-color-background-transparent);
    border: none;
    border-radius: var(--kui-border-radius-20, $kui-border-radius-20);
    color: var(--kui-color-text-neutral-weak, $kui-color-text-neutral-weak);
    cursor: pointer;
    display: flex;
    font-size: var(--kui-font-size-30, $kui-font-size-30);
    font-weight: var(--kui-font-weight-semibold, $kui-font-weight-semibold);
    gap: var(--kui-space-20, $kui-space-20);
    line-height: var(--kui-line-height-30, $kui-line-height-30);
    margin-left: calc(-1 * var(--kui-space-70, $kui-space-70));
    outline: none;
    padding: var(--kui-space-10, $kui-space-10);

    &:hover:not(:focus, :active, :disabled) {
      color: var(--kui-color-text-neutral, $kui-color-text-neutral);
    }

    &:focus-visible {
      box-shadow: var(--kui-shadow-focus, $kui-shadow-focus);
    }

    &-trigger-icon {
      transition: transform var(--kui-animation-duration-20, $kui-animation-duration-20) ease-in-out;

      &.collapse-expanded {
        transform: rotate(90deg);
      }
    }

    &:disabled {
      color: var(--kui-color-text-neutral-weak, $kui-color-text-neutral-weak);
      cursor: not-allowed;
    }

    label {
      cursor: unset;
    }
  }

  &-add-btn {
    margin-left: var(--kui-space-20, $kui-space-20);
  }
}
</style>
