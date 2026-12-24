<template>
  <!-- missing schema alert -->
  <KAlert
    v-if="field.error"
    appearance="danger"
    :message="field.error.message"
  />

  <MapInputRows
    v-else
    v-show="!field.hide.value"
    :can-add="keySelect?.canAdd"
    :disabled="isLocked"
    :entity="fieldDisplayName"
    :key-placeholder="keyPlaceholder"
    :keys="keys"
    :path="field.path.value"
    :simple="isSimpleMap"
    @add="addKey"
    @remove="removeKey"
  >
    <template #header>
      <header
        v-if="!!fieldAttrs.label"
        class="ff-map-field-header"
        :data-testid="`ff-map-header-${field.path.value}`"
      >
        <KLabel
          class="ff-map-field-label"
          v-bind="fieldAttrs.labelAttributes"
          :data-testid="`ff-label-${field.path.value}`"
          :required="fieldAttrs.required"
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
      </header>

      <!-- Only this field's own errors: the fields inside show theirs -->
      <FieldErrors
        :errors="field.ownFieldErrors?.value"
        :path="field.path?.value"
      />
    </template>

    <template #key="{ keyId, inputAttrs, onEnter }">
      <KSelect
        v-if="keySelect"
        v-bind="inputAttrs"
        :items="keySelect.itemsFor(inputAttrs.modelValue)"
        :kpop-attributes="{ 'data-testid': `${inputAttrs['data-testid']}-items` }"
        @update:model-value="(value) => updateKey(keyId, String(value ?? ''))"
      />

      <EnhancedInput
        v-else
        v-bind="inputAttrs"
        @keydown.enter.prevent="onEnter"
        @update:model-value="(value: string) => updateKey(keyId, value)"
      />
    </template>

    <template #value="{ keyId, onEnter }">
      <slot :key-id="keyId">
        <StringField
          v-if="isStringValue"
          inline-vault-picker
          :multiline="multiline"
          :name="keyId"
          @keydown.enter="!multiline && onEnter($event)"
        />

        <Field
          v-else
          :name="keyId"
        />
      </slot>
    </template>
  </MapInputRows>
</template>

<script lang="ts" setup>
import { toRef, computed } from 'vue'
import { KSelect } from '@kong/kongponents'
import { useFieldAttrs } from '../composables'
import type { BaseFieldProps } from '../types'
import { useMapField } from '../composables/useMapField'
import EnhancedInput from './EnhancedInput.vue'
import Field from './Field.vue'
import FieldErrors from './FieldErrors.vue'
import MapInputRows from './MapInputRows.vue'
import StringField from './StringField.vue'

interface MapFieldProps extends BaseFieldProps {
  keyPlaceholder?: string
  appearance?: {
    string?: {
      multiline?: boolean
    }
  }
  oneLine?: boolean
}

const props = defineProps<MapFieldProps>()
const emit = defineEmits<{
  /**
   * @deprecated Forward compatibility, only triggered when the type of value is string
   */
  legacyValueChange: [data: Record<string, unknown> | null]
}>()

defineSlots<{
  default: (props: { keyId: string }) => any
  label(props: { label: string }): any
  tooltip: () => any
}>()

const {
  keys,
  updateKey,
  addKey,
  removeKey,
  field,
  fieldDisplayName,
} = useMapField(toRef(props, 'name'), value => emit('legacyValueChange', value))

const fieldAttrs = useFieldAttrs(field.path!, props)
const versionInfo = field.versionInfo
const isLocked = computed(() => !!versionInfo?.value)

const mapSchema = computed(() => field.schema?.value?.type === 'map' ? field.schema.value : undefined)
const valueSchema = computed(() => mapSchema.value?.values)
const multiline = computed(() => props.appearance?.string?.multiline)
const simpleValueTypes = ['string', 'number', 'boolean', 'integer', 'foreign']
const isSimpleMap = computed(() => props.oneLine || (
  !multiline.value && !!valueSchema.value && simpleValueTypes.includes(valueSchema.value.type)
))
const isStringValue = computed(() => valueSchema.value?.type === 'string' && !valueSchema.value?.one_of)

const keySelect = computed(() => {
  const schema = mapSchema.value?.keys
  if (schema?.type !== 'string' || !schema.one_of?.length) return

  const options = schema.one_of
  const allowed = new Set(options)
  const used = new Set(keys.value.map(([, name]) => name))
  // Blank rows reserve a choice. Stored keys outside the current schema do not.
  const reserved = keys.value.filter(([, name]) => !name || allowed.has(name)).length

  return {
    canAdd: reserved < options.length,
    itemsFor(current: string) {
      const items = options
        .filter(name => name === current || !used.has(name))
        .map(name => ({ label: name, value: name }))
      if (current && !allowed.has(current)) items.unshift({ label: current, value: current })
      return items
    },
  }
})
</script>

<style scoped lang="scss">
.ff-map-field {
  // .k-label is required to override styles correctly in KM
  &-label.k-label {
    margin-bottom: 0;
    margin-top: 0;
  }

  // Separate the description from a preceding version-compatibility note with a
  // blank line — only when both are present (the description is otherwise the sole line).
  :deep(.k-tooltip .ff-version-compatibility-note + .ff-label-tooltip-info) {
    margin-top: var(--kui-space-40, $kui-space-40);
  }

  &-header {
    align-items: center;
    display: flex;
    gap: var(--kui-space-40, $kui-space-40);
    height: 32px;
  }
}
</style>
