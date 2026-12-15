<template>
  <div
    class="markdown-tile"
    :class="{ editable: context.editable }"
    :data-testid="`markdown-tile-${tileId}`"
  >
    <TileHeader
      v-if="showHeader"
      :editable="context.editable"
      :has-menu-items="true"
      :is-fullscreen="isFullscreen"
      :show-actions="true"
      :show-edit-button="false"
      :tile-id="tileId"
      @duplicate-tile="emit('duplicate-tile')"
      @remove-tile="emit('remove-tile')"
    />
    <div class="markdown-tile-content">
      <MarkdownTileRenderer :content="definition.content" />
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * A tile that shows markdown text. It has no query, so it never loads data.
 * In edit mode it shows the shared tile header, which is also the drag handle,
 * with duplicate and delete. There is no editor for the content yet.
 */
import { computed, defineAsyncComponent } from 'vue'
import type { MarkdownTileDefinition } from '@kong-ui-public/analytics-utilities'
import type { DashboardRendererContext } from '../types'
import TileHeader from './TileHeader.vue'

// Loaded on demand so dashboards without markdown tiles don't pull in the markdown renderer.
const MarkdownTileRenderer = defineAsyncComponent(() => import('./MarkdownTileRenderer.vue'))

const {
  context,
  definition,
  hideActions = false,
  isFullscreen = false,
  tileId,
} = defineProps<{
  context: DashboardRendererContext
  definition: MarkdownTileDefinition
  hideActions?: boolean
  isFullscreen?: boolean
  tileId: string | number
}>()

const emit = defineEmits<{
  (e: 'duplicate-tile'): void
  (e: 'remove-tile'): void
}>()

const showHeader = computed<boolean>(() => !!context.editable && !hideActions && !isFullscreen)
</script>

<style lang="scss" scoped>
.markdown-tile {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;

  // Rows sized to their content (and the single column layout) let the tile grow with its text.
  &.fit-to-content {
    height: auto;
  }

  .markdown-tile-content {
    flex-grow: 1;
    min-height: 0;
  }
}
</style>
