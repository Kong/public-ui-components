<script setup lang="ts">
import type { MarkdownTileDefinition } from '@kong-ui-public/analytics-utilities'
import type { DashboardRendererContext } from '../types'

import { computed, defineAsyncComponent, ref } from 'vue'
import { EditIcon, MoreIcon } from '@kong/icons'

import composables from '../composables'

// Keeps @kong/markdown out of dashboards that have no markdown tiles
const MarkdownRenderer = defineAsyncComponent(() => import('./MarkdownRenderer.vue'))

const props = defineProps<{
  context: DashboardRendererContext
  definition: MarkdownTileDefinition
  hideActions?: boolean
  isFullscreen?: boolean
  tileId: string | number
}>()

const emit = defineEmits<{
  (e: 'duplicate-tile'): void
  (e: 'edit-tile'): void
  (e: 'remove-tile'): void
}>()

const { i18n } = composables.useI18n()

const isActionMenuOpen = ref<boolean>(false)

// The header is the grid's drag handle, and the menu is only for editing
const showHeader = computed<boolean>(() => !!props.context.editable && !props.hideActions && !props.isFullscreen)
</script>

<template>
  <div
    class="markdown-tile"
    :data-testid="`markdown-tile-${tileId}`"
  >
    <div
      v-if="showHeader"
      class="tile-header"
    >
      <KButton
        appearance="tertiary"
        :aria-label="i18n.t('renderer.edit')"
        :data-testid="`edit-tile-${tileId}`"
        icon
        size="small"
        @click="emit('edit-tile')"
      >
        <EditIcon decorative />
      </KButton>
      <KDropdown
        class="dropdown"
        :data-testid="`chart-action-menu-${tileId}`"
        :kpop-attributes="{ placement: 'bottom-end' }"
        @toggle-dropdown="isActionMenuOpen = $event"
      >
        <KButton
          appearance="tertiary"
          :aria-expanded="isActionMenuOpen"
          aria-haspopup="true"
          :aria-label="i18n.t('renderer.tileActions')"
          class="kebab-action-menu"
          :class="{ 'is-open': isActionMenuOpen }"
          :data-testid="`kebab-action-menu-${tileId}`"
          icon
          size="small"
        >
          <MoreIcon decorative />
        </KButton>
        <template #items>
          <KDropdownItem
            :data-testid="`duplicate-tile-${tileId}`"
            @click="emit('duplicate-tile')"
          >
            {{ i18n.t('renderer.duplicateTile') }}
          </KDropdownItem>
          <KDropdownItem
            :data-testid="`remove-tile-${tileId}`"
            @click="emit('remove-tile')"
          >
            <span class="delete-option">{{ i18n.t('renderer.delete') }}</span>
          </KDropdownItem>
        </template>
      </KDropdown>
    </div>
    <div class="tile-content">
      <MarkdownRenderer :content="definition.content" />
    </div>
  </div>
</template>

<style lang="scss" scoped>
.markdown-tile {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;

  &.fit-to-content {
    height: auto;
  }

  .tile-header {
    display: flex;
    gap: var(--kui-space-20, $kui-space-20);
    justify-content: flex-end;
    padding: var(--kui-space-40, $kui-space-40) var(--kui-space-50, $kui-space-50);

    .kebab-action-menu.is-open {
      background-color: var(--kui-button-color-background-tertiary-active, var(--kui-color-background-primary-weaker, $kui-color-background-primary-weaker));
    }

    .delete-option {
      color: var(--kui-color-text-danger, $kui-color-text-danger);
    }
  }

  .tile-content {
    flex-grow: 1;
    min-height: 0;
  }
}
</style>
