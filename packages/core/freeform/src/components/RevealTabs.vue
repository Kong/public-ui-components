<template>
  <KTabs
    ref="tabs"
    :model-value="activeHash"
    :tabs="tabs"
    @update:model-value="(hash: string) => (model = hash)"
  >
    <template
      v-for="(_, name) in $slots"
      #[name]
    >
      <slot :name="name" />
    </template>
  </KTabs>
</template>

<script setup lang="ts">
import { computed, useSlots, useTemplateRef } from 'vue'
import { KTabs } from '@kong/kongponents'
import { useRevealContainer } from '../composables'

import type { ComponentPublicInstance } from 'vue'
import type { Tab } from '@kong/kongponents'

/**
 * A `KTabs` that switches to the tab of a field the form reveals. A tab's
 * panel is the slot named after its hash, without the `#`; `<name>-anchor` is
 * its label, as in `KTabs`. `v-model` is the active hash. Must be rendered
 * inside a free-form `Form`.
 *
 * `KTabs` mounts only the active panel. The fields written in a panel's slot
 * are found before it mounts; those a component in it renders in its own
 * template, once the panel has shown (see `useRevealContainer`).
 */

const { tabs } = defineProps<{
  tabs: readonly Tab[]
}>()

const model = defineModel<string>()

const slots = useSlots()

/** The active tab: `KTabs` shows the first one until one is picked */
const activeHash = computed(() => model.value || tabs[0]?.hash || '')

const toSlotName = (hash: string) => hash.replace('#', '')

const root = useTemplateRef<ComponentPublicInstance>('tabs')

useRevealContainer({
  el: () => root.value?.$el,
  slots: () => Object.fromEntries(tabs.map(tab => [toSlotName(tab.hash), slots[toSlotName(tab.hash)]])),
  active: () => toSlotName(activeHash.value),
  open: (slotName) => {
    const tab = slotName && tabs.find(tab => toSlotName(tab.hash) === slotName)
    if (tab && !tab.disabled) {
      model.value = tab.hash
    }
  },
})
</script>
