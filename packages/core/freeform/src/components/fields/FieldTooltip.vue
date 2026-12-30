<template>
  <p
    v-if="versionInfo"
    class="ff-version-compatibility-note"
  >
    {{ versionInfo.tooltip }}
  </p>
  <!-- eslint-disable vue/no-v-html -- Both label helpers sanitize HTML before rendering. -->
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
import type { VersionInfo } from '../../composables/schema'
import type { SanitizedLabelInfo } from '../../label-info'

defineProps<{
  versionInfo?: VersionInfo
  /** Sanitized HTML from useFieldAttrs() or getLabelAttributes(). Use the default slot for text. */
  info?: SanitizedLabelInfo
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
