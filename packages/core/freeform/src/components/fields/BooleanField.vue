<template>
  <!-- missing schema alert -->
  <KAlert
    v-if="field.error"
    appearance="danger"
    :message="field.error.message"
  />

  <KCheckbox
    v-else
    v-show="!hide"
    v-bind="{ ...fieldAttrs, ...$attrs }"
    class="ff-boolean-field"
    :data-autofocus="autofocus ? 'true' : undefined"
    :data-testid="`ff-${field.path.value}`"
    :disabled="isDisabled"
    :error="!!$attrs.error || !!field.fieldErrors?.value.length"
    :model-value="!!(fieldValue == null ? (emptyOrDefaultValue || false) : fieldValue)"
    @update:model-value="handleUpdate"
  >
    <!-- The checkbox only colors its box on `error`, so the messages go in the description -->
    <template
      v-if="field.fieldErrors?.value.length"
      #description
    >
      <FieldErrors
        :errors="field.fieldErrors.value"
        :path="field.path?.value"
      />
    </template>
    <template
      v-if="$slots.tooltip || fieldAttrs.labelAttributes?.info || versionInfo"
      #tooltip
    >
      <slot name="tooltip">
        <FieldTooltip
          :info="fieldAttrs.labelAttributes?.info"
          :version-info="versionInfo"
        />
      </slot>
    </template>
  </KCheckbox>
</template>

<script setup lang="ts">
import FieldTooltip from './FieldTooltip.vue'
import FieldErrors from './FieldErrors.vue'
import { KCheckbox, type LabelAttributes } from '@kong/kongponents'
import { useField, useFieldAttrs } from '../../composables'
import { computed, toRef, useAttrs } from 'vue'
import type { BaseFieldProps } from '../../types'

// Vue doesn't support the built-in `InstanceType` utility type, so we have to
// work around it a bit.
// Props other than `labelAttributes` and `modelValue` here are passed down to the
// `KCheckbox` via attribute fallthrough.
interface InputProps extends BaseFieldProps {
  labelAttributes?: LabelAttributes
  modelValue?: boolean
}

defineOptions({ inheritAttrs: false })

const attrs = useAttrs()
const { autofocus, name, ...props } = defineProps<InputProps>()
const { value: fieldValue, hide, emptyOrDefaultValue, versionInfo, ...field } = useField<boolean>(toRef(() => name))
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

const isDisabled = computed(() => !!attrs.disabled || !!versionInfo?.value)

const handleUpdate = (v: boolean) => {
  fieldValue!.value = v
  emit('update:modelValue', v)
}

const fieldAttrs = useFieldAttrs(field.path!, props)
</script>

<style lang="scss" scoped>
.ff-boolean-field {
  :deep(.k-tooltip p) {
    margin: 0;
  }
}
</style>
