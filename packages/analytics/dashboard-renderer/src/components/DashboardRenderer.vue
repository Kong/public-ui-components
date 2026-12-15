<template>
  <div
    ref="dashboardContainer"
    class="kong-ui-public-dashboard-renderer"
    :class="{ 'is-fullscreen': isFullscreen }"
    @fullscreenchange="onFullscreenChange"
  >
    <div
      ref="layoutContainer"
      class="layout"
    >
      <div
        v-if="queryBridge && isFullscreen"
        class="fullscreen-header"
      >
        <slot name="fullscreenHeader" />
      </div>
      <KAlert
        v-if="!queryBridge"
        appearance="danger"
      >
        {{ i18n.t('renderer.noQueryBridge') }}
      </KAlert>
      <div
        v-for="(section, index) in sections"
        v-else
        :key="`dash-${index}`"
        class="dashboard-boundary"
        :class="{
          multiple: sections.length > 1,
        }"
      >
        <a
          v-if="section.anchorId"
          :id="section.anchorId"
        />
        <div
          v-if="section.title || section.description"
          class="boundary-header"
        >
          <div
            v-if="section.title"
            class="boundary-title"
          >
            {{ section.title }}
          </div>
          <div
            v-if="section.description"
            class="boundary-description"
          >
            {{ section.description }}
          </div>
        </div>
        <DraggableGridLayout
          :key="`layout-${isEditing}`"
          :ref="(el) => setGridLayoutRef(index, el)"
          :bottom-trim="sections.length > 1 ? 4 : 0"
          :columns="section.definition.columns"
          :editable="isEditing"
          :tile-height="section.definition.tile_height"
          :tiles="gridTiles[index]"
          @update-tiles="(tiles: any) => handleUpdateTiles(tiles, index)"
        >
          <template #tile="{ tile, fitToContent }">
            <!-- eslint-disable @kong/eslint-plugin-design-tokens/token-constant-requires-css-var -->
            <MarkdownTile
              v-if="isMarkdownTile(tile)"
              class="tile-container"
              :class="{ 'fit-to-content': fitToContent }"
              :context="getContextWithFilters(section.definition)"
              :definition="tile.meta as unknown as MarkdownTileDefinition"
              :hide-actions="!showTileActions"
              :is-fullscreen="isFullscreen"
              :tile-id="tile.id"
              @duplicate-tile="onDuplicateTile(tile, index)"
              @remove-tile="onRemoveTile(tile, index)"
            />
            <div
              v-else-if="isSlottableTile(tile)"
              class="tile-container slottable-tile"
              :class="{ 'fit-to-content': fitToContent }"
            >
              <slot :name="getSlottableSlotName(tile)" />
            </div>
            <DashboardTile
              v-else
              :key="isFullscreen ? `${tile.id}-tile` : `${tile.id}-tile-fullscreen`"
              v-model:refresh-counter="refreshCounter"
              class="tile-container"
              :context="getContextWithFilters(section.definition)"
              :definition="tile.meta as TileDefinition"
              :fit-to-content="fitToContent"
              :group-tiles="(tile as any).groupTiles"
              :height="tile.layout.size.rows * (section.definition.tile_height || DEFAULT_TILE_HEIGHT) + parseInt(KUI_SPACE_70, 10)"
              :hide-actions="!showTileActions"
              :is-fullscreen="isFullscreen"
              :preview="preview"
              :query-ready="queryReady"
              :tile-id="tile.id"
              :tile-type="tile.type"
              @duplicate-tile="(_: unknown, memberId: string) => onDuplicateTile(tile, index, memberId)"
              @edit-tile="(_: unknown, memberId: string) => onEditTile(tile, memberId)"
              @remove-tile="(_: unknown, memberId: string) => onRemoveTile(tile, index, memberId)"
              @tile-loaded="onTileLoaded(tile, index)"
              @tile-time-range-zoom="emit('tile-time-range-zoom', $event)"
            />
          </template>
          <!-- eslint-enable @kong/eslint-plugin-design-tokens/token-constant-requires-css-var -->
        </DraggableGridLayout>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { DashboardRendererContext, DashboardSection, GridTile, TileZoomEvent } from '../types'
import type {
  AllFilters,
  AnalyticsBridge,
  ChartTileDefinition,
  DashboardConfig,
  MarkdownTileDefinition,
  SlottableOptions,
  TileConfig,
  TileDefinition,
} from '@kong-ui-public/analytics-utilities'
import { useInteractionCoordinator } from '@kong-ui-public/analytics-utilities/coordination'
import DashboardTile from './DashboardTile.vue'
import MarkdownTile from './MarkdownTile.vue'
import type { ComponentPublicInstance } from 'vue'
import { computed, inject, nextTick, provide, ref } from 'vue'
import composables from '../composables'
import type { DraggableGridLayoutExpose } from './layout/DraggableGridLayout.vue'
import DraggableGridLayout from './layout/DraggableGridLayout.vue'
import {
  DEFAULT_TILE_HEIGHT,
  INJECT_DASHBOARD_COORDINATOR,
  INJECT_QUERY_PROVIDER,
} from '../constants'
import { duplicateChartTile } from '../utils/duplicate-tile'
import { tileDescription } from '../utils/tile-definition'
import { KUI_SPACE_70 } from '@kong/design-tokens'

const {
  context,
  preview = false,
} = defineProps<{
  context: DashboardRendererContext
  preview?: boolean
}>()

if (context.disableCoordination !== true) {
  const coordinator = useInteractionCoordinator()
  provide(INJECT_DASHBOARD_COORDINATOR, coordinator)
}

const emit = defineEmits<{
  (e: 'edit-tile', tile: GridTile<TileDefinition>): void
  (e: 'tile-time-range-zoom', newTimeRange: TileZoomEvent): void
  (e: 'tiles-loaded', done: boolean): void
}>()

const models = defineModel<DashboardConfig | DashboardSection[]>({ required: true })

/**
 * a helper that coerces our v-model into an array of sections, used only for vue rendering
 */
const sections = computed<DashboardSection[]>(() => {
  if (Array.isArray(models.value)) {
    return models.value
  }

  return [{ definition: models.value }]
})

const getModelByIndex = (index: number): DashboardConfig => sections.value[index].definition

// Tiles in a tile group render as a single tile, so each group counts once.
// Slottable and markdown tiles run no query, so they never report as loaded and aren't counted.
const nonSlottableTileCount = computed<number>(() => {
  const isSlottableConfig = (tile: TileConfig): boolean => tile.type === 'slottable'
    || tile.type === 'markdown'
    || ('definition' in tile && (tile.definition as ChartTileDefinition)?.chart?.type === 'slottable')

  return sections.value.reduce((count, section) => {
    const tileGroupMap = getTileGroupMap(section)
    const countedGroups = new Set<string>()

    section.definition.tiles.forEach((tile) => {
      if (isSlottableConfig(tile)) {
        return
      }

      const group = tile.id ? tileGroupMap[tile.id] : undefined
      if (!group) {
        count++
      } else if (!countedGroups.has(group.groupId)) {
        countedGroups.add(group.groupId)
        count++
      }
    })

    return count
  }, 0)
})

const { i18n } = composables.useI18n()
const refreshCounter = ref(0)
const gridLayoutRefs: Array<ComponentPublicInstance<DraggableGridLayoutExpose<TileDefinition>> | null> = []

const setGridLayoutRef = (index: number, el: Element | ComponentPublicInstance | null) => {
  gridLayoutRefs[index] = el as ComponentPublicInstance<DraggableGridLayoutExpose<TileDefinition>> | null
}

const dashboardContainer = ref()
const layoutContainer = ref<HTMLElement>()
const scale = ref('scale(1)')

// Track which tiles (except for slottable tiles) have completed their queries.
const loadedTileIds = new Set<string>()

// Note: queryBridge is not directly used by the DashboardRenderer component.  It is required by many of the
// subcomponents that get rendered in the dashboard, however.  Check for its existence here in order to catch
// programming errors early.
const queryBridge: AnalyticsBridge | undefined = inject(INJECT_QUERY_PROVIDER)

if (!queryBridge) {
  console.warn('Analytics dashboards require a query bridge supplied via provide / inject.')
  console.warn("Please ensure your application has a query bridge provided under the key 'analytics-query-provider', as described in")
  console.warn('https://github.com/Kong/public-ui-components/blob/main/packages/analytics/dashboard-renderer/README.md#requirements')
}

// Enable a request queue on the query bridge for all subcomponents.
composables.useRequestQueue()

const { exportPdf, exportState: pdfExportState } = composables.useExportPdf(layoutContainer)

const onTileLoaded = (tile: GridTile<TileDefinition>, dashboardIndex: number) => {
  // tile ids are only unique within a dashboard, so scope the key by dashboard index
  loadedTileIds.add(`${dashboardIndex}-${tile.id}`)

  if (loadedTileIds.size >= nonSlottableTileCount.value) {
    emit('tiles-loaded', true)
  }
}

const timeframeLabel = computed<string>(() => {
  const timeSpecKey = timeSpec.value.type === 'absolute'
    ? 'custom'
    : timeSpec.value.time_range

  const key = `renderer.trendRange.${timeSpecKey}`

  // Right now, we basically only support 2 ranges: 24 hours and 30 days.
  // In case of a misconfiguration, don't render a translation at all.
  // @ts-ignore: dynamic i18n key
  if (i18n.te(key)) {
    // @ts-ignore: dynamic i18n key
    return i18n.t(key)
  }

  return ''
})

const tileSortFn = (a: TileConfig, b: TileConfig) => {
  const rowDiff = a.layout.position.row - b.layout.position.row
  if (rowDiff !== 0) {
    return rowDiff
  }
  return a.layout.position.col - b.layout.position.col
}

type TileGroup = NonNullable<DashboardSection['tileGroups']>[number]

const getTileGroupMap = (section: DashboardSection): Record<string, TileGroup> => {
  const map: Record<string, TileGroup> = {}
  section.tileGroups?.forEach((group) => {
    group.tileIdLabels.forEach(([tileId]) => {
      map[tileId] = group
    })
  })
  return map
}

const getTiles = (section: DashboardSection): Array<GridTile<TileDefinition>> => {
  const allTiles = section.definition.tiles.map((tile: TileConfig) => {
    if (editable.value && !tile.id) {
      console.warn(
        'No id provided for tile. One will be generated automatically,',
        'however tracking changes to this tile may not work as expected.',
        tile,
      )
    }

    if (tile.type === 'slottable') {
      return {
        layout: tile.layout,
        type: tile.type,
        id: tile.id ?? crypto.randomUUID(),
      }
    }

    if (tile.type === 'markdown') {
      return {
        layout: tile.layout,
        // The grid carries every tile's definition as `meta`; markdown definitions aren't chart definitions.
        meta: tile.definition as unknown as TileDefinition,
        type: tile.type,
        id: tile.id ?? crypto.randomUUID(),
      }
    }

    let tileMeta = tile.definition
    const tileType = tile.type ?? 'chart'

    const description = tileDescription(tileMeta, timeframeLabel.value)

    if (description !== tileMeta.header_description) {
      tileMeta = {
        ...tileMeta,
        header_description: description,
      } as TileDefinition
    }

    return {
      layout: tile.layout,
      meta: tileMeta,
      type: tileType,
      // Add a unique key to each tile internally.
      id: tile.id ?? crypto.randomUUID(),
    }
  })

  const tileGroupMap = getTileGroupMap(section)
  const byId = new Map(allTiles.map(t => [t.id, t]))
  const emittedGroups = new Set<string>()

  return allTiles.reduce<Array<GridTile<TileDefinition>>>((acc, tile) => {
    // Markdown tiles can't be grouped; they always render on their own.
    const group = tile.type === 'markdown' ? undefined : tileGroupMap[tile.id]
    if (!group) {
      acc.push(tile)
      return acc
    }
    if (emittedGroups.has(group.groupId)) {
      return acc
    }
    emittedGroups.add(group.groupId)

    // One stable grid tile per group (keyed by the first tile's id) so switching tabs
    // never changes the grid. DashboardTile switches between the members internally.
    const groupTiles = group.tileIdLabels
      .map(([id, label]) => ({ id, label, tile: byId.get(id) }))
      .filter(({ tile }) => !!tile?.meta && tile.type !== 'markdown')
      .map(({ id, label, tile }) => ({ id, label, definition: tile!.meta as TileDefinition }))
    const first = byId.get(groupTiles[0]?.id)
    if (first) {
      acc.push({ ...first, layout: group.layout, groupTiles } as unknown as GridTile<TileDefinition>)
    }
    return acc
  }, [])
}

const gridTiles = computed<Array<Array<GridTile<TileDefinition>>>>(() => sections.value.map(section => getTiles(section)))

// Right now, tiles don't have unique keys.  Perhaps in the future they will,
// and we can use that instead of `index` as the fragment key.

type GroupTiles = Array<{ id: string, label: string, definition: TileDefinition }>

// A grouped grid tile is keyed by the group's first tile. Resolve the member that was
// actually selected in the tab bar so edit/duplicate/remove act on the visible tile.
const resolveGroupMember = (tile: GridTile<TileDefinition>, memberId?: string): GridTile<TileDefinition> => {
  const member = (tile as { groupTiles?: GroupTiles }).groupTiles?.find(t => t.id === memberId)

  return member && member.id !== tile.id
    ? { ...tile, id: member.id, meta: member.definition }
    : tile
}

const onEditTile = (tile: GridTile<TileDefinition>, memberId?: string) => {
  emit('edit-tile', resolveGroupMember(tile, memberId))
}

const isMarkdownTile = (tile: GridTile<TileDefinition>): boolean => tile.type === 'markdown'

const isSlottableTile = (tile: GridTile<TileDefinition>): boolean => {
  if (tile.type === 'slottable') {
    return true
  }

  return (tile.meta as ChartTileDefinition)?.chart?.type === 'slottable'
}

const isSlottable = (chart: any): chart is SlottableOptions => {
  return chart.type === 'slottable'
}

const getSlottableSlotName = (tile: GridTile<TileDefinition>): string | undefined => {
  if (tile.type === 'slottable') {
    return tile.id as string
  }

  const chart = (tile.meta as ChartTileDefinition)?.chart

  return chart && isSlottable(chart) ? chart.id : undefined
}

const onDuplicateTile = (tile: GridTile<TileDefinition>, index: number, memberId?: string) => {
  const model = getModelByIndex(index)
  try {
    const newTile = duplicateChartTile(resolveGroupMember(tile, memberId))

    // deep cloning to avoid duplicated references
    model.tiles.push(JSON.parse(JSON.stringify(newTile)))
  } catch (e) {
    // this shouldn't happen, but we should always wrap JSON.parse/stringify in try catch
    console.warn(e)
  }
}

const onRemoveTile = (tile: GridTile<TileDefinition>, index: number, memberId?: string) => {
  const groupTiles = (tile as { groupTiles?: GroupTiles }).groupTiles
  const removedId = groupTiles?.some(t => t.id === memberId) ? memberId : tile.id

  if (groupTiles && groupTiles.length > 1) {
    // Only remove the selected member; the rest of the group stays on the grid.
    const model = getModelByIndex(index)
    model.tiles = model.tiles.filter(t => t.id !== removedId)
  } else {
    gridLayoutRefs[index]?.removeWidget(tile.id)
  }

  loadedTileIds.delete(`${index}-${removedId}`)
}

const refreshTiles = () => {
  loadedTileIds.clear()
  refreshCounter.value++
}

const handleUpdateTiles = (tiles: Array<GridTile<TileDefinition>>, index: number) => {
  const model = getModelByIndex(index)

  const updatedTiles = tiles.map(tile => {
    if (tile.type === 'slottable') {
      return {
        id: tile.id,
        type: tile.type,
        layout: tile.layout,
      } as TileConfig
    }

    return {
      id: tile.id,
      type: tile.type,
      layout: tile.layout,
      definition: tile.meta as TileDefinition,
    } as TileConfig
  })

  // Tiles hidden behind a group tab aren't in the grid; keep them in the model.
  const shownIds = new Set(updatedTiles.map(t => t.id))
  const hiddenTiles = model.tiles.filter(t => t.id && !shownIds.has(t.id) && getTileGroupMap(sections.value[index])[t.id])

  model.tiles = [...updatedTiles, ...hiddenTiles].sort(tileSortFn)
}

const updateScale = async () => {
  // reset to 1 so we recalculate correctly
  scale.value = 'scale(1)'
  // wait for the header and scale to render before calculating heights
  await nextTick()

  if (layoutContainer.value) {
    const { availWidth: screenWidth, availHeight: screenHeight } = window.screen
    const { width, height } = layoutContainer.value.getBoundingClientRect()
    const newScale = Math.min(screenHeight / height, screenWidth / width)
    scale.value = `scale(${newScale})`
  }
}

const toggleFullscreen = () => {
  if (dashboardContainer.value) {
    if (document.fullscreenElement) {
      document.exitFullscreen()
    } else {
      dashboardContainer.value.requestFullscreen()
    }
  }
}

const isFullscreen = ref(false)

const isEditing = computed<boolean>(() => editable.value && !isFullscreen.value)

const onFullscreenChange = () => {
  isFullscreen.value = document.fullscreenElement !== null
  if (isFullscreen.value) {
    updateScale()
  }
}

// All of these are the same regardless of which model(s) is used, with the
// exception of enrichedContext.filters, which is handled in `getContextWithFilters`
// below.
const {
  editable,
  enrichedContext,
  queryReady,
  showTileActions,
  timeSpec,
} = composables.useDashboardContext({
  globalFilters: computed(() => []),
  context: computed(() => context),
  isFullscreen,
  preview: computed(() => preview),
})

const getContextWithFilters = (config: DashboardConfig) => {
  return {
    ...enrichedContext.value,
    filters: [
      ...(context.filters ?? []),
      ...(config.preset_filters as AllFilters[] ?? []),
    ],
  }
}

defineExpose({
  refresh: refreshTiles,
  toggleFullscreen,
  exportPdf,
  pdfExportState,
})
</script>

<style lang="scss" scoped>
.kong-ui-public-dashboard-renderer {
  position: relative;

  .tile-container {
    background: var(--kui-color-background, $kui-color-background);
    border: var(--kui-border-width-10, $kui-border-width-10) solid var(--kui-color-border, $kui-color-border);
    border-radius: var(--kui-border-radius-40, $kui-border-radius-40);
    transition: border-color var(--kui-animation-duration-20, $kui-animation-duration-20) ease-in-out, box-shadow var(--kui-animation-duration-20, $kui-animation-duration-20) ease-in-out;

    // An editable tile lifts on hover to show that it can be moved and edited.
    &.editable:hover {
      border-color: var(--kui-color-border-neutral-weak, $kui-color-border-neutral-weak);
      box-shadow: var(--kui-shadow, $kui-shadow);
    }

    &:not(.fit-to-content) {
      height: 100%;
    }

    &.slottable-tile {
      padding: var(--kui-space-60, $kui-space-60);
    }
  }

  &.is-fullscreen {
    background-color: var(--kui-color-background, $kui-color-background);

    .fullscreen-header {
      margin-bottom: var(--kui-space-60, $kui-space-60);
    }

    .layout {
      background-color: var(--kui-color-background, $kui-color-background);
      padding: var(--kui-space-60, $kui-space-60);
      transform: v-bind(scale);
      transform-origin: top;
    }

    .fullscreen-control {
      right: 16px;
    }
  }

  .dashboard-boundary.multiple {
    background: linear-gradient(
      var(--kui-color-background-neutral-weaker, $kui-color-background-neutral-weaker),
      var(--kui-color-background-neutral-weakest, $kui-color-background-neutral-weakest)) padding-box;
    border: 1px solid var(--kui-color-border-neutral-weaker, $kui-color-border-neutral-weaker);
    border-radius: var(--kui-border-radius-50, $kui-border-radius-50);
    margin-top: var(--kui-space-60, $kui-space-60);
    padding: 2px 2px 0 2px;

    &:first-of-type {
      margin-top: 0;
    }

    .boundary-header {
      margin-bottom: -4px; // to handle the dashboard padding inherent in draggablegridlayout
      padding: var(--kui-space-20, $kui-space-20) 0 0 0;
    }

    .boundary-title {
      font-size: var(--kui-font-size-30, $kui-font-size-30);
      font-weight: var(--kui-font-weight-semibold, $kui-font-weight-semibold);
      padding-bottom: 2px;
      padding-left: var(--kui-space-50, $kui-space-50);
    }

    .boundary-description {
      color: var(--kui-color-text-neutral-weak, $kui-color-text-neutral-weak);
      font-size: var(--kui-font-size-20, $kui-font-size-20);
      font-weight: var(--kui-font-weight-regular, $kui-font-weight-regular);
      padding-bottom: 2px;
      padding-left: var(--kui-space-50, $kui-space-50);
    }
  }

  .fullscreen-control {
    align-items: center;
    background-color: var(--kui-color-background-decorative-purple-weakest, $kui-color-background-decorative-purple-weakest);
    border-radius: 4px;
    bottom: -10px;
    color: var(--kui-color-text-decorative-purple-strong, $kui-color-text-decorative-purple-strong);
    cursor: pointer;
    display: inline-flex;
    font-size: 10px;
    gap: var(--kui-space-10, $kui-space-10);
    line-height: 0;
    margin: 0;
    opacity: 0.5;
    padding: 3px 5px;
    position: absolute;
    right: 0;
    transition: opacity 0.1s ease-in;
    user-select: none;

    &:hover {
      opacity: 1;
    }
  }
}
</style>
