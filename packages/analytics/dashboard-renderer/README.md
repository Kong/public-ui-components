# @kong-ui-public/dashboard-renderer

Render Analytics charts on a page from a JSON definition.

- [Consumer entry points](#consumer-entry-points)
  - [Render a tile from supplied data](#render-a-tile-from-supplied-data)
- [Requirements](#requirements)
- [Usage](#usage)
  - [Props](#props)
  - [Events](#events)
  - [Example](#example)
  - [Slotted content](#slotted-content)
  - [Auto-fit row content](#auto-fit-row-content)
- [CsvExportModal](#csvexportmodal)
- [Editable Dashboard Features](#editable-dashboard-features)
- [Editable Dashboard Events](#editable-dashboard-events)
- [Dashboard Config Schema](#dashboard-config-schema)
  - [Tile Config](#tile-config)
  - [Tile Definition](#tile-definition)
  - [Chart Options](#chart-options)
  - [Chart Types](#chart-types)
  - [Table Chart Configuration](#table-chart-configuration)
  - [Common Chart Properties](#common-chart-properties)
  - [Query Configuration](#query-configuration)
  - [Time Range Configuration](#time-range-configuration)
  - [Layout Configuration](#layout-configuration)
  - [Usage Example](#usage-example)

## Consumer entry points

Use `DashboardRenderer` for a dashboard or layout of analytics tiles. Use
`DashboardTilePreview` for a single embedded tile, including a tile inside a
custom card. Both use the host's `AnalyticsBridge` and own query execution,
readiness, context filters, loading/error states, and rendering. Custom page
layout does not require direct `AnalyticsChart` use.

Application code must use these entry points instead of importing or rendering
`AnalyticsChart` directly. A direct use is permitted only for a required
capability neither entry point supports. First investigate extending the
shared renderer; document the concrete blocker and smallest necessary
exception in the PR. This restriction does not apply to the renderer's internal
implementation or tests/examples of the chart primitive itself.

For one tile, after installing the bridge described in [Requirements](#requirements):

```vue
<template>
  <DashboardTilePreview :context="context" :definition="definition" />
</template>

<script setup lang="ts">
import { DashboardTilePreview } from '@kong-ui-public/dashboard-renderer'
import type { DashboardRendererContext } from '@kong-ui-public/dashboard-renderer'
import type { ChartTileDefinition } from '@kong-ui-public/analytics-utilities'

import '@kong-ui-public/analytics-chart/dist/style.css'
import '@kong-ui-public/analytics-metric-provider/dist/style.css'
import '@kong-ui-public/dashboard-renderer/dist/style.css'

const context: DashboardRendererContext = {
  filters: [],
  timeSpec: { type: 'relative', time_range: '7d' },
}
const definition: ChartTileDefinition = {
  chart: { type: 'timeseries_bar' },
  query: {
    datasource: 'api_usage',
    metrics: ['request_count'],
    dimensions: ['time'],
    granularity: 'daily',
  },
}
</script>
```

For a metric selector, set the tile query's `metrics` to the selected metric.
`AnalyticsChart.activeMetric` only selects among grouped multi-metric time
series; ungrouped results keep all queried metrics. Do not combine requests,
tokens, latency, and cost on a single axis and rely on that prop to select one.

### Render a tile from supplied data

Pass the `data` prop to `DashboardTilePreview` to render data the host already
has. When `data` is passed, the tile doesn't run a query. The definition still
sets the chart type and options.

With `data`, a chart tile's definition can leave out `query`. The `definition`
prop's type, `TilePreviewDefinition`, allows that. Table tiles and `scatter`
tiles on the `requests` datasource still need their query: table columns
depend on its datasource, and a `requests` scatter tile plots its `metric`.
Without `data`, a definition with no query shows the "Chart is not fully
configured" state.

The tile type sets the data shape. All three types are exported from
`@kong-ui-public/analytics-utilities`, and the union is exported as `TileData`.

| Tile | Data |
|------|------|
| `table` | `PlatformTabularResponse` |
| `scatter` with the `requests` datasource | `ApiRequestsResult` |
| Other chart tiles | `ExploreResultV4` |

The value sets the state:

| Value | State |
|-------|-------|
| `TILE_DATA_LOADING` | Loading skeleton |
| `TILE_DATA_EMPTY` | Empty state |
| An `Error` | Error state with the error message |
| Data | The chart. Data that doesn't match the tile type shows the error state. |

Both constants are exported from `@kong-ui-public/dashboard-renderer`, and the
type of every accepted value is exported as `SuppliedTileData`. Without `data`,
or with `data` set to `undefined`, the tile queries through the `AnalyticsBridge`.

With `data`:

- The refresh action and the "Jump to Explore" and "Jump to Requests" links
  are hidden.
- A tile that renders `data` hides the "Limited timeframe" warning, since it
  runs no query.
- Zoom emits `tile-time-range-zoom`. Fetch data for the new time range and
  pass it to `data`.
- Chart tiles that take `ExploreResultV4` emit the supplied data in
  `chart-data`, and CSV export uses it.
- The renderer checks only the top-level shape of the data, such as its
  `data` and `meta` fields.
- `sankey` and `treemap` tiles read the metric and dimensions from the data's
  `meta` (`metric_names` and the keys of `display`), so the definition's
  query can leave them out.
- `golden_signals` and `top_talkers` tiles don't support `data`. They run
  their queries, so they need one.

```vue
<template>
  <DashboardTilePreview
    :context="context"
    :data="data"
    :definition="definition"
    @tile-time-range-zoom="onZoom"
  />
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { DashboardTilePreview, TILE_DATA_LOADING } from '@kong-ui-public/dashboard-renderer'
import type { DashboardRendererContext, SuppliedTileData, TileZoomEvent } from '@kong-ui-public/dashboard-renderer'
import type { ChartTileDefinition, TimeRangeV4 } from '@kong-ui-public/analytics-utilities'

const context: DashboardRendererContext = {
  filters: [],
  timeSpec: { type: 'relative', time_range: '7d' },
}
const definition: ChartTileDefinition = {
  chart: { type: 'timeseries_line' },
  query: {
    datasource: 'api_usage',
    metrics: ['request_count'],
    dimensions: ['time'],
  },
}

// TILE_DATA_LOADING shows the loading skeleton until the host's request settles.
const data = ref<SuppliedTileData>(TILE_DATA_LOADING)

const load = async (timeRange: TimeRangeV4) => {
  data.value = TILE_DATA_LOADING
  try {
    data.value = await fetchRequestCounts(timeRange) // The host's own request, which returns ExploreResultV4.
  } catch (error) {
    data.value = error instanceof Error ? error : new Error(String(error))
  }
}

const onZoom = ({ timeRange }: TileZoomEvent) => load(timeRange)

load(context.timeSpec!)
</script>
```

## Requirements

- `vue` must be initialized in the host application
- A plugin providing an `AnalyticsBridge` must be installed in the root of the application.
  - This plugin must `provide` the necessary methods to adhere to the [AnalyticsBridge](https://github.com/Kong/public-ui-components/blob/main/packages/analytics/analytics-utilities/src/types/query-bridge.ts) interface defined in `@kong-ui-public/analytics-utilities`.
  - The plugin's query method is in charge of passing the query to the correct API for the host app's environment.
  - For table chart tiles, the plugin must provide `tabularQueryFn`; the renderer passes a datasource-aware tabular query to that function and renders the returned records.
  - See the sandbox plugin [sandbox-query-provider.ts](https://github.com/Kong/public-ui-components/blob/main/packages/analytics/dashboard-renderer/sandbox/sandbox-query-provider.ts) for an example that simply returns static data rather than consuming an API.
- The host application must supply peer dependencies for:
  - `@kong-ui-public/analytics-chart`
  - `@kong-ui-public/analytics-utilities`
  - `@kong-ui-public/analytics-metric-provider`
  - `@kong-ui-public/i18n`
  - `@kong-ui-public/table-data-grid`
  - `@kong/kongponents`
  - `swrv`
  - `vue`

## Usage

### Props

This component takes two properties:

- [modelValue](https://github.com/Kong/public-ui-components/blob/main/packages/analytics/analytics-utilities/src/dashboardSchema.ts): The dashboard configuration and layout are provided as a two-way binding using `v-model`. When in editable mode, changes to tiles or the layout will automatically update the reactive reference bound to `v-model`. The value may be a single `DashboardConfig`, or an array of `DashboardSection` objects to render several dashboards in one renderer (see [Multiple dashboards](#multiple-dashboards)).
- [context](https://github.com/Kong/public-ui-components/blob/main/packages/analytics/dashboard-renderer/src/types/renderer-types.ts): The time range that the dashboard should query, any additional filters that should be applied, and editing configuration.

#### Context Properties

| Property | Type | Required | Default | Description |
|----------|------|----------|---------|-------------|
| filters | [AllFilters[]](https://github.com/Kong/public-ui-components/blob/main/packages/analytics/analytics-utilities/src/types/explore/all.ts) | Yes | - | Filters to be applied to the dashboard. Context filters are merged into tile specic filters. Filters that are not relevent to the tile's query datasource are ignored. |
| timeSpec | [TimeRangeV4](https://github.com/Kong/public-ui-components/blob/main/packages/analytics/analytics-utilities/src/types/explore/common.ts) | No | 7 days | The time range for queries. Tiles can provide their own time range, which will override the global time range for that tile. |
| tz | string | No | Local timezone | Timezone to include with queries, if different than the browser timezone |
| refreshInterval | number | No | `DEFAULT_TILE_REFRESH_INTERVAL_MS` | Interval for refreshing tiles |
| editable | boolean | No | false | Enables dashboard editing capabilities |


### Events

The DashboardRenderer component emits the following events.

| Event | Payload | Description |
|-------|---------|-------------|
| `tile-time-range-zoom` | [TileZoomEvent](https://github.com/Kong/public-ui-components/blob/15d1aae35681511b130652ff0acd9ec025ebea34/packages/analytics/dashboard-renderer/src/types/tile-zoom-event.ts#L3) | Emitted when a timeseries chart tile is zoomed by selecting an area within the chart.  |

### Example

```html
<DashboardRenderer
  v-model="config"
  :context="context"
  @tile-time-range-zoom="onZoom"
/>
```

with the following data:

```typescript

import type { DashboardRendererContext, DashboardConfig } from '@kong-ui-public/dashboard-renderer'
import { DashboardRenderer } from '@kong-ui-public/dashboard-renderer'

const context: DashboardRendererContext = {
  filters: [],
  timeSpec: {
    type: 'relative',
    time_range: '15M',
  },
  editable: true, // Enable editing capabilities
}

const config: DashboardConfig = {
  tiles: [
    {
      id: 'unique-tile-id', // Required for editable dashboards
      type: 'chart',
      definition: {
        chart: {
          type: 'horizontal_bar',
        },
        // Request count by route
        query: {
          metrics: ['request_count'],
          dimensions: ['route']
        },
      },
      layout: {
        // Position at column 0, row 0
        position: {
          col: 0,
          row: 0,
        },
        // Spans 3 columns and 1 rows
        size: {
          cols: 3,
          rows: 1,
        }
      }
    },
    {
      type: 'chart',
      definition: {
        chart: {
          type: 'top_n',
          chart_title: 'Top N Table',
        },
        header_description: 'Table description',
        // Top 5 routes by request_count
        query: {
          metrics: ['request_count'],
          dimensions: ['route'],
          limit: 5,
        },
      },
      layout: {
        // Position at column 3, row 0
        position: {
          col: 3,
          row: 0,
        },
        // Spans 3 columns and 1 rows
        size: {
          cols: 3,
          rows: 1,
        }
      }
    },
  ],
}

const onZoom = async (tileZoomEvent: TileZoomEvent) => {
  // Update the time spec passed to the dashboard.
}
```

#### Slotted content

```html
<DashboardRenderer
  v-model="config"
  :context="context"
>
  <!-- use the top-level tile `id` for the slot name -->
  <template #slot-1>
    <div>
      <h3>Custom Slot</h3>
      <p>This is a slotted tile</p>
    </div>
  </template>
</DashboardRenderer>
```

```typescript
import type { DashboardRendererContext, DashboardConfig } from '@kong-ui-public/dashboard-renderer'
import { DashboardRenderer } from '@kong-ui-public/dashboard-renderer'

const context: DashboardRendererContext = {
  filters: [],
  timeSpec: {
    type: 'relative',
    time_range: '15M',
  },
}

const config: DashboardConfig = {
  tiles: [
    {
      // Line chart
      type: 'chart',
      definition: {
        chart: {
          type: 'timeseries_line',
        },
        // requests by status code over time
        query: {
          metrics: ['request_count'],
          dimensions: ['status_code', 'time']
        },
      },
      layout: {
        // Position at column 0, row 0
        position: {
          col: 0,
          row: 0,
        },
        // Spans 3 columns and 1 rows
        size: {
          cols: 3,
          rows: 1,
        }
      }
    },
    {
      // Slottable tile renders content into the named slot matching `id`.
      id: 'slot-1', // slot name
      type: 'slottable',
      layout: {
        // Position at column 3, row 0
        position: {
          col: 3,
          row: 0,
        },
        // Spans 3 columns and 1 rows
        size: {
          cols: 3,
          rows: 1,
        }
      }
    },
    {
      // Deprecated: legacy chart-based slottable tile. The slot name comes from
      // `definition.chart.id`, not the top-level tile `id`. Use the top-level
      // `{ type: 'slottable', id, layout }` shape above instead.
      type: 'chart',
      definition: {
        chart: {
          type: 'slottable',
          id: 'slot-2' // slot name
        },
        query: {},
      },
      layout: {
        position: {
          col: 3,
          row: 1,
        },
        size: {
          cols: 3,
          rows: 1,
        }
      }
    },
  ],
}
```

#### Auto-fit row content

__Note__: _this will only work in non-editable mode_

This example will create a dynamically-sized row that fits to its content rather than being fixed at the configured row height.  Note that this works because each chart is only rendered in 1 row; if a chart has `fit_to_content` and `layout.size.rows > 1`, the `fit_to_content` setting will be ignored.

Rendering `AnalyticsChart` components (e.g., horizontal bar, vertical bar, timeseries charts) with dynamic row heights may lead to undefined behavior.  This option is best used with non-canvas charts (e.g., TopN charts).


```typescript
import type { DashboardRendererContext } from '@kong-ui-public/dashboard-renderer'
import type { DashboardConfig } from '@kong-ui-public/analytics-utilities'
import { DashboardRenderer } from '@kong-ui-public/dashboard-renderer'

const context: DashboardRendererContext = {
  filters: [],
  timeSpec: {
    type: 'relative',
    time_range: '15m',
  },
}

const config: DashboardConfig = {
  tiles: [
    {
      type: 'chart',
      definition: {
        chart: {
          type: 'top_n',
          chart_title: 'Top N chart of mock data',
        },
        header_description: 'Description',
        query: {
          datasource: 'basic',
          metrics: ['request_count'],
          dimensions: ['gateway_service'],
          limit: 5,
        },
      },
      layout: {
        position: {
          col: 0,
          row: 0,
        },
        size: {
          cols: 4,
          rows: 1,
          fit_to_content: true,
        },
      },
    },
    {
      type: 'chart',
      definition: {
        chart: {
          type: 'top_n',
          chart_title: 'Top N chart of mock data',
        },
        header_description: 'Description',
        query: {
          datasource: 'basic',
          metrics: ['request_count'],
          dimensions: ['gateway_service'],
          limit: 5,
        },
      },
      layout: {
        position: {
          col: 4,
          row: 0,
        },
        size: {
          cols: 2,
          rows: 1,
          fit_to_content: true,
        },
      },
    },
  ],
}
```

### Editable Dashboard Example

```typescript
const context: DashboardRendererContext = {
  filters: [],
  timeSpec: {
    type: 'relative',
    time_range: '15M',
  },
  editable: true, // Enable editing capabilities
}

const config = ref<DashboardConfig>({
  tiles: [
    {
      id: 'unique-tile-id', // Required for editable dashboards
      type: 'chart',
      definition: {
        chart: {
          type: 'horizontal_bar',
        },
        query: {
          metrics: ['request_count'],
          dimensions: ['route']
        },
      },
      layout: {
        position: {
          col: 0,
          row: 0,
        },
        size: {
          cols: 3,
          rows: 1,
        }
      }
    }
  ]
})

watch(() => config.value.tiles, (tiles) => {
  // Watch for changes to tiles.
})
```

```html
<DashboardRenderer
  v-model="config"
  :context="context"
  @edit-tile="handleEditTile"
/>
```

## CsvExportModal

`CsvExportModal` renders a preview and download action for an export result.

| Prop | Type | Required | Description |
|---|---|---|---|
| `exportState` | `ExploreExportState` | Yes | Current loading, error, or successful export data. |
| `filename` | `string` | Yes | Base name used for the generated CSV file. |
| `modalDescription` | `string` | No | Replaces the default export description. |

It emits `closeModal` when cancelled; use it in templates as `@close-modal`.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { CsvExportModal } from '@kong-ui-public/dashboard-renderer'
import type { ExploreExportState } from '@kong-ui-public/analytics-utilities'

const exportModalVisible = ref(false)
const exportState = ref<ExploreExportState>({ status: 'loading' })
</script>

<template>
  <CsvExportModal
    v-if="exportModalVisible"
    :export-state="exportState"
    filename="total-requests"
    modal-description="Export for audit review."
    @close-modal="exportModalVisible = false"
  />
</template>
```

## Editable Dashboard Features

When `editable` is enabled:

### User Interface Features
- Tiles can be dragged and repositioned using the tile header
- Tiles can be resized using handles in the bottom corners
- Each tile displays an edit button and a kebab menu with additional options
- Tiles can be removed via the kebab menu

## Editable Dashboard Events

The DashboardRenderer component emits the following events when in editable mode:

| Event | Payload | Description |
|-------|---------|-------------|
| `edit-tile` | `GridTile<TileDefinition>` | Emitted when the edit button is clicked on a tile. The payload includes the complete tile configuration including its layout and metadata. |
| `remove-tile` | `GridTile<TileDefinition>` | Emitted when a tile is removed via the kebab menu. The payload includes the configuration of the removed tile. |


```Html
<DashboardRenderer
  v-model="config"
  :context="context"
  @edit-tile="handleTileEdit"
  @remove-tile="handleTileRemoval"
/>
```

```typescript
const handleEditTile = (tile: GridTile<TileDefinition>) => {
  // Handle tile editing, e.g., open an edit modal
  console.log('Editing tile:', tile.id)
}


const handleRemoveTile = (tile: GridTile<TileDefinition>) => {
  // Handle tile removal, e.g., update backend
  console.log('Removed tile:', tile.id)
}

watch(() => config.value.tiles, (tiles) => {
  // Watch for changes to tiles.
  console.log('Update tiles:', tiles)
})
```

Note: These events are only emitted when the dashboard is in editable mode (`context.editable = true`).

Note: When using editable dashboards, each tile should have a unique `id` property to properly track changes and handle events correctly. If no `id` is provided, one will be generated automatically, but this may lead to unexpected behavior when tracking changes to the tile.

## Multiple dashboards

To render several dashboards in a single renderer (and a single PDF export), bind an array of `DashboardSection` objects to `v-model`. Each section renders its own optional `title` and `description` above its `definition`, and a `definition`'s `preset_filters` apply only to that section.

```typescript
import type { DashboardSection } from '@kong-ui-public/dashboard-renderer'

const sections = ref<DashboardSection[]>([
  {
    title: 'Overview',
    description: 'High-level traffic health',
    anchorId: 'overview',
    definition: { tiles: [/* ... */] },
  },
  {
    title: 'Routes',
    definition: { preset_filters: [/* ... */], tiles: [/* ... */] },
  },
])
```

```typescript
interface DashboardSection {
  title?: string
  description?: string
  anchorId?: string // Optional id for an anchor element rendered above the section
  definition: DashboardConfig
}
```

## Dashboard Config Schema

The dashboard configuration schema is defined in `@kong-ui-public/analytics-utilities`.

### DashboardConfig
The root configuration type for a dashboard.

```typescript
interface DashboardConfig {
  tiles: TileConfig[]         // Array of tile configurations
  tile_height?: number         // Optional height of each tile in pixels
  columns?: number             // Optional number of grid columns (default: 6)
}
```

### Tile Config
Configuration for individual dashboard tiles.

```typescript
interface TileConfig {
  type: 'chart'                // The top-level tile kind
  definition: TileDefinition   // The tile's renderer-specific definition
  layout: TileLayout           // The tile's position and size in the grid
  id?: string                  // Optional unique identifier (required for editable dashboards)
}
```

#### Markdown tiles

A `markdown` tile shows text instead of a chart:

```typescript
{
  id: 'notes',
  type: 'markdown',
  definition: {
    content: '## About this dashboard\n\nNotes, links and lists.',
  },
  layout: {
    position: { col: 0, row: 0 },
    size: { cols: 6, rows: 2 },
  },
}
```

- `content` is limited to `MARKDOWN_TILE_MAX_LENGTH` (10,000) characters, exported from `@kong-ui-public/analytics-utilities`.
- It runs no query, so it isn't counted for the `tiles-loaded` event, and it can't be part of a tile group.
- In edit mode it has an edit button, which emits `edit-tile` with the tile (`type: 'markdown'`, `meta` holding the definition), and a menu with Duplicate and Delete. Editing the content is up to the host app.
- `@kong/markdown` is only loaded when a dashboard has a markdown tile.

### Tile Definition
Configuration for the renderer and query within a tile.

```typescript
type TileDefinition = ChartTileDefinition | TableChartTileDefinition

interface ChartTileDefinition {
  chart: ChartOptions         // Configuration for a non-table chart type and options
  query: ValidDashboardChartQuery  // Configuration for the chart data query
  header_description?: string  // Optional text rendered in the tile header
}

interface TableChartTileDefinition {
  chart: TableChartOptions    // Configuration for the table chart
  query: PlatformTabularQuery & { datasource: 'platform_usage' } // Configuration for the platform tabular query ('platform' also accepted)
  header_description?: string  // Optional text rendered in the tile header
}
```

#### Header description

`header_description` renders alongside the tile title in the tile header. It supports the
`{timeframe}` token, which expands to a summary of the dashboard's active time range
(e.g., `Last 7-day summary`). Only the `24h`, `7d`, and `30d` ranges have summary
text, for any other range the token expands to nothing and the description is omitted.

> **Deprecated:** `description` on the `top_n` chart options is the
> former home of this field. It is still supported (for now), but will be removed the future.
> Use `header_description` on the tile definition instead.

### Chart Options
Chart type and options configuration.

```typescript
interface ChartOptions {
  type: DashboardTileType     // The type of chart
  chart_title?: string         // Optional title for the chart
  synthetics_data_key?: string  // Optional key for synthetic tests
  allow_csv_export?: boolean    // Optional flag to allow CSV export
  chart_dataset_colors?: AnalyticsChartColors | string[]  // Optional custom colors for datasets
}
```

### Chart Types

The following chart types are supported:

- `horizontal_bar`: Horizontal bar chart
- `vertical_bar`: Vertical bar chart
- `gauge`: Gauge chart
- `timeseries_line`: Line chart for time series data
- `timeseries_bar`: Bar chart for time series data
- `golden_signals`: Metric cards showing key performance indicators
- `top_n`: Table showing top N results
- `slottable` *(deprecated chart-level variant, use the top-level `{ type: 'slottable', id, layout }` tile instead of `definition.chart.type: 'slottable'`)*: Custom content slot

Each chart type has its own configuration schema with specific options.

### TopN tables

Existing `top_n` definitions render through `TableDataGrid` in `unpaginated` mode. `TopNTableRenderer` loads the Explore result through `QueryDataProvider`, like the other chart tiles, and passes the mapped rows to the grid. The query's `limit` controls the complete result; scrolling does not issue another request or add pagination parameters.

`QueryDataProvider` owns query readiness, refresh, loading, and error states, and emits `chart-data` and `query-complete`. Previous rows remain visible during refresh. Dashboard-renderer owns the analytics-specific labels, metric formatting, and entity links.

Dimension slots render entity links and italic empty values; other cells use the grid's default ellipsis and overflow tooltips. Header formatters supply display names and metric units. Dashboard-renderer supplies provider icons through the grid's `cell-icon` slot, matched exactly and case-insensitively on the raw provider id when a column uses `icon_set: 'ai_provider'`. The grid places icons beside default values or entity links and owns percentage-of-total values, bars, and threshold styling. Dashboard-renderer maps existing `column_options` to the grid headers: `value: 'relative'` enables `showPercentage`, `bar: 'relative'` scales against the column total, and `bar: 'max'` maps to the grid's `bar: 'absolute'`, scaled against the maximum. Both calculations use every row in the returned result. Interactive sorting is disabled to preserve backend ranking. `entity_links` and the primary-dimension `entity_link` fallback retain their existing meanings.

The static dashboard sandbox includes a fixed-height **Top 40 services by requests** tile. Scroll to its last row, refresh it, and compare its labels, entity links, relative values, and bars. The adjacent platform table continues to use cursor-based infinite fetching.

### Table Chart Configuration

Table visuals are chart tiles with `type: 'chart'` on the tile itself and `definition.chart.type: 'table'`. Their `definition.query` uses the platform tabular query shape and renders through `TableDataGridRenderer`.

```typescript
interface TableChartOptions {
  type: 'table'
  chart_title?: string
}

interface PlatformTabularQuery {
  entity?: string
  columns?: string[]
  filters?: PlatformExploreFilterAll[]
  page_size?: number
  cursor?: string
}
```

`definition.query.columns` controls the visible table columns. If columns are omitted, the renderer can fall back to response `meta.columns` after the first tabular response. `definition.chart.chart_title` controls the tile title.

The dashboard config query uses `datasource: 'platform_usage'` (the canonical value; `'platform'` is also accepted for backward compatibility with persisted dashboards). The host application's `AnalyticsBridge.tabularQueryFn` receives a datasource-aware tabular query, e.g. `{ datasource: 'platform_usage', query: { entity, columns, filters, page_size, cursor } }`.

The renderer replaces raw record values with display labels when the tabular response includes a matching `meta.display[column][value].name`. Missing display entries and `null` values are rendered unchanged.

Table charts do not expose CSV export or API Requests links. They may expose Explore links when the host application provides the Explore context-link bridge.

```typescript
const tableTile: TileConfig = {
  type: 'chart',
  definition: {
    chart: {
      type: 'table',
      chart_title: 'Platform routes',
    },
    query: {
      datasource: 'platform_usage',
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
      row: 0,
    },
    size: {
      cols: 6,
      rows: 3,
    },
  },
}
```

### Common Chart Properties

Most chart types support these common properties:
- `chart_title`: String title for the chart
- `synthetics_data_key`: Key for synthetic tests (if applicable)
- `allow_csv_export`: Boolean to enable/disable CSV export
- `chart_dataset_colors`: Custom colors for datasets (object or array) `{ [key: string]: string } | string[]`

### Query Configuration

[See here](https://github.com/Kong/public-ui-components/blob/main/packages/analytics/analytics-utilities/src/types/explore) for explore query types.

Chart queries can be configured for these data sources:

1. `api_usage`: Uses the API usage explore API
2. `basic`: Uses the basic explore API
3. `llm_usage`: Uses the AI explore API
4. `agentic_usage`: Uses the agentic usage explore API
5. `platform_usage`: Uses the platform dashboard API (`platform` is also accepted for backward compatibility)

Chart query fields include:
- `metrics`: Array of aggregations to collect
- `dimensions`: Array of attributes to group by
- `filters`: Array of query filters
- `time_range`: Time range configuration (relative or absolute)
- `granularity`: Time bucket size for temporal queries
- `limit`: Number of results to return

Table chart queries use the platform tabular query shape:
- `datasource`: Must be `platform_usage` (`platform` is also accepted for backward compatibility)
- `entity`: Entity collection to query, such as `route`
- `columns`: Ordered table columns to request and render
- `filters`: Platform filters to apply before fetching rows
- `page_size`: Requested page size for the table fetcher
- `cursor`: Optional pagination cursor for the initial request

### Time Range Configuration

[See here](https://github.com/Kong/public-ui-components/blob/main/packages/analytics/analytics-utilities/src/types/explore/common.ts) for time range types.

__Note:__ _Providing a time range in with the tile query will override the global time range provided in the dashboard context._

Two types of time ranges are supported:

1. Relative:
```typescript
{
  type: 'relative'
  time_range: string       // e.g., '1h', '7d'
  tz?: string              // Renderer defaults to browser timezone if not provided'
}
```

2. Absolute:
```typescript
{
  type: 'absolute'
  start: string           // Start timestamp
  end: string             // End timestamp
  tz?: string             // Timezone
}
```

### Layout Configuration

The `TileLayout` type controls tile positioning and sizing:

```typescript
interface TileLayout {
  position: {
    col: number            // Starting column (0-based)
    row: number            // Starting row (0-based)
  }
  size: {
    cols: number           // Number of columns to span
    rows: number           // Number of rows to span
    fit_to_content?: boolean // Enable auto-height for the row
  }
}
```

### Usage Example

```typescript
const dashboardConfig: DashboardConfig = {
  tiles: [{
    id: 'requests-by-route',
    type: 'chart',
    definition: {
      chart: {
        type: 'horizontal_bar',
        chart_title: 'Requests by Route'
      },
      query: {
        datasource: 'advanced',
        metrics: ['request_count'],
        dimensions: ['route']
      }
    },
    layout: {
      position: { col: 0, row: 0 },
      size: { cols: 3, rows: 1 }
    }
  }]
}
```
