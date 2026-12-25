<template>
  <p
    v-if="versionInfo"
    class="ff-version-compatibility-note"
  >
    {{ versionInfo.tooltip }}
  </p>
  <!-- eslint-disable vue/no-v-html -- Label overrides can contain rich text, so sanitize at render time. -->
  <div
    v-if="info"
    class="ff-label-tooltip-info"
    v-html="DOMPurify.sanitize(info)"
  />
  <!-- eslint-enable vue/no-v-html -->
</template>

<script setup lang="ts">
import DOMPurify from 'dompurify'
import type { VersionInfo } from '../composables/schema'

defineProps<{
  versionInfo?: VersionInfo
  info?: string
}>()
</script>

<style lang="scss" scoped>
.ff-version-compatibility-note + .ff-label-tooltip-info {
  margin-top: var(--kui-space-40, $kui-space-40);
}
</style>
