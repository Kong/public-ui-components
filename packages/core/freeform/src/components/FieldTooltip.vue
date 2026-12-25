<template>
  <p
    v-if="versionInfo"
    class="ff-version-compatibility-note"
  >
    {{ versionInfo.tooltip }}
  </p>
  <div
    v-if="info"
    v-tooltip-info="info"
    class="ff-label-tooltip-info"
  />
</template>

<script setup lang="ts">
import DOMPurify from 'dompurify'
import type { FunctionDirective } from 'vue'
import type { VersionInfo } from '../composables/schema'

defineProps<{
  versionInfo?: VersionInfo
  info?: string
}>()

// Callers can override the sanitized schema description via labelAttributes.info.
const vTooltipInfo: FunctionDirective<HTMLDivElement, string> = (el, { value, oldValue }) => {
  if (value !== oldValue) {
    el.replaceChildren(DOMPurify.sanitize(value, { RETURN_DOM_FRAGMENT: true }) ?? '')
  }
}
</script>

<style lang="scss" scoped>
.ff-version-compatibility-note + .ff-label-tooltip-info {
  margin-top: var(--kui-space-40, $kui-space-40);
}
</style>
