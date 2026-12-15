<template>
  <div
    class="tile-header"
    :class="{ compact }"
  >
    <KTooltip
      class="title-tooltip"
      :disabled="!isTitleTruncated"
      max-width="500"
      :text="title"
    >
      <div
        ref="titleRef"
        class="title"
      >
        {{ title }}
      </div>
    </KTooltip>

    <div class="badge-container">
      <slot name="badges" />
    </div>

    <slot name="controls" />

    <div
      v-if="description"
      class="header-description"
      :data-testid="`tile-description-${tileId}`"
    >
      {{ description }}
    </div>

    <div
      v-if="showActions"
      class="tile-actions"
      :data-testid="`tile-actions-${tileId}`"
    >
      <KButton
        v-if="editable && showEditButton && !isFullscreen"
        appearance="tertiary"
        :aria-label="i18n.t('renderer.edit')"
        class="edit-icon"
        :data-testid="`edit-tile-${tileId}`"
        icon
        size="small"
        @click="emit('edit-tile')"
      >
        <EditIcon decorative />
      </KButton>
      <KDropdown
        v-if="hasMenuItems && !isFullscreen"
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
          <slot name="menu-items" />
          <KDropdownItem
            v-if="editable"
            :data-testid="`duplicate-tile-${tileId}`"
            @click="emit('duplicate-tile')"
          >
            {{ i18n.t('renderer.duplicateTile') }}
          </KDropdownItem>
          <KDropdownItem
            v-if="editable"
            :data-testid="`remove-tile-${tileId}`"
            @click="emit('remove-tile')"
          >
            <span class="delete-option">{{ i18n.t('renderer.delete') }}</span>
          </KDropdownItem>
        </template>
      </KDropdown>
    </div>

    <slot />
  </div>
</template>

<script setup lang="ts">
/**
 * The header shared by every tile type: title, badges, controls, description,
 * and the edit / duplicate / delete actions. Tile types add their own badges,
 * controls and menu items through slots.
 */
import { nextTick, ref, watch } from 'vue'
import { EditIcon, MoreIcon } from '@kong/icons'
import composables from '../composables'

const {
  compact = false,
  description,
  editable = false,
  hasMenuItems = false,
  isFullscreen = false,
  showActions = false,
  showEditButton = true,
  tileId,
  title,
} = defineProps<{
  /** Smaller title, used by single value tiles that fit to their content. */
  compact?: boolean
  description?: string
  /** Shows the edit button and the duplicate and delete menu items. */
  editable?: boolean
  /** Whether the kebab menu has at least one item to show. */
  hasMenuItems?: boolean
  isFullscreen?: boolean
  /** Whether the action area (edit button and kebab menu) is shown at all. */
  showActions?: boolean
  /** Set to false for tile types that have no editor yet. Duplicate and delete still show. */
  showEditButton?: boolean
  tileId: string | number
  title?: string
}>()

const emit = defineEmits<{
  (e: 'edit-tile'): void
  (e: 'duplicate-tile'): void
  (e: 'remove-tile'): void
}>()

const { i18n } = composables.useI18n()

const isActionMenuOpen = ref<boolean>(false)
const titleRef = ref<HTMLElement>()
const isTitleTruncated = ref(false)

watch(() => title, async () => {
  await nextTick()

  if (titleRef.value) {
    isTitleTruncated.value = titleRef.value.scrollWidth > titleRef.value.clientWidth
  }
}, { immediate: true })
</script>

<style lang="scss" scoped>
.tile-header {
  align-items: center;
  display: flex;
  gap: var(--kui-space-50, $kui-space-50);
  justify-content: space-between;
  padding: var(--kui-space-40, $kui-space-40) var(--kui-space-50, $kui-space-50) var(--kui-space-40, $kui-space-40) var(--kui-space-50, $kui-space-50);
  right: 0;
  width: 100%;

  .title-tooltip {
    margin-right: var(--kui-space-20, $kui-space-20);
    overflow: hidden;
  }

  .title {
    font-size: var(--kui-font-size-40, $kui-font-size-40);
    font-weight: var(--kui-font-weight-bold, $kui-font-weight-bold);
    line-height: 24px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .badge-container {
    display: flex;
    flex-grow: 1;
    gap: var(--kui-space-30, $kui-space-30);
    justify-content: flex-end;
  }

  .tile-actions {
    display: flex;
    gap: var(--kui-space-20, $kui-space-20);

    // Keep the trigger highlighted while its menu is open.
    .kebab-action-menu.is-open {
      background-color: var(--kui-button-color-background-tertiary-active, var(--kui-color-background-primary-weaker, $kui-color-background-primary-weaker));
    }
  }

  .header-description {
    color: var(--kui-color-text-neutral, $kui-color-text-neutral);
    font-size: var(--kui-font-size-20, $kui-font-size-20);
    text-align: right;
  }

  .dropdown {
    display: flex;
    margin-left: var(--kui-space-auto, $kui-space-auto);
    margin-right: var(--kui-space-0, $kui-space-0);

    .delete-option {
      color: var(--kui-color-text-danger, $kui-color-text-danger);
    }

    li.k-dropdown-item {
      a {
        text-decoration: none;
      }
    }

    a {
      color: var(--kui-color-text, $kui-color-text);

      &:hover {
        color: var(--kui-color-text, $kui-color-text);
        text-decoration: none;
      }
    }

    &:hover {
      cursor: pointer;
    }
  }

  &.compact {
    padding-bottom: 0;

    .title {
      font-size: var(--kui-font-size-30, $kui-font-size-30);
      font-weight: var(--kui-font-weight-semibold, $kui-font-weight-semibold);
      line-height: var(--kui-line-height-30, $kui-line-height-30);
    }
  }
}
</style>
