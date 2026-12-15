import { beforeEach, describe, it, expect, vi } from 'vitest'
import { defineComponent, h, provide } from 'vue'
import { mount } from '@vue/test-utils'
import Ajv from 'ajv'
import { dashboardConfigSchema, type DashboardConfig } from '@kong-ui-public/analytics-utilities'
import DashboardRenderer from './DashboardRenderer.vue'
import { INJECT_QUERY_PROVIDER, INJECT_DASHBOARD_COORDINATOR } from '../constants'
import { setupPiniaTestStore } from '../stores/tests/setupPiniaTestStore'

vi.mock('vue', async (importActual) => {
  const actual = await importActual()
  const provide = vi.fn()
  provide.mockImplementation((actual as any).provide)

  return {
    // @ts-ignore this is how we mock this
    ...actual,
    default: actual,
    provide,
  }
})

const createGridLayoutStub = vi.hoisted(() => (name: string) => {
  return {
    name,
    props: {
      tiles: {
        type: Array,
        required: true,
      },
    },
    template: '<div><slot v-for="tile in tiles" name="tile" :tile="tile" /></div>',
  }
})

vi.mock('./layout/DraggableGridLayout.vue', () => ({
  default: createGridLayoutStub('DraggableGridLayout'),
}))

vi.mock('./DashboardTile.vue', () => ({
  default: defineComponent({
    name: 'DashboardTile',
    props: {
      definition: {
        type: Object,
        required: true,
      },
      tileId: {
        type: [String, Number],
        required: true,
      },
      tileType: {
        type: String,
        required: true,
      },
    },
    emits: ['duplicate-tile', 'tile-loaded'],
    setup(props, { emit }) {
      return () => h('button', {
        'data-testid': `duplicate-dashboard-tile-${props.tileId}`,
        'data-tile-type': props.tileType,
        onClick: () => emit('duplicate-tile', props.definition),
      }, 'Duplicate')
    },
  }),
}))

vi.mock('./MarkdownTile.vue', () => ({
  default: defineComponent({
    name: 'MarkdownTile',
    props: {
      definition: {
        type: Object,
        required: true,
      },
      tileId: {
        type: [String, Number],
        required: true,
      },
    },
    emits: ['duplicate-tile', 'remove-tile'],
    setup(props, { emit }) {
      return () => h('button', {
        'data-testid': `duplicate-markdown-tile-${props.tileId}`,
        onClick: () => emit('duplicate-tile'),
      }, props.definition.content)
    },
  }),
}))

const ajv = new Ajv({ allowUnionTypes: true })
const validate = ajv.compile(dashboardConfigSchema)

describe('Dashboard schemas', () => {
  it('successfully validates bar chart schemas', () => {
    const definition: any = {
      tiles: [
        {
          type: 'chart',
          definition: {
            chart: {
              type: 'horizontal_bar',
            },
            query: {
              datasource: 'basic',
            },
          },
          layout: {
            position: {
              col: 1,
              row: 1,
            },
            size: {
              cols: 1,
              rows: 1,
            },
          },
        },
      ],
    }

    expect(validate(definition)).toBe(true)
  })

  it('successfully validates gauge chart schemas', () => {
    const definition: any = {
      tiles: [
        {
          type: 'chart',
          definition: {
            chart: {
              type: 'gauge',
              metric_display: 'full',
              reverse_dataset: true,
              numerator: 0,
            },
            query: {
              datasource: 'basic',
            },
          },
          layout: {
            position: {
              col: 1,
              row: 1,
            },
            size: {
              cols: 1,
              rows: 1,
            },
          },
        },
      ],
    }

    expect(validate(definition)).toBe(true)
  })

  it('rejects bad gauge chart schemas', () => {
    const definition1: any = {
      tiles: [
        {
          type: 'chart',
          chart: {
            type: 'gauge',
            blah: 'arrgh',
          },
          query: {},
        },
      ],
    }

    expect(validate(definition1)).toBe(false)

    const definition2: any = {
      tiles: [
        {
          chart: {
            type: 'gauge',
            metricDisplay: 'arrgh',
          },
          query: {},
        },
      ],
    }

    expect(validate(definition2)).toBe(false)

    // Note: Error messages aren't great right now because FromSchema doesn't understand
    // the `discriminator` field, and AJV has limited support for it.
  })

  it('accepts a config mixing a chart tile and a slottable tile', () => {
    const definition: any = {
      tiles: [
        {
          type: 'chart',
          definition: {
            chart: {
              type: 'horizontal_bar',
            },
            query: {
              datasource: 'basic',
            },
          },
          layout: {
            position: {
              col: 0,
              row: 0,
            },
            size: {
              cols: 1,
              rows: 1,
            },
          },
        },
        {
          id: 'my-slot',
          type: 'slottable',
          layout: {
            position: {
              col: 1,
              row: 0,
            },
            size: {
              cols: 1,
              rows: 1,
            },
          },
        },
      ],
    }

    expect(validate(definition)).toBe(true)
  })
})

describe('Slottable tiles', () => {
  const mountDashboardRenderer = (model: DashboardConfig, slots: Record<string, string>) => {
    return mount(DashboardRenderer, {
      props: {
        context: {},
        modelValue: model,
      },
      slots,
      global: {
        provide: {
          [INJECT_QUERY_PROVIDER]: {
            configFn: vi.fn().mockResolvedValue({ analytics: { percentiles: true } }),
            datasourceConfigFn: vi.fn().mockResolvedValue([]),
            evaluateFeatureFlagFn: vi.fn(),
            queryFn: vi.fn(),
          },
        },
        stubs: {
          KAlert: true,
        },
      },
    })
  }

  it('mounts slottable tiles to the named slot with tile.id', () => {
    setupPiniaTestStore()

    const model: DashboardConfig = {
      tiles: [
        {
          id: 'my-slot',
          type: 'slottable',
          layout: {
            position: { col: 0, row: 0 },
            size: { cols: 1, rows: 1 },
          },
        },
      ],
    }

    const wrapper = mountDashboardRenderer(model, {
      'my-slot': '<span data-testid="slot-content">hi</span>',
    })

    expect(wrapper.find('[data-testid="slot-content"]').exists()).toBe(true)
    expect(wrapper.findComponent({ name: 'DashboardTile' }).exists()).toBe(false)
  })

  it('mounts legacy slottable tiles with definition.chart.id', () => {
    setupPiniaTestStore()

    const model: DashboardConfig = {
      tiles: [
        {
          id: 'outer-id',
          type: 'chart',
          definition: {
            chart: {
              type: 'slottable',
              id: 'legacy-slot',
            },
            query: {
              datasource: 'basic',
            },
          },
          layout: {
            position: { col: 0, row: 0 },
            size: { cols: 1, rows: 1 },
          },
        },
      ],
    }

    const wrapper = mountDashboardRenderer(model, {
      'legacy-slot': '<span data-testid="slot-content">hi</span>',
    })

    expect(wrapper.find('[data-testid="slot-content"]').exists()).toBe(true)
    expect(wrapper.findComponent({ name: 'DashboardTile' }).exists()).toBe(false)
  })

  it('excludes both slottable shapes from the loaded emit count', async () => {
    setupPiniaTestStore()

    const model: DashboardConfig = {
      tiles: [
        {
          id: 'chart-1',
          type: 'chart',
          definition: {
            chart: {
              type: 'horizontal_bar',
            },
            query: {
              datasource: 'basic',
            },
          },
          layout: {
            position: { col: 0, row: 0 },
            size: { cols: 1, rows: 1 },
          },
        },
        {
          id: 'my-slot',
          type: 'slottable',
          layout: {
            position: { col: 1, row: 0 },
            size: { cols: 1, rows: 1 },
          },
        },
      ],
    }

    const wrapper = mountDashboardRenderer(model, {})

    const dashboardTiles = wrapper.findAllComponents({ name: 'DashboardTile' })
    expect(dashboardTiles).toHaveLength(1)

    await dashboardTiles[0].vm.$emit('tile-loaded')

    expect(wrapper.emitted('tiles-loaded')).toEqual([[true]])
  })
})

describe('<DashboardRenderer /> table tiles', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it.each([
    ['provides', true],
    ['does not provide', false],
    ['does not provide', undefined],
  ])('%s a coordinator when the context includes `tileCoordination: %s`', (_title, withTileCoord) => {
    const model: DashboardConfig = {
      tiles: [],
    }

    expect(provide).toHaveBeenCalledTimes(0)

    mount(DashboardRenderer, {
      props: {
        context: {
          filters: [],
          disableCoordination: !withTileCoord,
        },
        modelValue: model,
      },
      global: {
        provide: {
          [INJECT_QUERY_PROVIDER]: {
            configFn: vi.fn().mockResolvedValue({ analytics: { percentiles: true } }),
            datasourceConfigFn: vi.fn().mockResolvedValue([]),
            evaluateFeatureFlagFn: vi.fn(),
            queryFn: vi.fn(),
          },
        },
        stubs: {
          KAlert: true,
        },
      },
    })

    if (withTileCoord) {
      expect(provide).toHaveBeenCalledWith(INJECT_DASHBOARD_COORDINATOR, expect.objectContaining({}))
    } else {
      expect(provide).not.toHaveBeenCalledWith(INJECT_DASHBOARD_COORDINATOR, expect.objectContaining({}))
    }
  })

  it('preserves table chart shape when duplicating', async () => {
    setupPiniaTestStore()

    const model: DashboardConfig = {
      tiles: [
        {
          id: 'table-1',
          type: 'chart',
          definition: {
            chart: {
              type: 'table',
              chart_title: 'Routes',
            },
            query: {
              datasource: 'platform',
              entity: 'route',
              columns: ['route'],
            },
          },
          layout: {
            position: {
              col: 0,
              row: 0,
            },
            size: {
              cols: 2,
              rows: 2,
            },
          },
        },
      ],
    }

    const wrapper = mount(DashboardRenderer, {
      props: {
        context: {},
        modelValue: model,
      },
      global: {
        provide: {
          [INJECT_QUERY_PROVIDER]: {
            configFn: vi.fn().mockResolvedValue({ analytics: { percentiles: true } }),
            datasourceConfigFn: vi.fn().mockResolvedValue([]),
            evaluateFeatureFlagFn: vi.fn(),
            queryFn: vi.fn(),
          },
        },
        stubs: {
          KAlert: true,
        },
      },
    })

    await wrapper.getTestId('duplicate-dashboard-tile-table-1').trigger('click')

    expect(model.tiles).toHaveLength(2)
    expect(model.tiles[1].type).toBe('chart')
    expect(model.tiles[1].definition.chart).toEqual({
      type: 'table',
      chart_title: 'Copy of Routes',
    })
    expect(model.tiles[1].definition.query).toMatchObject({
      datasource: 'platform',
      entity: 'route',
      columns: ['route'],
    })
  })
})

describe('Markdown tiles', () => {
  const markdownTile = {
    id: 'notes',
    type: 'markdown' as const,
    definition: {
      content: '## Notes',
    },
    layout: {
      position: { col: 0, row: 0 },
      size: { cols: 2, rows: 1 },
    },
  }

  const chartTile = {
    id: 'chart-1',
    type: 'chart' as const,
    definition: {
      chart: {
        type: 'horizontal_bar' as const,
      },
      query: {
        datasource: 'basic' as const,
      },
    },
    layout: {
      position: { col: 0, row: 1 },
      size: { cols: 1, rows: 1 },
    },
  }

  const mountDashboardRenderer = (model: DashboardConfig) => {
    return mount(DashboardRenderer, {
      props: {
        context: {},
        modelValue: model,
      },
      global: {
        provide: {
          [INJECT_QUERY_PROVIDER]: {
            configFn: vi.fn().mockResolvedValue({ analytics: { percentiles: true } }),
            datasourceConfigFn: vi.fn().mockResolvedValue([]),
            evaluateFeatureFlagFn: vi.fn(),
            queryFn: vi.fn(),
          },
        },
        stubs: {
          KAlert: true,
        },
      },
    })
  }

  it('accepts a config mixing a chart tile and a markdown tile', () => {
    expect(validate({ tiles: [chartTile, markdownTile] })).toBe(true)
  })

  it('renders markdown tiles with MarkdownTile instead of DashboardTile', () => {
    setupPiniaTestStore()

    const wrapper = mountDashboardRenderer({ tiles: [markdownTile] })

    const markdownTiles = wrapper.findAllComponents({ name: 'MarkdownTile' })
    expect(markdownTiles).toHaveLength(1)
    expect(markdownTiles[0].props('definition')).toEqual({ content: '## Notes' })
    expect(markdownTiles[0].props('tileId')).toBe('notes')
    expect(wrapper.findComponent({ name: 'DashboardTile' }).exists()).toBe(false)
  })

  it('excludes markdown tiles from the loaded emit count', async () => {
    setupPiniaTestStore()

    const wrapper = mountDashboardRenderer({ tiles: [markdownTile, chartTile] })

    const dashboardTiles = wrapper.findAllComponents({ name: 'DashboardTile' })
    expect(dashboardTiles).toHaveLength(1)

    await dashboardTiles[0].vm.$emit('tile-loaded')

    expect(wrapper.emitted('tiles-loaded')).toEqual([[true]])
  })

  it('duplicates a markdown tile with its content', async () => {
    setupPiniaTestStore()
    vi.spyOn(crypto, 'randomUUID').mockReturnValue('00000000-0000-0000-0000-000000000001')

    const model: DashboardConfig = { tiles: [markdownTile] }
    const wrapper = mountDashboardRenderer(model)

    await wrapper.find('[data-testid="duplicate-markdown-tile-notes"]').trigger('click')

    expect(model.tiles).toHaveLength(2)
    expect(model.tiles[1]).toEqual({
      id: '00000000-0000-0000-0000-000000000001',
      type: 'markdown',
      definition: { content: '## Notes' },
      layout: {
        position: { col: 0, row: 0 },
        size: { cols: 2, rows: 1 },
      },
    })

    vi.restoreAllMocks()
  })
})
