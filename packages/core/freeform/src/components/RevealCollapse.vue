<template>
  <KCollapse
    ref="collapse"
    v-model="collapsed"
  >
    <template
      v-for="(_, name) in $slots"
      #[name]="slotProps"
    >
      <slot
        :name="name"
        v-bind="slotProps ?? {}"
      />
    </template>
  </KCollapse>
</template>

<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { KCollapse } from '@kong/kongponents'
import { useRevealContainer } from '../composables'

/**
 * A `KCollapse` that opens when the form reveals a field inside it. `v-model`
 * is whether it is collapsed. `KCollapse` keeps its content mounted while
 * collapsed, so the fields inside are found by their elements. Must be
 * rendered inside a free-form `Form`.
 */

const collapsed = defineModel<boolean>({ default: true })

const collapse = useTemplateRef<InstanceType<typeof KCollapse>>('collapse')

useRevealContainer({
  el: () => collapse.value?.$el as Element | undefined,
  open: () => {
    collapsed.value = false
  },
})
</script>
