<template>
  <!-- missing schema alert -->
  <KAlert
    v-if="field.error"
    appearance="danger"
    :message="field.error.message"
  />

  <EnhancedInput
    v-else
    v-show="!hide"
    v-bind="fieldAttrs"
    class="ff-foreign-field"
    :data-1p-ignore="is1pIgnore"
    :data-autofocus="autofocus ? 'true' : undefined"
    :data-testid="`ff-${field.path.value}`"
    :disabled="isDisabled"
    :error="error || !!field.fieldErrors?.value.length"
    :error-message="errorMessage || field.fieldErrorMessage?.value"
    :help="help"
    :model-value="rawInputValue"
    :placeholder="placeholder"
    @update:model-value="handleUpdate"
  >
    <template
      v-if="$slots.label"
      #label
    >
      <slot
        :label="fieldAttrs.label"
        name="label"
      />
    </template>
    <template
      v-if="fieldAttrs.labelAttributes?.info || versionInfo"
      #label-tooltip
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
  </EnhancedInput>
</template>

<script setup lang="ts">
import { computed, ref, toRef, useAttrs, watch } from 'vue'
import type { InputProps, LabelAttributes } from '@kong/kongponents'
import useI18n from '../composables/useI18n.ts'
import EnhancedInput from './EnhancedInput.vue'

import { getName } from '../utils'
import { useField, useFieldAttrs } from '../composables'
import type { ForeignFieldSchema } from '../form-schema'
import type { BaseFieldProps, EmptyValue } from '../types'

defineOptions({
  inheritAttrs: false,
})

const attrs = useAttrs()
const { i18n: { t } } = useI18n()

type ForeignFieldValue = { id: string } | EmptyValue

interface ForeignFieldProps extends InputProps, BaseFieldProps {
  /**
   * Disables the input. Declared here because `InputProps` has no `disabled`,
   * so reading it off `props` would always be `undefined`.
   */
  disabled?: boolean
  labelAttributes?: LabelAttributes
  type?: string
}

const {
  autofocus,
  name,
  ...props
} = defineProps<ForeignFieldProps>()
const emit = defineEmits<{
  'update:modelValue': [value: ForeignFieldValue]
}>()

defineSlots<{
  /** Replaces the field's label content. */
  label(props: { label: string }): any
  /** Replaces the info tooltip's default `fieldAttrs.labelAttributes.info` content. */
  tooltip?: () => any
}>()

const { value: fieldValue, hide, versionInfo, ...field } = useField<ForeignFieldValue, ForeignFieldSchema>(toRef(() => name))

const fieldAttrs = useFieldAttrs(field.path, toRef({ ...props, ...attrs }))

const isDisabled = computed(() => !!props.disabled || !!versionInfo?.value)
const initialValue = fieldValue?.value ? fieldValue.value.id : null
const placeholder = computed(() => {
  if (fieldAttrs.value.placeholder) {
    return fieldAttrs.value.placeholder
  }
  return t('foreign_placeholder', { entity: field.schema?.value?.reference ?? 'entity' })
})

const rawInputValue = ref(initialValue ?? '')

function handleUpdate(value: string) {
  const trimmed = value.trim()
  if (initialValue !== undefined && trimmed === '' && trimmed !== initialValue) {
    fieldValue!.value = field.emptyValue!.value
    emit('update:modelValue', field.emptyValue!.value)
  } else {
    fieldValue!.value = { id: trimmed }
    emit('update:modelValue', fieldValue!.value)
  }
}

// Follow the form data (e.g. `setValue()` or a data reload), but keep what the user
// typed while it already trims to the current id.
watch(() => fieldValue?.value, (newValue) => {
  const id = newValue?.id ?? ''
  if (rawInputValue.value.trim() !== id) {
    rawInputValue.value = id
  }
})

const is1pIgnore = computed(() => {
  if (attrs['data-1p-ignore'] !== undefined) return attrs['data-1p-ignore']
  return getName(name) === 'name'
})
</script>

<style lang="scss" scoped>
.ff-foreign-field {
  :deep(.k-tooltip p) {
    margin: 0;
  }

  // Separate the description from a preceding version-compatibility note with a
  // blank line — only when both are present (the description is otherwise the sole line).
  :deep(.k-tooltip .ff-version-compatibility-note + .ff-label-tooltip-info) {
    margin-top: var(--kui-space-40, $kui-space-40);
  }
}
</style>
