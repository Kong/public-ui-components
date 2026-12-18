<script setup lang="ts">
import { MarkdownUi } from '@kong/markdown'
import '@kong/markdown/dist/style.css'

defineProps<{
  content: string
}>()
</script>

<template>
  <div
    class="markdown-renderer"
    data-testid="markdown-renderer"
  >
    <MarkdownUi
      :editable="false"
      mode="read"
      :model-value="content"
      theme="light"
    />
  </div>
</template>

<style lang="scss" scoped>
.markdown-renderer {
  height: 100%;
  overflow-y: auto;
  padding: var(--kui-space-60, $kui-space-60);
}
</style>
