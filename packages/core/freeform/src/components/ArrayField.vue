<template>
  <!-- missing schema alert -->
  <KAlert
    v-if="field.error"
    appearance="danger"
    :message="field.error.message"
  />

  <div
    v-else
    v-show="!hide"
    ref="root"
    class="ff-array-field"
    :class="{
      [`ff-array-field-${realAppearance ?? 'default'}`]: true,
      'ff-array-field-sticky-tabs': stickyTabs,
    }"
    :data-appearance="realAppearance"
    :data-testid="`ff-array-${field.path.value}`"
  >
    <header
      v-if="showLabel || appearance === 'tabs'"
      class="ff-array-field-header"
      :data-testid="`ff-array-header-${field.path.value}`"
    >
      <KLabel
        v-if="showLabel"
        class="ff-array-field-label"
        v-bind="fieldAttrs"
        :data-testid="`ff-label-${field.path.value}`"
        :tooltip-attributes="fieldAttrs.labelAttributes.tooltipAttributes"
      >
        <slot
          :label="fieldAttrs.label"
          name="label"
        >
          {{ fieldAttrs.label }}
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
      <KButton
        v-if="appearance === 'tabs'"
        appearance="tertiary"
        :aria-label="realAddItemLabel"
        :data-testid="`ff-add-item-btn-${field.path.value}`"
        :disabled="isLocked"
        icon
        @click="addItem"
      >
        <AddIcon />
      </KButton>
    </header>

    <!-- Only this field's own errors: the fields inside show theirs -->
    <FieldErrors
      :errors="field.ownFieldErrors?.value"
      :path="field.path?.value"
    />

    <template v-if="realAppearance !== 'tabs'">
      <div
        class="ff-array-field-container"
        :data-testid="`ff-array-basic-container-${field.path.value}`"
      >
        <ListTag
          v-for="(item, index) of realItems"
          :key="getKey(item, index)"
          class="ff-array-field-item"
          :class="{ 'ff-array-field-item-card': realAppearance === 'card' }"
          :data-index="index"
          :data-testid="`ff-array-item-${field.path.value}.${index}`"
        >
          <div class="ff-array-field-item-content">
            <slot
              v-if="$slots.item"
              :autofocus="true"
              :field-name="String(index)"
              :index="index"
              name="item"
            />
            <StringArrayField
              v-else-if="subSchema.type === 'array' && subSchema.elements.type === 'string'"
              autofocus
              :help="t('tag_helper')"
              :name="String(index)"
            />
            <Field
              v-else
              autofocus
              :name="String(index)"
            />
          </div>
          <KTooltip
            class="ff-array-field-item-remove-tooltip"
            :text="t('actions.remove_entity', { entity: fieldName })"
          >
            <KButton
              appearance="tertiary"
              :aria-label="t('actions.remove_entity', { entity: fieldName })"
              class="ff-array-field-item-remove"
              :data-testid="`ff-array-remove-item-btn-${field.path.value}.${index}`"
              :disabled="isLocked"
              icon
              @click.stop="removeItem(index)"
            >
              <CloseIcon />
            </KButton>
          </KTooltip>
        </ListTag>
      </div>

      <KButton
        appearance="tertiary"
        :aria-label="realAddItemLabel"
        class="ff-array-field-add-item-btn"
        :data-testid="`ff-add-item-btn-${field.path.value}`"
        :disabled="isLocked"
        @click="addItem"
      >
        <AddIcon />
        {{ realAddItemLabel }}
      </KButton>
    </template>

    <KCard
      v-else-if="realItems.length"
      :data-testid="`ff-array-tab-container-${field.path.value}`"
    >
      <KTabs
        v-model="activeTab"
        :data-testid="`ff-array-tabs-${field.path.value}`"
        :tabs="tabs"
      >
        <template
          v-for="(item, index) of realItems"
          :key="getKey(item, index)"
          #[getKey(item,index)]
        >
          <div
            class="ff-array-field-item"
            :data-index="index"
            :data-testid="`ff-array-item-${field.path.value}.${index}`"
          >
            <slot
              v-if="$slots.item"
              :autofocus="true"
              :field-name="String(index)"
              :index="index"
              name="item"
            />
            <Field
              v-else
              autofocus
              :name="String(index)"
            />
          </div>
        </template>
        <template
          v-for="(item, index) of realItems"
          :key="getKey(item, index)"
          #[`${getKey(item,index)}-anchor`]
        >
          {{ getTabTitle(item, index) }}
          <KButton
            appearance="tertiary"
            :aria-label="t('actions.remove_entity', { entity: fieldName })"
            class="ff-array-field-item-remove"
            :data-testid="`ff-array-remove-item-btn-${field.path.value}.${index}`"
            :disabled="isLocked"
            icon
            @click.stop="removeItem(index)"
          >
            <TrashIcon />
          </KButton>
        </template>
      </KTabs>
    </KCard>
  </div>
</template>

<script setup lang="ts" generic="T">
import FieldErrors from './FieldErrors.vue'
import { useTemplateRef, nextTick, computed, ref, toValue, toRef, useAttrs, watch } from 'vue'
import { AddIcon, TrashIcon, CloseIcon } from '@kong/icons'
import { KCard, type LabelAttributes } from '@kong/kongponents'
import { replaceByDictionaryInFieldName, useField, useFieldAttrs, useFormShared, useItemKeys } from '../composables'
import useI18n from '../composables/useI18n.ts'
import * as utils from '../utils'
import { FOCUSABLE_SELECTOR } from '../constants'
import Field from './Field.vue'
import type { ArrayLikeFieldSchema } from '../form-schema'
import StringArrayField from './StringArrayField.vue'
import type { BaseFieldProps, EmptyValue } from '../types'

const props = defineProps<{
  name: string
  items?: T[] | null
  label?: string
  labelAttributes?: LabelAttributes
  itemLabel?: string | ((item: T, index: number) => string)
  /**
   * Overrides the "Add {field name}" text (and aria-label) of the add-item button.
   */
  addItemLabel?: string
  appearance?: 'default' | 'card' | 'tabs'
  stickyTabs?: boolean | string | number
  hideLabel?: boolean
} & BaseFieldProps>()

const emit = defineEmits<{
  add: []
  remove: [index: number]
}>()

defineSlots<{
  item(props: {
    autofocus?: boolean
    index: number
    /** for named slot, the field name use `fieldName` instead */
    fieldName: string
  }): any
  label(props: { label: string }): any
  tooltip(): any
}>()

const { i18n: { t } } = useI18n()
const { getDefault, getSchema, onArrayItemRemoved } = useFormShared()
const { value: fieldValue, hide, versionInfo, ...field } = useField<T[] | EmptyValue>(toRef(props, 'name'))
const fieldAttrs = useFieldAttrs(field.path!, toRef({ ...props, ...useAttrs() }))

const showLabel = computed(() => !!fieldAttrs.value.label && !props.hideLabel)

const isLocked = computed(() => !!versionInfo?.value)
const subSchema = computed(() => {
  if (!field.path) throw new Error('Field path is required for sub-schema retrieval')
  const schema = getSchema<ArrayLikeFieldSchema>(field.path.value)
  if (!schema) throw new Error(`Schema not found for path: ${field.path.value}`)
  return schema.elements
})

const fieldName = computed(() => {
  if (!field.path) return ''
  const name = utils.getName(field.path.value)
  return replaceByDictionaryInFieldName(name)
})

const realAddItemLabel = computed(() =>
  props.addItemLabel ?? t('actions.add_entity', { entity: fieldName.value }))

const realItems = computed(() => props.items ?? toValue(fieldValue) ?? [])

const { getKey } = useItemKeys('ff-array-field', realItems)

const realAppearance = computed(() => {
  if (props.appearance) {
    return props.appearance
  }

  if (subSchema.value.type === 'record' || subSchema.value.type === 'map') {
    return 'card'
  }

  return 'default'
})

const ListTag = computed(() => {
  return realAppearance.value === 'card' ? KCard : 'div'
})

function getTabTitle(item: T, index: number) {
  return typeof props.itemLabel === 'function'
    ? props.itemLabel(item, index)
    : props.itemLabel || fieldAttrs.value.label || `Item #${index}`
}

const tabs = computed(() => realItems.value.map((item, index) => {
  const hash = `#${getKey(item, index)}`

  return {
    hash,
    title: '',
  }
}))
const activeTab = ref<string>(tabs.value[0]?.hash)

// Switches to the tab of the item a reveal is heading for
watch(() => field.revealTarget?.value, (target) => {
  if (!target || realAppearance.value !== 'tabs') return
  const index = Number(utils.toArray(target.slice(field.path!.value.length))[0])
  const tab = tabs.value[index]
  if (tab) {
    activeTab.value = tab.hash
  }
}, { immediate: true })

const addItem = async () => {

  const defaultItemValue = getDefault(utils.resolve(field.path!.value, utils.arraySymbol))

  if (!Array.isArray(fieldValue!.value)) {
    fieldValue!.value = []
  }

  fieldValue!.value.push(defaultItemValue)
  emit('add')

  if (props.appearance === 'tabs') {
    await nextTick()
    activeTab.value = tabs.value[tabs.value.length - 1]?.hash
  }

  await nextTick()
  focus(realItems.value.length + 1)
}

const removeItem = async (index: number) => {
  if (Array.isArray(fieldValue!.value)) {
    onArrayItemRemoved(field.path!.value, index)
    fieldValue!.value.splice(index, 1)

    // Required arrays stay `[]` (already spliced above); only relax to the
    // configured empty value when the field is optional.
    if (fieldValue!.value.length === 0 && !fieldAttrs.value.required) {
      fieldValue!.value = field.emptyValue!.value
    }
  }
  emit('remove', index)

  if (props.appearance === 'tabs') {
    activeTab.value = tabs.value[Math.max(0, index - 1)]?.hash
  }
}

const root = useTemplateRef('root')

function focus(index: number) {
  if (!root.value) {
    return
  }

  const i = Math.max(0, Math.min(index, realItems.value.length - 1))
  const itemRoot = root.value.querySelector<HTMLElement>(`[data-index="${i}"]`)
  if (!itemRoot) {
    return
  }

  const focusTarget = findFocusTarget(itemRoot)

  focusTarget?.focus()
}

function findFocusTarget(itemRoot: HTMLElement): HTMLElement | null {
  const autofocusTarget = itemRoot.querySelector<HTMLElement>('[data-autofocus="true"]')
  if (!autofocusTarget) {
    return itemRoot.querySelector<HTMLElement>(FOCUSABLE_SELECTOR)
  }

  // Custom slot content may mark either the focusable control itself or a wrapper around it.
  if (autofocusTarget.matches(FOCUSABLE_SELECTOR)) {
    return autofocusTarget
  }

  return autofocusTarget.querySelector<HTMLElement>(FOCUSABLE_SELECTOR)
}

const stickyTop = computed(() => {
  const { appearance, stickyTabs } = props
  if (appearance !== 'tabs' || stickyTabs == null || stickyTabs === false) {
    return null
  }

  return typeof stickyTabs === 'number'
    ? `${props.stickyTabs}px`
    : typeof stickyTabs === 'string'
      ? stickyTabs
      : '0'
})
</script>

<style lang="scss" scoped>
.ff-array-field {
  display: flex;
  flex-direction: column;
  gap: var(--kui-space-40, $kui-space-40);

  // .k-label is required to override styles correctly in KM
  &-label.k-label {
    margin-bottom: 0;
    margin-top: 0;
  }

  &-header {
    align-items: center;
    display: flex;
    gap: var(--kui-space-40, $kui-space-40);
    height: 32px;
  }

  &-container {
    display: flex;
    flex-direction: column;
    gap: var(--kui-space-60, $kui-space-60);
  }

  &-item {
    display: flex;
    padding: var(--kui-space-50, $kui-space-50) var(--kui-space-60, $kui-space-60);

    &-content {
      display: flex;
      flex-direction: column;
      flex-grow: 1;
      gap: var(--kui-space-60, $kui-space-60);
    }
  }

  &-default > &-container > &-item {
    align-items: flex-start;
    flex-direction: row;
    gap: var(--kui-space-40, $kui-space-40);
    padding: 0;
  }

  &-item-remove {
    margin-top: var(--kui-space-20, $kui-space-20);
  }

  &-card > &-container > &-item :deep(.card-content) {
    align-items: center;
    flex-direction: row;
    gap: var(--kui-space-40, $kui-space-40);

    // Align delete button to top when using TagField
    &:has(.ff-tag-field) {
      align-items: flex-start;
    }
  }

  &-tabs &-item {
    flex-direction: column;
    gap: var(--kui-space-80, $kui-space-80);
  }

  &-sticky-tabs {
    :deep(.k-tabs > ul) {
      background-color: var(--kui-color-background, $kui-color-background);
      position: sticky;
      top: v-bind('stickyTop');
      z-index: 10;
    }

    :deep(.k-tabs .tab-link:has(.k-button:hover):hover) {
      background-color: transparent;
    }
  }

  :deep(.k-tooltip p) {
    margin: 0;
  }

  // Separate the description from a preceding version-compatibility note with a
  // blank line — only when both are present (the description is otherwise the sole line).
  :deep(.k-tooltip .ff-version-compatibility-note + .ff-label-tooltip-info) {
    margin-top: var(--kui-space-40, $kui-space-40);
  }

  &-add-item-btn {
    align-self: flex-start;
  }

  &-item-card {
    padding: var(--kui-space-70, $kui-space-70);

    .ff-array-field-item-remove-tooltip {
      align-self: flex-start;
    }
  }
}
</style>
