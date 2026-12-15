<template>
  <SandboxLayout
    :links="appLinks"
    title="Editable Dashboard"
  >
    <div class="sandbox-container">
      <br>
      <div class="controls">
        <KButton
          appearance="primary"
          size="small"
          @click="refresh"
        >
          refresh
        </KButton>
        <KButton
          :disabled="!editableSwitch"
          size="small"
          @click="addTile"
        >
          Add tile
        </KButton>
        <KButton
          appearance="primary"
          size="small"
          @click="exportPdf"
        >
          Export as PDF
        </KButton>
        <KInputSwitch
          v-model="editableSwitch"
          label="Editable"
          size="small"
        />
      </div>
      <div class="dashboard-scroll-container">
        <DashboardRenderer
          ref="dashboardRendererRef"
          v-model="dashboardConfig"
          :context="context"
          @edit-tile="onEditTile"
          @tile-time-range-zoom="handleZoom"
        >
          <template #slot-1>
            <div class="slot-container">
              <h3>Custom Slot</h3>
              <p>This is a slotted tile</p>
            </div>
          </template>
          <template #slot-2>
            <div class="slot-container">
              <h3>Custom Slot 2</h3>
              <p>This is another slotted tile</p>
            </div>
          </template>
        </DashboardRenderer>
      </div>
    </div>
  </SandboxLayout>
</template>

<script setup lang="ts">
import type { DashboardRendererContext, GridTile, TileZoomEvent } from '../../src'
import { DashboardRenderer } from '../../src'
import { computed, inject, ref } from 'vue'
import type {
  DashboardConfig,
  DashboardTileType,
  TileConfig,
  TileDefinition,
} from '@kong-ui-public/analytics-utilities'
import type { SandboxNavigationItem } from '@kong-ui-public/sandbox-layout'
import { SandboxLayout } from '@kong-ui-public/sandbox-layout'
import '@kong-ui-public/sandbox-layout/dist/style.css'

const appLinks: SandboxNavigationItem[] = inject('app-links', [])
const editableSwitch = ref(true)

const context = computed<DashboardRendererContext>(() => ({
  filters: [],
  refreshInterval: 0,
  editable: editableSwitch.value,
}))

const dashboardConfig = ref <DashboardConfig>({
  tile_height: 167,
  tiles: [
    {
      type: 'chart',
      id: 'editable-grouped-multi-metric-timeseries',
      definition: {
        chart: {
          type: 'timeseries_line',
          chart_title: 'Latency by status code',
          stacked: false,
        },
        query: {
          datasource: 'api_usage',
          dimensions: ['time', 'status_code'],
          metrics: ['response_latency_average', 'response_latency_p99'],
          time_range: { type: 'relative', time_range: '6h' },
          granularity: 'hourly',
        },
      },
      layout: {
        position: { col: 0, row: 7 },
        size: { cols: 3, rows: 2 },
      },
    } satisfies TileConfig,
    {
      type: 'chart',
      id: crypto.randomUUID(),
      definition: {
        chart: {
          type: 'table',
          chart_title: 'Platform routes',
        },
        query: {
          datasource: 'platform',
          entity: 'route',
          columns: ['name', 'control_plane', 'gateway_service', 'env', 'team', 'region'],
          filters: [
            {
              field: 'env',
              operator: 'in',
              value: ['prod'],
            },
          ],
          page_size: 25,
        },
      },
      layout: {
        position: {
          col: 0,
          row: 4,
        },
        size: {
          cols: 6,
          rows: 3,
        },
      },
    } satisfies TileConfig,
    {
      type: 'chart',
      id: crypto.randomUUID(),
      definition: {
        chart: {
          type: 'horizontal_bar',
          chart_title: 'This is a really long title lorem ipsum dolor sit amet consectetur adipisicing elit. Lorem ipsum dolor sit amet consectetur adipisicing elit.',
        },
        query: {
          datasource: 'api_usage',
          dimensions: ['route'],
          metrics: ['request_count'],
          time_range: {
            type: 'relative',
            time_range: '1h',
          },
        },
      },
      layout: {
        position: {
          col: 0,
          row: 0,
        },
        size: {
          cols: 3,
          rows: 2,
        },
      },
    } satisfies TileConfig,
    {
      type: 'chart',
      id: crypto.randomUUID(),
      definition: {
        chart: {
          type: 'timeseries_line',
          chart_title: 'Timeseries line chart of mock data',
          threshold: {
            request_count: [
              { type: 'neutral', value: 3200, label: 'FOO' },
            ],
          },
        },
        query: {
          datasource: 'basic',
          dimensions: ['time'],
          time_range: {
            type: 'absolute',
            start: '2024-01-01',
            end: '2024-02-01',
          },
        },
      },
      layout: {
        position: {
          col: 3,
          row: 0,
        },
        size: {
          cols: 3,
          rows: 2,
        },
      },
    } satisfies TileConfig,
    {
      type: 'chart',
      id: crypto.randomUUID(),
      definition: {
        chart: {
          type: 'timeseries_bar',
          chart_title: 'Timeseries bar chart of mock data',
          stacked: true,
        },
        query: {
          datasource: 'basic',
          dimensions: ['time'],
        },
      },
      layout: {
        position: {
          col: 0,
          row: 2,
        },
        size: {
          cols: 3,
          rows: 2,
        },
      },
    } satisfies TileConfig,
    {
      type: 'chart',
      id: crypto.randomUUID(),
      definition: {
        chart: {
          type: 'choropleth_map',
        },
        query: {
          datasource: 'api_usage',
          dimensions: ['country_code'],
          metrics: ['request_count'],
        },
      },
      layout: {
        position: {
          col: 3,
          row: 2,
        },
        size: {
          cols: 3,
          rows: 2,
        },
      },
    } satisfies TileConfig,
    {
      id: 'slot-1',
      type: 'slottable',
      layout: {
        position: {
          col: 0,
          row: 4,
        },
        size: {
          cols: 3,
          rows: 1,
        },
      },
    } satisfies TileConfig,
    {
      id: 'slot-2',
      type: 'slottable',
      layout: {
        position: {
          col: 3,
          row: 4,
        },
        size: {
          cols: 3,
          rows: 1,
        },
      },
    } satisfies TileConfig,
    {
      id: 'markdown-notes',
      type: 'markdown',
      definition: {
        content: '## About this dashboard\n\nThis is a **markdown tile**. It can hold notes, [links](https://konghq.com) and lists:\n\n- What the charts show\n- Who owns them\n- Where to ask questions',
      },
      layout: {
        position: {
          col: 0,
          row: 5,
        },
        size: {
          cols: 6,
          rows: 2,
        },
      },
    } satisfies TileConfig,
  ],
})

const onEditTile = (tile: GridTile<TileDefinition>) => {
  console.log('@edit-tile', tile)

  const chartTypeToggleMap: Record<Exclude<DashboardTileType, 'table'>, DashboardTileType> = {
    timeseries_line: 'timeseries_bar',
    timeseries_bar: 'timeseries_line',
    horizontal_bar: 'vertical_bar',
    vertical_bar: 'horizontal_bar',
    gauge: 'gauge',
    golden_signals: 'golden_signals',
    single_value: 'single_value',
    slottable: 'slottable',
    top_n: 'top_n',
    donut: 'donut',
    choropleth_map: 'choropleth_map',
  }

  dashboardConfig.value.tiles = dashboardConfig.value.tiles.map(t => {
    if (t.type !== 'chart') {
      return t
    }

    if (t.id === tile.id) {
      if (t.definition.chart.type === 'table') {
        return t
      }

      const newType = chartTypeToggleMap[t.definition.chart.type]

      return {
        ...t,
        definition: {
          ...t.definition,
          chart: {
            ...t.definition.chart,
            type: newType as DashboardTileType,
            chart_title: `This is a ${newType} chart`,
          } as any,
        },
      }
    }
    return t
  })
}

const dashboardRendererRef = ref<InstanceType<typeof DashboardRenderer> | null>(null)


const refresh = () => {
  dashboardRendererRef.value?.refresh()
}
let last = 0
const addTile = () => {
  last = (last + 1) % 2
  dashboardConfig.value.tiles.push({
    type: 'chart',
    id: crypto.randomUUID(),
    definition: {
      chart: {
        type: ['timeseries_line', 'timeseries_bar'][last] as any,
        chart_title: 'Timeseries line chart of mock data',
        threshold: {
          request_count: [
            { type: 'neutral', value: 3200, label: 'FOO' },
          ],
        },
      },
      query: {
        datasource: 'basic',
        dimensions: ['time'],
        time_range: {
          type: 'absolute',
          start: '2024-01-01',
          end: '2024-02-01',
        },
      },
    },
    layout: {
      position: {
        col: 0,
        row: 0,
      },
      size: {
        cols: 3,
        rows: 2,
      },
    },
  })
}

const exportPdf = () => {
  dashboardRendererRef.value?.exportPdf({
    title: 'Sandbox Editable Dashboard',
    dashboardUrl: 'https://cloud.konghq.com/analytics/dashboards?utm_source=pdf',
  })
}

const handleZoom = (zoomEvent: TileZoomEvent) => {
  console.log('tile-time-range-zoom', zoomEvent)
}

</script>

<style lang="scss" scoped>
.controls {
  display: flex;
  gap: var(--kui-space-30, $kui-space-30);
  margin: var(--kui-space-30, $kui-space-30);
}

.dashboard-scroll-container {
  max-height: 800px;
  overflow-y: auto;
}
</style>
