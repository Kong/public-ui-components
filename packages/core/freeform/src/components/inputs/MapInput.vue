<template>
  <MapEntries
    class="ff-map-input"
    :disabled="disabled"
    entity="entry"
    :keys="keys"
    :separator="separator"
    @add="add"
    @remove="remove"
  >
    <template #key="{ keyId, inputAttrs }">
      <KInput
        v-bind="inputAttrs"
        @keydown.enter.prevent="focusValue(keyId)"
        @update:model-value="update(keyId, 'key', $event)"
      />
    </template>

    <template #value="{ keyId, index, onEnter }">
      <div :ref="el => setValueRef(keyId, el)">
        <slot
          :entry="modelValue[index]"
          :index="index"
          name="value"
          :on-enter="onEnter"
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
  </MapEntries>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { KInput } from '@kong/kongponents'
import { FOCUSABLE_SELECTOR } from '../../constants'
import type { MapEntry } from '../../types'
import MapEntries from '../internal/MapEntries.vue'

const { modelValue, disabled, separator } = defineProps<{
  modelValue: MapEntry[]
  disabled?: boolean
  separator?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [entries: MapEntry[]]
}>()

defineSlots<{
  value?: (props: {
    entry: MapEntry
    index: number
    updateValue: (value: string) => void
    onEnter: (event: KeyboardEvent) => void
  }) => any
}>()

const keys = computed(() => modelValue.map(({ id, key }) => [id, key] as const))
const valueRefs = new Map<MapEntry['id'], Element>()

function setValueRef(id: MapEntry['id'], el: unknown) {
  if (el instanceof Element) valueRefs.set(id, el)
  else valueRefs.delete(id)
}

function focusValue(id: MapEntry['id']) {
  const controls = valueRefs.get(id)?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
  for (const control of controls ?? []) {
    control.focus()
    if (control.matches(':focus')) return
  }
}

function update(id: MapEntry['id'], field: 'key' | 'value', value: string) {
  if (disabled) return
  emit('update:modelValue', modelValue.map(entry => entry.id === id ? { ...entry, [field]: value } : entry))
}

function add() {
  emit('update:modelValue', [...modelValue, { id: crypto.randomUUID(), key: '', value: '' }])
}

function remove(id: MapEntry['id']) {
  emit('update:modelValue', modelValue.filter(entry => entry.id !== id))
}
</script>
