<template>
  <p
    v-if="versionInfo"
    class="ff-version-compatibility-note"
  >
    {{ versionInfo.tooltip }}
  </p>
  <!-- eslint-disable vue/no-v-html -- useFieldAttrs provides sanitized HTML. -->
  <div
    v-if="info"
    class="ff-label-tooltip-info"
    v-html="info"
  />
  <!-- eslint-enable vue/no-v-html -->
  <div
    v-else-if="$slots.default"
    class="ff-label-tooltip-info"
  >
    <slot />
  </div>
</template>

<script setup lang="ts">
import type { VersionInfo } from '../composables/schema'

defineProps<{
  versionInfo?: VersionInfo
  /** HTML already sanitized by useFieldAttrs. Pass plain text through the default slot. */
  info?: string
}>()
</script>

<style lang="scss" scoped>
.ff-version-compatibility-note,
.ff-label-tooltip-info :deep(p) {
  margin: 0;
}

.ff-version-compatibility-note + .ff-label-tooltip-info {
  margin-top: var(--kui-space-40, $kui-space-40);
}
</style>
