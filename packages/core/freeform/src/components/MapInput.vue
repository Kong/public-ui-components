<template>
  <MapInputRows
    class="ff-map-input"
    :disabled="disabled"
    entity="entry"
    :keys="keys"
    :separator="separator"
    @add="add"
    @remove="remove"
  >
    <template #key="{ keyId, inputAttrs, onEnter }">
      <KInput
        v-bind="inputAttrs"
        @keydown.enter.prevent="onEnter"
        @update:model-value="update(keyId, 'key', $event)"
      />
    </template>

    <template #value="{ keyId, index, onEnter }">
      <div>
        <slot
          :index="index"
          name="value"
          :on-enter="onEnter"
          :row="modelValue[index]"
          :update-value="(value: string) => update(keyId, 'value', value)"
        >
          <KInput
            :disabled="disabled"
            :model-value="modelValue[index].value"
            placeholder="Value"
            @keydown.enter="onEnter"
            @update:model-value="update(keyId, 'value', $event)"
          />
        </slot>
      </div>
    </template>
  </MapInputRows>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { KInput } from '@kong/kongponents'
import type { MapInputRow } from '../types'
import MapInputRows from './MapInputRows.vue'

const { modelValue, disabled, separator } = defineProps<{
  modelValue: MapInputRow[]
  disabled?: boolean
  separator?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [rows: MapInputRow[]]
}>()

defineSlots<{
  value?: (props: {
    row: MapInputRow
    index: number
    updateValue: (value: string) => void
    onEnter: (event: KeyboardEvent) => void
  }) => any
}>()

const keys = computed(() => modelValue.map(({ id, key }) => [id, key] as const))

function update(id: MapInputRow['id'], field: 'key' | 'value', value: string) {
  if (disabled) return
  emit('update:modelValue', modelValue.map(row => row.id === id ? { ...row, [field]: value } : row))
}

function add() {
  emit('update:modelValue', [...modelValue, { id: crypto.randomUUID(), key: '', value: '' }])
}

function remove(id: MapInputRow['id']) {
  emit('update:modelValue', modelValue.filter(row => row.id !== id))
}
</script>
