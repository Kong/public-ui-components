<template>
  <div
    ref="root"
    data-testid="dashboard-tile-preview-root"
  >
    <KEmptyState
      v-if="!tileDefinition || chartNotConfigured"
      :action-button-visible="false"
      data-testid="chart-not-configured-empty-state"
    >
      <template #title>
        <p>{{ i18n.t('renderer.not_configured.title') }}</p>
      </template>
      <template #default>
        <p>{{ i18n.t('renderer.not_configured.description') }}</p>
      </template>
    </KEmptyState>
    <DashboardTile
      v-else
      ref="dashboard-tile"
      v-model:refresh-counter="refreshCounter"
      :context="{
        ...enrichedContext,
        editable: false,
      }"
      :data="data"
      :definition="tileDefinition"
      :height="height"
      hide-actions
      :preview="preview"
      :query-ready="queryReady"
      show-refresh
      :tile-id="randomId"
      @chart-data="onChartData"
      @tile-bounds-change="onBoundsChange"
      @tile-time-range-zoom="onZoom"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, toRef, ref, useTemplateRef, onMounted, onUnmounted } from 'vue'
import type { DashboardRendererContext, SuppliedTileData, TileBoundsChangeEvent, TilePreviewDefinition, TileZoomEvent } from '../types'
import DashboardTile from './DashboardTile.vue'
import type {
  AllFilters,
  ExploreResultV4,
  TileDefinition,
  ValidDashboardChartQuery,
} from '@kong-ui-public/analytics-utilities'
import composables from '../composables'
import { DEFAULT_TILE_HEIGHT } from '../constants'
import { isRequestsChartDefinition, isTableChartDefinition, rendersSuppliedData } from '../utils/tile-definition'

const root = useTemplateRef('root')
const tileRef = useTemplateRef('dashboard-tile')
const randomId = crypto.randomUUID()

const {
  context,
  data,
  definition,
  globalFilters = [],
  preview = false,
} = defineProps<{
  context: DashboardRendererContext
  /**
   * Data to render in place of the tile's query result. When passed, the tile doesn't run a query.
   * `TILE_DATA_LOADING` shows the loading state, `TILE_DATA_EMPTY` the empty state, and an `Error` the error state.
   */
  data?: SuppliedTileData
  /** A chart tile that renders `data` can leave out its query. */
  definition: TilePreviewDefinition
  globalFilters?: AllFilters[]
  preview?: boolean
}>()

const emit = defineEmits<{
  (e: 'chart-data', chartData: ExploreResultV4): void
  (e: 'tile-time-range-zoom', newTimeRange: TileZoomEvent): void
  (e: 'tile-bounds-change', bounds: TileBoundsChangeEvent): void
}>()

const onZoom = (e: TileZoomEvent) => {
  emit('tile-time-range-zoom', e)
}

const onChartData = (data: ExploreResultV4) => {
  emit('chart-data', data)
}

const onBoundsChange = (e: TileBoundsChangeEvent) => {
  emit('tile-bounds-change', e)
}

const { i18n } = composables.useI18n()
const { enrichedContext, queryReady } = composables.useDashboardContext({
  globalFilters: toRef(() => globalFilters),
  context: toRef(() => context),
  preview: computed(() => preview),
})

// The query a chart tile gets when it renders supplied data without one. The tile doesn't run it,
// and the renderers read the data's own metric and dimensions. `api_usage` is the datasource
// DashboardTile already falls back to when a query has none.
const SUPPLIED_DATA_QUERY: ValidDashboardChartQuery = { datasource: 'api_usage' }

const hasQuery = (tile: TilePreviewDefinition): tile is TileDefinition => tile.query !== undefined

// Undefined when the tile can't render: only a tile that renders supplied data can go without a query
const tileDefinition = computed<TileDefinition | undefined>(() => {
  if (hasQuery(definition)) {
    return definition
  }

  // Table columns depend on the query's datasource. The type requires a table query, but parsed JSON can skip it.
  const chartType: string = definition.chart.type

  if (data === undefined || !rendersSuppliedData(definition.chart.type) || chartType === 'table') {
    return undefined
  }

  return { ...definition, query: SUPPLIED_DATA_QUERY }
})

const chartNotConfigured = computed(() => {
  const tile = tileDefinition.value

  if (!tile) {
    return true
  }

  // Supplied data needs no query, so the query's metrics and columns don't matter.
  // A `requests` scatter tile is the exception: it plots supplied data by the query's metric.
  if (data !== undefined) {
    return isRequestsChartDefinition(tile) && !tile.query.metric
  }

  if (isTableChartDefinition(tile)) {
    return 'columns' in tile.query && !tile.query.columns?.length
  }

  return !('metrics' in tile.query) || !tile.query.metrics || tile.query.metrics.length === 0
})

const height = ref<number>(DEFAULT_TILE_HEIGHT)
let observer: ResizeObserver | undefined

onMounted(() => {
  const parent = root.value?.parentElement
  if (!parent) return

  height.value = parent.getBoundingClientRect().height

  observer = new ResizeObserver(([entry]) => {
    const { height: parentHeight } = entry.contentRect
    height.value = parentHeight
  })

  observer.observe(parent)
})

onUnmounted(() => observer?.disconnect())

const refreshCounter = ref(0)
const refresh = () => {
  refreshCounter.value++
}
defineExpose({
  refresh,
  getExportData: () => tileRef.value?.getExportData(),
})
</script>
