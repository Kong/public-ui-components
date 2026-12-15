import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, type PropType } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import DashboardTile from './DashboardTile.vue'
import TimeseriesChartRenderer from './TimeseriesChartRenderer.vue'
import TableDataGridRenderer from './TableDataGridRenderer.vue'
import TopNTableRenderer from './TopNTableRenderer.vue'
import SimpleChartRenderer from './SimpleChartRenderer.vue'
import { INJECT_QUERY_PROVIDER } from '../constants'
import { setupPiniaTestStore } from '../stores/tests/setupPiniaTestStore'
import type { DashboardRendererContext } from '../types'
import type { ExploreResultV4, TileDefinition } from '@kong-ui-public/analytics-utilities'
import { useDatasourceConfigStore } from '@kong-ui-public/analytics-config-store'
import Kongponents from '@kong/kongponents'

vi.mock('./TimeseriesChartRenderer.vue', () => ({
  // eslint-disable-next-line vue/one-component-per-file
  default: defineComponent({
    name: 'TimeseriesChartRenderer',
    props: {
      chartOptions: {
        type: Object,
        required: true,
      },
      context: {
        type: Object,
        required: true,
      },
      exploreLink: {
        type: [String, Object],
        default: undefined,
      },
      height: {
        type: Number,
        default: undefined,
      },
      query: {
        type: Object,
        required: true,
      },
      queryReady: {
        type: Boolean,
        required: true,
      },
      refreshCounter: {
        type: Number,
        required: true,
      },
      activeMetric: {
        type: String,
        default: undefined,
      },
      requestsLink: {
        type: [String, Object],
        default: undefined,
      },
    },
    emits: ['select-chart-range', 'zoom-time-range'],
    setup(props) {
      return () => h('div', {
        'data-testid': 'timeseries-renderer-stub',
        'data-explore-link': props.exploreLink === undefined ? 'undefined' : String(props.exploreLink),
        'data-requests-link': props.requestsLink === undefined ? 'undefined' : String(props.requestsLink),
      })
    },
  }),
}))

vi.mock('./TableDataGridRenderer.vue', () => ({
  // eslint-disable-next-line vue/one-component-per-file
  default: defineComponent({
    name: 'TableDataGridRenderer',
    props: {
      context: {
        type: Object,
        required: true,
      },
      height: {
        type: Number,
        default: undefined,
      },
      query: {
        type: Object,
        required: true,
      },
      queryReady: {
        type: Boolean,
        required: true,
      },
      refreshCounter: {
        type: Number,
        required: true,
      },
    },
    emits: ['loading-change'],
    setup() {
      return () => h('div', {
        'data-testid': 'table-data-grid-renderer-stub',
      })
    },
  }),
}))

const dropdownSlotStubs = {
  // eslint-disable-next-line vue/one-component-per-file
  KDropdown: defineComponent({
    setup(_, { slots }) {
      return () => h('div', [
        slots.default?.(),
        slots.items?.(),
      ])
    },
  }),
  // eslint-disable-next-line vue/one-component-per-file
  KDropdownItem: defineComponent({
    props: {
      item: {
        type: Object,
        default: undefined,
      },
    },
    setup(props, { slots }) {
      return () => h('a', {
        href: (props.item as { to?: string } | undefined)?.to,
      }, slots.default?.() ?? (props.item as { label?: string } | undefined)?.label)
    },
  }),
}

// eslint-disable-next-line vue/one-component-per-file -- Local stub exercises the tile header without rendering Kongponents.
const segmentedControlStub = defineComponent({
  name: 'KSegmentedControl',
  props: {
    modelValue: {
      type: String,
      default: undefined,
    },
    options: {
      type: Array as PropType<Array<{ value: string, label: string }>>,
      required: true,
    },
  },
  emits: ['update:modelValue'],
  setup(props, { emit }) {
    return () => h('div', { 'data-testid': 'metric-selector' }, props.options.map(option => h('button', {
      'data-testid': `metric-option-${option.value}`,
      onClick: () => emit('update:modelValue', option.value),
    }, option.label)))
  },
})

const mockQueryProvider = {
  configFn: () => Promise.resolve({ analytics: { percentiles: true }, requests: null }),
  exploreBaseUrl: async () => 'http://test.com/explore',
  requestsBaseUrl: async () => 'http://test.com/requests',
  datasourceConfigFn: () => Promise.resolve([
    {
      name: 'api_usage',
      showInUI: true,
      showRequestsLink: true,
      fields: [],
      timeRangeOptions: ['15m', '1h', '24h', '7d', '30d'],
    },
    {
      name: 'platform_usage',
      showInUI: true,
      fields: [],
      timeRangeOptions: ['7d', '30d'],
    },
    {
      name: 'managed_cache_usage',
      showInUI: true,
      fields: [],
      timeRangeOptions: ['15m', '1h', '6h', '12h', '24h', '7d'],
    },
  ]),
  evaluateFeatureFlagFn: () => true,
}

const mockContext: DashboardRendererContext = {
  filters: [],
  timeSpec: {
    type: 'relative',
    time_range: '15m',
  },
  editable: false,
  tz: '',
  refreshInterval: 0,
  showTileActions: true,
}

const baseDefinition: TileDefinition = {
  chart: {
    type: 'timeseries_line',
    chart_title: 'Test Chart',
  },
  query: {
    datasource: 'api_usage',
    metrics: ['request_count'],
    dimensions: ['time'],
    filters: [],
  },
}

const mountTile = (
  datasource: TileDefinition['query']['datasource'],
  dimensions: TileDefinition['query']['dimensions'] = ['time'],
  {
    hideActions = false,
    preview = false,
  }: {
    hideActions?: boolean
    preview?: boolean
  } = {},
) => {
  const definition = {
    ...baseDefinition,
    query: {
      ...baseDefinition.query,
      datasource,
      dimensions,
    },
  } as TileDefinition

  return mount(DashboardTile, {
    props: {
      definition,
      context: mockContext,
      hideActions,
      preview,
      queryReady: true,
      refreshCounter: 0,
      tileId: '1',
      onTileTimeRangeZoom: vi.fn(),
    },
    shallow: true,
    global: {
      plugins: [Kongponents],
      provide: {
        [INJECT_QUERY_PROVIDER]: mockQueryProvider,
      },
      stubs: {
        TileHeader: false,
        KBadge: false,
        KTooltip: false,
        KSegmentedControl: segmentedControlStub,
        TimeseriesChartRenderer: false,
      },
    },
  })
}

const groupedMetricsResult = {
  data: [{
    timestamp: '2026-09-09T15:00:00Z',
    event: { gateway: 'one', response_latency_average: 10, response_latency_p99: 20 },
  }],
  meta: {
    start: '2026-09-09T15:00:00Z',
    end: '2026-09-09T16:00:00Z',
    granularity_ms: 3600000,
    metric_names: ['response_latency_average', 'response_latency_p99'],
    metric_units: { response_latency_average: 'ms', response_latency_p99: 'ms' },
    query_id: 'test-query',
    display: { gateway: { one: { name: 'Gateway one' } } },
  },
} as const

describe('<DashboardTile /> zoom requests drilldown', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    setupPiniaTestStore()
  })

  it('does not populate requests zoom actions for platform tiles', async () => {
    const wrapper = mountTile('platform')
    await flushPromises()

    const renderer = wrapper.findComponent(TimeseriesChartRenderer)
    expect(renderer.exists()).toBe(true)
    expect(renderer.props('requestsLink')).toBeUndefined()

    renderer.vm.$emit('select-chart-range', {
      type: 'absolute',
      start: new Date('2024-01-01T00:00:00Z'),
      end: new Date('2024-01-01T01:00:00Z'),
    })

    await nextTick()

    expect(wrapper.findComponent(TimeseriesChartRenderer).props('requestsLink')).toBeUndefined()
    expect(wrapper.findComponent(TimeseriesChartRenderer).props('exploreLink')).toBeDefined()
  })

  it('still populates requests zoom actions for api_usage tiles', async () => {
    const wrapper = mountTile('api_usage')
    await flushPromises()

    const renderer = wrapper.findComponent(TimeseriesChartRenderer)
    expect(renderer.exists()).toBe(true)
    expect(renderer.props('requestsLink')).toMatchObject({ href: '' })

    renderer.vm.$emit('select-chart-range', {
      type: 'absolute',
      start: new Date('2024-01-01T00:00:00Z'),
      end: new Date('2024-01-01T01:00:00Z'),
    })

    await nextTick()

    expect((wrapper.findComponent(TimeseriesChartRenderer).props('requestsLink') as { href?: string } | undefined)?.href).toContain('http://test.com/requests?q=')
  })

  it('does not populate zoom action links when the tile is previewing', async () => {
    const wrapper = mountTile('api_usage', ['time'], { preview: true })
    await flushPromises()

    const renderer = wrapper.findComponent(TimeseriesChartRenderer)
    expect(renderer.exists()).toBe(true)
    expect(renderer.props('requestsLink')).toBeUndefined()
    expect(renderer.props('exploreLink')).toBeUndefined()

    renderer.vm.$emit('select-chart-range', {
      type: 'absolute',
      start: new Date('2024-01-01T00:00:00Z'),
      end: new Date('2024-01-01T01:00:00Z'),
    })

    await nextTick()

    expect(wrapper.findComponent(TimeseriesChartRenderer).props('requestsLink')).toBeUndefined()
    expect(wrapper.findComponent(TimeseriesChartRenderer).props('exploreLink')).toBeUndefined()
  })

  it('shows the as-of-today badge for non-timeseries platform tiles', async () => {
    const wrapper = mountTile('platform', ['status_code'])
    await flushPromises()

    const badge = wrapper.getTestId('time-range-badge')
    expect(badge.text()).toContain('As of today')
  })

  it('shows the as-of-today badge for non-timeseries platform_usage tiles', async () => {
    const wrapper = mountTile('platform_usage', ['status_code'])
    await flushPromises()

    const badge = wrapper.getTestId('time-range-badge')
    expect(badge.text()).toContain('As of today')
  })

  it('does not show the as-of-today badge when the time dimension is present', async () => {
    const wrapper = mountTile('platform', ['time'])
    await flushPromises()

    expect(wrapper.findTestId('time-range-badge').exists()).toBe(false)
  })

  it('warns when a relative timeframe is unsupported by the datasource', async () => {
    const wrapper = mountTile('managed_cache_usage')
    await wrapper.setProps({
      context: {
        ...mockContext,
        timeSpec: {
          type: 'relative',
          time_range: '30d',
        },
      },
    })
    await flushPromises()

    const badge = wrapper.getTestId('unsupported-time-range-badge')
    const badgeComponent = wrapper.findAllComponents({ name: 'KBadge' })
      .find(component => component.attributes('data-testid') === 'unsupported-time-range-badge')

    expect(badge.exists()).toBe(true)
    expect(badgeComponent?.props('tooltip')).toContain('limited to the maximum supported timeframe')
  })

  it('does not warn about an unsupported timeframe when the tile renders supplied data', async () => {
    const wrapper = mountTile('managed_cache_usage')
    await wrapper.setProps({
      context: { ...mockContext, timeSpec: { type: 'relative', time_range: '30d' } },
      data: { data: [], meta: { start: '', end: '', granularity_ms: 0, query_id: '', display: {}, metric_names: ['request_count'] } } as ExploreResultV4,
    })
    await flushPromises()

    expect(wrapper.findTestId('unsupported-time-range-badge').exists()).toBe(false)
  })

  it.each([
    ['managed cache supports the selected timeframe', 'managed_cache_usage', '7d'],
    ['another datasource supports the selected timeframe', 'api_usage', '30d'],
  ] as const)('does not show the unsupported timeframe warning when %s', async (_, datasource, timeRange) => {
    const wrapper = mountTile(datasource)
    await wrapper.setProps({
      context: {
        ...mockContext,
        timeSpec: {
          type: 'relative',
          time_range: timeRange,
        },
      },
    })
    await flushPromises()

    expect(wrapper.findTestId('unsupported-time-range-badge').exists()).toBe(false)
  })

  it('warns when an absolute timeframe exceeds the datasource maximum', async () => {
    const wrapper = mountTile('managed_cache_usage')
    await wrapper.setProps({
      context: {
        ...mockContext,
        timeSpec: {
          type: 'absolute',
          start: new Date('2024-01-01T00:00:00Z'),
          end: new Date('2024-01-09T00:00:00Z'),
        },
      },
    })
    await flushPromises()

    expect(wrapper.findTestId('unsupported-time-range-badge').exists()).toBe(true)
  })
})

describe('<DashboardTile /> metric selector', () => {
  beforeEach(() => {
    setupPiniaTestStore()
  })

  it('labels metric options with datasource config labels when available', async () => {
    const datasourceConfigStore = useDatasourceConfigStore()

    datasourceConfigStore.datasourceConfig = [{
      name: 'api_usage',
      showInUI: true,
      fields: [{
        name: 'response_latency_p99',
        label: 'Custom p99 label',
        showInUI: true,
        aggregation: true,
        group: false,
      }, {
        name: 'response_latency_average',
        label: '',
        showInUI: true,
        aggregation: true,
        group: false,
      }],
      timeRangeOptions: [],
    }]

    datasourceConfigStore.datasourceConfigError = null

    const wrapper = mountTile('api_usage')
    const renderer = wrapper.findComponent(TimeseriesChartRenderer)

    renderer.vm.$emit('chart-data', groupedMetricsResult)
    await nextTick()

    expect(wrapper.getTestId('metric-option-response_latency_average').text())
      .toBe('Response latency (avg)')
    expect(wrapper.getTestId('metric-option-response_latency_p99').text())
      .toBe('Custom p99 label')
  })

  it('shows the grouped time series selector, owns its selection, and passes it to the renderer', async () => {
    const wrapper = mountTile('api_usage')
    const renderer = wrapper.findComponent(TimeseriesChartRenderer)

    renderer.vm.$emit('chart-data', groupedMetricsResult)
    await nextTick()

    expect(wrapper.findTestId('metric-selector').exists()).toBe(true)
    expect(renderer.props('activeMetric')).toBe('response_latency_average')

    await wrapper.getTestId('metric-option-response_latency_p99').trigger('click')

    expect(renderer.props('activeMetric')).toBe('response_latency_p99')

    renderer.vm.$emit('chart-data', {
      ...groupedMetricsResult,
      meta: { ...groupedMetricsResult.meta, metric_names: ['response_latency_average'] },
    })
    await nextTick()

    expect(wrapper.findTestId('metric-selector').exists()).toBe(false)
    expect(renderer.props('activeMetric')).toBe('response_latency_average')
  })

  it.each([
    ['single metric', { ...groupedMetricsResult.meta, metric_names: ['response_latency_average'] }],
    ['without a group-by display', { ...groupedMetricsResult.meta, display: {} }],
  ])('hides the selector for %s data', async (_, meta) => {
    const wrapper = mountTile('api_usage')
    const renderer = wrapper.findComponent(TimeseriesChartRenderer)

    renderer.vm.$emit('chart-data', { ...groupedMetricsResult, meta })
    await nextTick()

    expect(wrapper.findTestId('metric-selector').exists()).toBe(false)
  })
})

describe('<DashboardTile /> table tiles', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    setupPiniaTestStore()
  })

  it('dispatches table tiles to the table data grid renderer', () => {
    const tableDefinition: TileDefinition = {
      chart: {
        type: 'table',
        chart_title: 'Table Tile',
      },
      query: {
        datasource: 'platform',
        entity: 'route',
        columns: ['control_plane'],
        filters: [
          {
            field: 'route',
            operator: 'in',
            value: ['route-id'],
          },
        ],
      },
    }
    const tableContext = {
      ...mockContext,
      filters: [
        {
          field: 'control_plane',
          operator: 'in',
          value: ['cp-id'],
        },
      ],
    }

    const wrapper = mount(DashboardTile, {
      props: {
        context: tableContext,
        definition: tableDefinition,
        queryReady: true,
        refreshCounter: 0,
        tileId: '1',
      },
      shallow: true,
      global: {
        plugins: [Kongponents],
        provide: {
          [INJECT_QUERY_PROVIDER]: mockQueryProvider,
        },
        stubs: {
          TileHeader: false,
          TableDataGridRenderer: false,
        },
      },
    })

    expect(wrapper.findComponent(TableDataGridRenderer).exists()).toBe(true)
    expect(wrapper.findComponent(TimeseriesChartRenderer).exists()).toBe(false)
    expect(wrapper.findComponent(TableDataGridRenderer).props()).toMatchObject({
      context: tableContext,
      query: tableDefinition.query,
      queryReady: true,
      refreshCounter: 0,
    })
    expect(wrapper.findComponent(TableDataGridRenderer).props('height')).toBeGreaterThan(0)
  })

  it('passes fitToContent to TopN tiles and sizes the tile to its content', async () => {
    const topNDefinition: TileDefinition = {
      chart: { type: 'top_n', entity_link: '/services/{entity-id}' },
      query: { datasource: 'basic', metrics: ['request_count'], dimensions: ['gateway_service'] },
    }
    const wrapper = mount(DashboardTile, {
      props: {
        context: mockContext, definition: topNDefinition, queryReady: true,
        refreshCounter: 0, tileId: '1', fitToContent: true,
      },
      shallow: true,
      global: {
        plugins: [Kongponents],
        provide: { [INJECT_QUERY_PROVIDER]: mockQueryProvider },
      },
    })

    expect(wrapper.findComponent(TopNTableRenderer).props()).toMatchObject({
      chartOptions: topNDefinition.chart,
      fitToContent: true,
      query: topNDefinition.query,
    })
    expect(wrapper.classes()).toContain('fit-to-content')

    await wrapper.setProps({ fitToContent: false })

    expect(wrapper.classes()).not.toContain('fit-to-content')
  })

  it('shows editable tile actions and explore links for table tiles', async () => {
    const tableDefinition: TileDefinition = {
      chart: {
        type: 'table',
        chart_title: 'Table Tile',
      },
      query: {
        datasource: 'platform',
        entity: 'route',
        columns: ['control_plane'],
      },
    }

    const wrapper = mount(DashboardTile, {
      props: {
        context: {
          ...mockContext,
          editable: true,
        },
        definition: tableDefinition,
        queryReady: true,
        refreshCounter: 0,
        tileId: '1',
      },
      shallow: true,
      global: {
        plugins: [Kongponents],
        provide: {
          [INJECT_QUERY_PROVIDER]: mockQueryProvider,
        },
        stubs: {
          TileHeader: false,
          ...dropdownSlotStubs,
          TableDataGridRenderer: false,
        },
      },
    })
    await flushPromises()

    expect(wrapper.findTestId('tile-actions-1').exists()).toBe(true)
    expect(wrapper.findTestId('edit-tile-1').exists()).toBe(true)
    expect(wrapper.findTestId('kebab-action-menu-1').exists()).toBe(true)
    expect(wrapper.findTestId('chart-jump-to-explore-1').exists()).toBe(true)
    expect(wrapper.findTestId('chart-jump-to-requests-1').exists()).toBe(false)
    expect(wrapper.findTestId('chart-csv-export-1').exists()).toBe(false)
  })

  it('shows table explore links when edit actions are hidden', async () => {
    const tableDefinition: TileDefinition = {
      chart: {
        type: 'table',
        chart_title: 'Table Tile',
      },
      query: {
        datasource: 'platform',
        entity: 'route',
        columns: ['control_plane'],
      },
    }

    const wrapper = mount(DashboardTile, {
      props: {
        context: {
          ...mockContext,
          editable: false,
        },
        definition: tableDefinition,
        queryReady: true,
        refreshCounter: 0,
        tileId: '1',
      },
      shallow: true,
      global: {
        plugins: [Kongponents],
        provide: {
          [INJECT_QUERY_PROVIDER]: mockQueryProvider,
        },
        stubs: {
          TileHeader: false,
          ...dropdownSlotStubs,
          TableDataGridRenderer: false,
        },
      },
    })
    await flushPromises()

    expect(wrapper.findTestId('tile-actions-1').exists()).toBe(true)
    expect(wrapper.findTestId('edit-tile-1').exists()).toBe(false)
    expect(wrapper.findTestId('chart-jump-to-explore-1').exists()).toBe(true)
    expect(wrapper.findTestId('chart-jump-to-requests-1').exists()).toBe(false)
  })
})

describe('<DashboardTile /> single value tiles', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    setupPiniaTestStore()
  })

  const mountSingleValue = (chartTitle?: string, fitToContent = false) => mount(DashboardTile, {
    props: {
      definition: {
        ...baseDefinition,
        chart: { type: 'single_value', chart_title: chartTitle },
      } as TileDefinition,
      fitToContent,
      context: mockContext,
      queryReady: true,
      refreshCounter: 0,
      tileId: '1',
    },
    shallow: true,
    global: {
      plugins: [Kongponents],
      provide: {
        [INJECT_QUERY_PROVIDER]: mockQueryProvider,
      },
      stubs: {
        TileHeader: false,
        KTooltip: false,
      },
    },
  })

  it('falls back to the metric name when there is no chart title', () => {
    const wrapper = mountSingleValue()

    expect(wrapper.find('.title').text()).toBe('Request count')
  })

  it('uses the chart title when one is provided', () => {
    const wrapper = mountSingleValue('Total requests')

    expect(wrapper.find('.title').text()).toBe('Total requests')
  })

  it('uses the compact layout only when the row fits its content', () => {
    const fixed = mountSingleValue()

    expect(fixed.classes()).not.toContain('compact-single_value')
    expect(fixed.findComponent(SimpleChartRenderer).props('fitToContent')).toBe(false)

    const fitted = mountSingleValue(undefined, true)

    expect(fitted.classes()).toContain('compact-single_value')
    expect(fitted.findComponent(SimpleChartRenderer).props('fitToContent')).toBe(true)
  })
})

describe('<DashboardTile /> tile groups', () => {
  beforeEach(() => {
    setupPiniaTestStore()
  })

  const makeDefinition = (title: string, metric: string) => ({
    ...baseDefinition,
    chart: { type: 'timeseries_line', chart_title: title },
    query: { ...baseDefinition.query, metrics: [metric] },
  }) as TileDefinition

  const groupTiles = [
    { id: 'first', label: 'First tab', definition: makeDefinition('First chart', 'request_count') },
    { id: 'second', label: 'Second tab', definition: makeDefinition('Second chart', 'response_latency_p99') },
  ]

  const mountGroupedTile = (tiles?: typeof groupTiles) => mount(DashboardTile, {
    props: {
      definition: groupTiles[0].definition,
      groupTiles: tiles,
      context: mockContext,
      queryReady: true,
      refreshCounter: 0,
      tileId: 'first',
    },
    shallow: true,
    global: {
      plugins: [Kongponents],
      provide: {
        [INJECT_QUERY_PROVIDER]: mockQueryProvider,
      },
      stubs: {
        TileHeader: false,
        KBadge: false,
        KTooltip: false,
        KButton: false,
        KTabs: false,
        TimeseriesChartRenderer: false,
      },
    },
  })

  it('renders a tab per grouped tile and shows the first tile by default', () => {
    const wrapper = mountGroupedTile(groupTiles)

    expect(wrapper.findTestId('tile-group-tabs').exists()).toBe(true)
    expect(wrapper.text()).toContain('First tab')
    expect(wrapper.text()).toContain('Second tab')
    expect(wrapper.find('.title').text()).toBe('First chart')
  })

  it('switches the rendered tile when another tab is selected', async () => {
    const wrapper = mountGroupedTile(groupTiles)
    const renderer = wrapper.findComponent(TimeseriesChartRenderer)

    expect(renderer.props('query')).toMatchObject({ metrics: ['request_count'] })

    await wrapper.find('[data-testid="second-tab"] button').trigger('click')
    await flushPromises()

    expect(wrapper.find('.title').text()).toBe('Second chart')
    expect(wrapper.findComponent(TimeseriesChartRenderer).props('query')).toMatchObject({ metrics: ['response_latency_p99'] })
  })

  it('clears the previous member\'s data and remounts the renderer on tab switch', async () => {
    const wrapper = mountGroupedTile(groupTiles)

    wrapper.findComponent(TimeseriesChartRenderer).vm.$emit('chart-data', groupedMetricsResult)
    await nextTick()

    expect(wrapper.findTestId('metric-selector').exists()).toBe(true)
    const firstRenderer = wrapper.findComponent(TimeseriesChartRenderer).vm

    await wrapper.find('[data-testid="second-tab"] button').trigger('click')
    await flushPromises()

    expect(wrapper.findComponent(TimeseriesChartRenderer).vm).not.toBe(firstRenderer)
    expect(wrapper.findTestId('metric-selector').exists()).toBe(false)
    expect(wrapper.findComponent(TimeseriesChartRenderer).props('activeMetric')).toBeUndefined()
  })

  it('emits the selected member id when zooming', async () => {
    const wrapper = mountGroupedTile(groupTiles)
    const timeRange = { start: new Date('2026-01-01'), end: new Date('2026-01-02'), type: 'absolute' as const }

    wrapper.findComponent(TimeseriesChartRenderer).vm.$emit('zoom-time-range', timeRange)
    expect(wrapper.emitted('tile-time-range-zoom')?.[0]?.[0]).toMatchObject({ tileId: 'first' })

    await wrapper.find('[data-testid="second-tab"] button').trigger('click')
    await flushPromises()

    wrapper.findComponent(TimeseriesChartRenderer).vm.$emit('zoom-time-range', timeRange)
    expect(wrapper.emitted('tile-time-range-zoom')?.[1]?.[0]).toMatchObject({ tileId: 'second' })
  })

  it('does not render tabs when no group is provided', () => {
    expect(mountGroupedTile(undefined).findTestId('tile-group-tabs').exists()).toBe(false)
  })

  it('does not render tabs for a group with a single tile', () => {
    expect(mountGroupedTile([groupTiles[0]]).findTestId('tile-group-tabs').exists()).toBe(false)
  })
})
