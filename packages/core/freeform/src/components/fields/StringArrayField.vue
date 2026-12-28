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
    :data-testid="`ff-tag-${field.path.value}`"
  >
    <!-- `useAttrs()` is not reactive, bind `$attrs` again to keep e.g. `error` reactive -->
    <EnhancedInput
      v-bind="{ ...fieldAttrs, ...$attrs }"
      class="ff-tag-field"
      :data-1p-ignore="is1pIgnore"
      :data-autofocus="autofocus ? 'true' : undefined"
      :data-testid="`ff-${field.path.value}`"
      :disabled="isDisabled"
      :error="!!$attrs.error || !!field.fieldErrors?.value.length"
      :model-value="rawInputValue ?? ''"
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
        v-if="$slots.tooltip || fieldAttrs.labelAttributes?.info || versionInfo"
        #label-tooltip
      >
        <slot name="tooltip">
          <FieldTooltip
            :info="fieldAttrs.labelAttributes?.info"
            :version-info="versionInfo"
          />
        </slot>
      </template>
    </EnhancedInput>

    <FieldErrors
      :errors="field.fieldErrors?.value"
      :path="field.path?.value"
    />
  </div>
</template>

<script setup lang="ts">
import FieldTooltip from './FieldTooltip.vue'
import FieldErrors from './FieldErrors.vue'
import { computed, ref, toRef, useAttrs, watch } from 'vue'
import type { LabelAttributes } from '@kong/kongponents'
import EnhancedInput from '../internal/EnhancedInput.vue'

import * as utils from '../../utils'
import { useField, useFieldAttrs } from '../../composables'
import type { SetFieldSchema } from '../../form-schema'
import type { BaseFieldProps, EmptyValue } from '../../types'

defineOptions({
  inheritAttrs: false,
})

const attrs = useAttrs()

// Vue doesn't support the built-in `InstanceType` utility type, so we have to
// work around it a bit.
// Other props are passed down to the `KInput` via attribute fallthrough.
interface StringFieldProps extends BaseFieldProps {
  labelAttributes?: LabelAttributes
  multiline?: boolean
}

const {
  autofocus,
  name,
  ...props
} = defineProps<StringFieldProps>()
const emit = defineEmits<{
  'update:modelValue': [value: string[] | EmptyValue]
}>()

defineSlots<{
  /** Replaces the field's label content. */
  label(props: { label: string }): any
  /** Replaces the info tooltip's default `fieldAttrs.labelAttributes.info` content. */
  tooltip?: () => any
}>()

const { value: fieldValue, hide, versionInfo, ...field } = useField<string[] | EmptyValue, SetFieldSchema>(toRef(() => name))
const fieldAttrs = useFieldAttrs(field.path!, () => ({ ...props, ...attrs }))
const noEmptyArray = computed(() => field.schema?.value?.len_min && field.schema.value.len_min > 0)

const isDisabled = computed(() => !!attrs.disabled || !!versionInfo?.value)

const rawInputValue = ref('')

function arrToStr(arr: string[]) {
  return arr.map(item => item.trim()).filter(Boolean).join(', ')
}

function strToArr(str: string) {
  return str.trim().split(',').map(item => item.trim()).filter(Boolean)
}

function handleUpdate(value: string) {
  rawInputValue.value = value
  const values = strToArr(value)
  const finalValue = (!values.length && noEmptyArray.value) ? field.emptyValue!.value : values
  fieldValue!.value = finalValue
  emit('update:modelValue', finalValue)
}
const is1pIgnore = computed(() => {
  if (attrs['data-1p-ignore'] !== undefined) return attrs['data-1p-ignore']
  return utils.getName(name) === 'name'
})

// sync fieldValue to rawInputValue ONLY when their formatted value are different.
watch(fieldValue!, newValue => {
  const nv = newValue ? arrToStr(newValue) : ''
  const ov = arrToStr(strToArr(rawInputValue.value))
  if (ov !== nv) {
    rawInputValue.value = nv
  }
}, { immediate: true })
</script>

<style lang="scss" scoped>
.ff-tag-field {
  :deep(.k-tooltip p) {
    margin: 0;
  }
}
</style>
