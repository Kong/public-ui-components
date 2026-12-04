<template>
  <KCollapse
    ref="collapse"
    v-model="collapsed"
    trigger-label="Advanced"
  >
    <slot />
  </KCollapse>
</template>

<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import { useRevealContainer } from '../../src'

// A custom container: a collapsed section that keeps its fields mounted
// (`KCollapse` uses `v-show`) and opens when the form reveals a field inside it.
// `RevealCollapse` does the same.
const collapsed = ref(true)
const collapse = useTemplateRef<{ $el: Element }>('collapse')

useRevealContainer({
  el: () => collapse.value?.$el,
  open: () => {
    collapsed.value = false
  },
})
</script>
