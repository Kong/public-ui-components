import type { AnalyticsExploreRecord, DisplayBlob, ExploreAggregations, ExploreResultV4, GroupByResult, MetricUnit, QueryResponseMeta } from '@kong-ui-public/analytics-utilities'
import { describe, it, expect, vitest, beforeEach } from 'vitest'
import type { ComputedRef } from 'vue'
import { computed } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { useDatasourceConfigStore } from '@kong-ui-public/analytics-config-store'
import {
  KUI_STATUS_COLOR_100,
  KUI_STATUS_COLOR_200,
  KUI_STATUS_COLOR_300,
  KUI_STATUS_COLOR_400,
  KUI_STATUS_COLOR_500,
} from '@kong/design-tokens'
import useExploreResultToTimeDataset, { createZeroFilledTimeSeries } from './useExploreResultToTimeDatasets'
import { BORDER_WIDTH, NO_BORDER, defaultStatusCodeColors } from '../utils'
import { addHours } from 'date-fns'
import type { MockInstance } from 'vitest'

const START_FOR_DAILY_QUERY = new Date(1672560000000)
const END_FOR_DAILY_QUERY = new Date(1672646400000)

describe('useVitalsExploreDatasets', () => {
  let _consoleErrorSpy: MockInstance

  beforeEach(() => {
    vitest.restoreAllMocks()
    setActivePinia(createPinia())

    _consoleErrorSpy = vitest.spyOn(global.console, 'error').mockImplementation(() => vitest.fn())
  })

  it('can handle invalid step values', () => {
    const exploreResult: ComputedRef<ExploreResultV4> = computed(() => ({
      data: [],
      meta: {
        start: '2022-11-01T13:13:00.000Z',
        end: '2022-11-03T13:13:00.000Z',
        granularity_ms: 0,
        display: { route: { 'dimension-id': { name: 'dimension-name' } } },
        metric_names: ['request_count'],
        query_id: '',
        metric_units: { request_count: 'units' },
      },
    }))
    const result = useExploreResultToTimeDataset(
      { fill: false },
      exploreResult,
    )

    expect(result.value).toEqual({ datasets: [], labels: [] })
    expect(_consoleErrorSpy).toHaveBeenCalled()
  })

  it('can handle empty records', () => {
    const exploreResult: ComputedRef<ExploreResultV4> = computed(() => ({
      data: [],
      meta: {
        start: '2022-01-01T01:01:02.000Z',
        end: '2022-01-01T01:01:10.000Z',
        granularity_ms: 5000,
        display: { route: { 'dimension-id': { name: 'dimension-name' } } },
        metric_names: ['request_count'],
        query_id: '',
        metric_units: { request_count: 'units' },
      },
    }))

    const result = useExploreResultToTimeDataset(
      { fill: false },
      exploreResult,
    )

    expect(result.value).toEqual({ datasets: [], labels: [] })
  })

  it('fills in empty-start values', () => {
    const exploreResult: ComputedRef<ExploreResultV4> = computed(() => ({
      data: [
        {
          timestamp: '2022-01-01T01:01:07Z',
          event: {
            request_count: 1,
            route: 'id',
          },
        },
      ],
      meta: {
        start: '2022-01-01T01:01:02.000Z',
        end: '2022-01-01T01:01:12.000Z',
        granularity_ms: 5000,
        display: { route: { id: { name: 'label' } } },
        metric_names: ['request_count'],
        query_id: '',
        metric_units: { request_count: 'units' },
      },
    }))

    const result = useExploreResultToTimeDataset(
      { fill: false },
      exploreResult,
    )

    expect(result.value.datasets[0].data).toEqual(
      [
        {
          x: 1640998862000,
          y: 0,
        },
        {
          x: 1640998867000,
          y: 1,
        },
      ],
    )
  })

  it('shaves off late 0s', () => {
    const exploreResult: ComputedRef<ExploreResultV4> = computed(() => ({
      data: [
        {
          timestamp: '2022-01-01T01:01:02Z',
          event: {
            request_count: 1,
            route: 'id',
          },
        },
      ],
      meta: {
        start: '2022-01-01T01:01:02.000Z',
        end: '2022-01-01T01:01:12.000Z',
        granularity_ms: 5000,
        display: { route: { id: { name: 'label' } } },
        metric_names: ['request_count'],
        query_id: '',
        metric_units: { request_count: 'units' },
      },
    }))
    const result = useExploreResultToTimeDataset(
      { fill: false },
      exploreResult,
    )

    expect(result.value.datasets[0].data).toEqual(
      [
        {
          x: 1640998862000,
          y: 1,
        },
      ],
    )
  })

  it('keeps full data', () => {
    const exploreResult: ComputedRef<ExploreResultV4> = computed(() => ({
      data: [
        {
          timestamp: '2022-01-01T01:01:02Z',
          event: {
            request_count: 1,
            route: 'id',
          },
        },
        {
          timestamp: '2022-01-01T01:01:07Z',
          event: {
            request_count: 1,
            route: 'id',
          },
        },
      ],
      meta: {
        start: '2022-01-01T01:01:02.000Z',
        end: '2022-01-01T01:01:12.000Z',
        granularity_ms: 5000,
        display: { route: { id: { name: 'label' } } },
        metric_names: ['request_count'],
        query_id: '',
        metric_units: { request_count: 'units' },
      },
    }))
    const result = useExploreResultToTimeDataset(
      { fill: false },
      exploreResult,
    )

    expect(result.value.datasets[0].data).toEqual(
      [
        {
          x: 1640998862000,
          y: 1,
        },
        {
          x: 1640998867000,
          y: 1,
        },
      ],
    )

    expect(result.value.datasets[0].label).toEqual('label')
  })

  it('handles daily granularity and locking to localtime', () => {
    const exploreResult: ComputedRef<ExploreResultV4> = computed(() => ({
      data: [
        {
          timestamp: START_FOR_DAILY_QUERY.toISOString(),
          event: {
            request_count: 1,
            route: 'id',
          },
        },
        {
          timestamp: END_FOR_DAILY_QUERY.toISOString(),
          event: {
            request_count: 1,
            route: 'id',
          },
        },
      ],
      meta: {
        start: START_FOR_DAILY_QUERY.toISOString(),
        end: END_FOR_DAILY_QUERY.toISOString(),
        granularity_ms: 86400000,
        display: { route: { id: { name: 'label' } } },
        metric_names: ['request_count'],
        query_id: '',
        metric_units: { request_count: 'units' },
      },
    }))
    const result = useExploreResultToTimeDataset(
      { fill: false },
      exploreResult,
    )

    expect(result.value.datasets[0].data).toEqual(
      [
        {
          x: START_FOR_DAILY_QUERY.getTime(),
          y: 1,
        },
        {
          x: END_FOR_DAILY_QUERY.getTime(),
          y: 1,
        },
      ],
    )
  })

  it('keeps grouped metrics separate, preserving sparse, null and zero values', () => {
    const result = useExploreResultToTimeDataset({ fill: false }, computed<ExploreResultV4>(() => ({
      data: [
        { timestamp: '2026-09-09T15:00:00Z', event: { ai_gateway: 'empty', response_latency_average: 38.36, response_latency_p99: 341 } },
        { timestamp: '2026-09-09T16:00:00Z', event: { ai_gateway: 'empty', response_latency_average: 572.05, response_latency_p99: 10736 } },
        { timestamp: '2026-09-09T16:00:00Z', event: { ai_gateway: 'gateway-id', response_latency_average: null, response_latency_p99: 0 } },
        { timestamp: '2026-09-09T17:00:00Z', event: { ai_gateway: 'gateway-id', response_latency_average: 12.3456, response_latency_p99: 25 } },
      ],
      meta: {
        start: '2026-09-09T15:00:00Z', end: '2026-09-09T18:00:00Z', granularity_ms: 3600000,
        metric_names: ['response_latency_average', 'response_latency_p99'],
        metric_units: { response_latency_average: 'ms', response_latency_p99: 'ms' }, query_id: '',
        display: { ai_gateway: { 'gateway-id': { name: 'DP Mock AIGW' }, empty: { name: 'empty' } } },
      },
    })))

    expect(result.value.datasets).toHaveLength(4)
    const timestamps = ['15', '16', '17'].map(hour => Date.parse(`2026-09-09T${hour}:00:00Z`))
    for (const [metric, dimension, label, values] of [
      ['response_latency_average', 'empty', 'empty — Response latency (avg)', [38.36, 572.05, 0]],
      ['response_latency_p99', 'empty', 'empty — Response latency (p99)', [341, 10736, 0]],
      ['response_latency_average', 'DP Mock AIGW', 'DP Mock AIGW — Response latency (avg)', [0, 0, 12.346]],
      ['response_latency_p99', 'DP Mock AIGW', 'DP Mock AIGW — Response latency (p99)', [0, 0, 25]],
    ] as const) {
      const dataset = result.value.datasets.find(ds => ds.rawMetric === metric && ds.rawDimension === dimension)
      expect(dataset).toMatchObject({
        label,
        isSegmentEmpty: dimension === 'empty',
        data: values.map((y, index) => ({ x: timestamps[index], y })),
      })
    }
    const emptyDatasets = result.value.datasets.filter(ds => ds.isSegmentEmpty)
    // 'empty' dimension values always use the empty state color, regardless of metric
    expect(emptyDatasets[0].borderColor).toBe(emptyDatasets[1].borderColor)
    expect(emptyDatasets.find(ds => ds.rawMetric === 'response_latency_average')).toMatchObject({ borderDash: [] })
    expect(emptyDatasets.find(ds => ds.rawMetric === 'response_latency_p99')).toMatchObject({ borderDash: [4, 2] })
    expect(_consoleErrorSpy).not.toHaveBeenCalled()
  })

  describe('metric axis', () => {
    const multiMetricResult = (display: DisplayBlob = {}) => computed<ExploreResultV4>(() => ({
      data: [
        { timestamp: '2026-09-09T15:00:00Z', event: { status_code: '200', request_count: 10, response_latency_p99: 20 } },
      ],
      meta: {
        start: '2026-09-09T15:00:00Z', end: '2026-09-09T16:00:00Z', granularity_ms: 3600000,
        metric_names: ['request_count', 'response_latency_p99'],
        metric_units: { request_count: 'count', response_latency_p99: 'ms' }, query_id: '',
        display,
      },
    }))

    it('does not assign an axis by default', () => {
      const result = useExploreResultToTimeDataset({ fill: false }, multiMetricResult())

      result.value.datasets.forEach(ds => {
        expect(ds).not.toHaveProperty('yAxisID')
        expect(ds).not.toHaveProperty('unit')
      })
    })

    it('assigns right-axis metrics to y1 when metrics are the datasets', () => {
      const result = useExploreResultToTimeDataset(
        { fill: false, metricAxisMap: { request_count: 'left', response_latency_p99: 'right' } },
        multiMetricResult(),
      )

      expect(result.value.datasets.find(ds => ds.rawMetric === 'request_count')).not.toHaveProperty('yAxisID')
      expect(result.value.datasets.find(ds => ds.rawMetric === 'response_latency_p99')).toMatchObject({ yAxisID: 'y1' })
    })

    it('dashes right-axis series when metrics are the datasets', () => {
      const result = useExploreResultToTimeDataset(
        { fill: false, metricAxisMap: { response_latency_p99: 'right' } },
        multiMetricResult(),
      )

      expect(result.value.datasets.find(ds => ds.rawMetric === 'request_count')).not.toHaveProperty('borderDash')
      expect(result.value.datasets.find(ds => ds.rawMetric === 'response_latency_p99')).toMatchObject({ borderDash: [4, 2] })
    })

    it('carries each metric\'s unit when an axis map is given', () => {
      const result = useExploreResultToTimeDataset(
        { fill: false, metricAxisMap: { response_latency_p99: 'right' } },
        multiMetricResult(),
      )

      expect(result.value.datasets.find(ds => ds.rawMetric === 'request_count')).toMatchObject({ unit: 'count' })
      expect(result.value.datasets.find(ds => ds.rawMetric === 'response_latency_p99')).toMatchObject({ unit: 'ms' })
    })

    it('assigns every dimension of a right-axis metric to y1', () => {
      const result = useExploreResultToTimeDataset(
        { fill: false, metricAxisMap: { response_latency_p99: 'right' } },
        multiMetricResult({ status_code: { '200': { name: '200' } } }),
      )

      expect(result.value.datasets).toHaveLength(2)
      expect(result.value.datasets.find(ds => ds.rawMetric === 'request_count')).not.toHaveProperty('yAxisID')
      expect(result.value.datasets.find(ds => ds.rawMetric === 'response_latency_p99')).toMatchObject({ yAxisID: 'y1' })
    })
  })

  it('handles multi-metric/no dimension query', () => {
    const exploreResult: ComputedRef<ExploreResultV4> = computed(() => ({
      data: [
        {
          timestamp: START_FOR_DAILY_QUERY.toISOString(),
          event: {
            metric1: 1,
            metric2: 2,
          },
        } as GroupByResult,
        {
          timestamp: END_FOR_DAILY_QUERY.toISOString(),
          event: {
            metric1: 1,
            metric2: 2,
          },
        } as GroupByResult,
      ],
      meta: {
        start: START_FOR_DAILY_QUERY.toISOString(),
        end: END_FOR_DAILY_QUERY.toISOString(),
        granularity_ms: 86400000,
        metric_names: ['metric1', 'metric2'] as any as ExploreAggregations[],
        display: {},
        query_id: '',
        metric_units: { metric1: 'units' } as MetricUnit,
      } as QueryResponseMeta,
    }))
    const result = useExploreResultToTimeDataset(
      { fill: false },
      exploreResult,
    )

    expect(result.value.datasets[0].data).toEqual(
      [
        {
          x: START_FOR_DAILY_QUERY.getTime(),
          y: 1,
        },
        {
          x: END_FOR_DAILY_QUERY.getTime(),
          y: 1,
        },
      ],
    )
    expect(result.value.datasets[1].data).toEqual(
      [
        {
          x: START_FOR_DAILY_QUERY.getTime(),
          y: 2,
        },
        {
          x: END_FOR_DAILY_QUERY.getTime(),
          y: 2,
        },
      ],
    )

    expect(result.value.datasets[0].label).toEqual('metric1')
    expect(result.value.datasets[1].label).toEqual('metric2')
  })

  it('prefers datasource config labels over i18n translations', () => {
    const datasourceConfigStore = useDatasourceConfigStore()

    datasourceConfigStore.datasourceConfig = [{
      name: 'api_usage',
      showInUI: true,
      fields: [{
        name: 'metric1',
        label: 'Custom metric one',
        showInUI: true,
        aggregation: true,
        group: false,
      }],
      timeRangeOptions: [],
    }]

    datasourceConfigStore.datasourceConfigError = null

    const exploreResult: ComputedRef<ExploreResultV4> = computed(() => ({
      data: [
        {
          timestamp: START_FOR_DAILY_QUERY.toISOString(),
          event: {
            metric1: 1,
          },
        } as GroupByResult,
        {
          timestamp: END_FOR_DAILY_QUERY.toISOString(),
          event: {
            metric1: 2,
          },
        } as GroupByResult,
      ],
      meta: {
        start: START_FOR_DAILY_QUERY.toISOString(),
        end: END_FOR_DAILY_QUERY.toISOString(),
        granularity_ms: 86400000,
        metric_names: ['metric1'] as any as ExploreAggregations[],
        display: {},
        query_id: '',
        metric_units: { metric1: 'units' } as MetricUnit,
      } as QueryResponseMeta,
    }))
    const result = useExploreResultToTimeDataset({ fill: false }, exploreResult)

    expect(result.value.datasets[0].label).toEqual('Custom metric one')
  })

  it('Datasets sorted by total descending', () => {
    const exploreResult: ComputedRef<ExploreResultV4> = computed(() => ({
      data: [
        {
          timestamp: START_FOR_DAILY_QUERY.toISOString(),
          event: {
            metric1: 2,
            metric2: 1,
          },
        } as GroupByResult,
        {
          timestamp: END_FOR_DAILY_QUERY.toISOString(),
          event: {
            metric1: 2,
            metric2: 1,
          },
        } as GroupByResult,
      ],
      meta: {
        start: START_FOR_DAILY_QUERY.toISOString(),
        end: END_FOR_DAILY_QUERY.toISOString(),
        granularity_ms: 86400000,
        metric_names: ['metric1', 'metric2'] as any as ExploreAggregations[],
        display: {},
        query_id: '',
        metric_units: { metric1: 'units' } as MetricUnit,
      },
    }))
    const result = useExploreResultToTimeDataset(
      { fill: false },
      exploreResult,
    )

    expect(result.value.datasets[0].label).toEqual('metric2')
  })

  it('special sorting for status code', () => {
    const exploreResult: ComputedRef<ExploreResultV4> = computed(() => ({
      data: [
        {
          timestamp: START_FOR_DAILY_QUERY.toISOString(),
          event: {
            status_code: '200',
            metric1: 2,
          },
        } as GroupByResult,
        {
          timestamp: START_FOR_DAILY_QUERY.toISOString(),
          event: {
            status_code: '300',
            metric1: 1,
          },
        } as GroupByResult,
        {
          timestamp: END_FOR_DAILY_QUERY.toISOString(),
          event: {
            status_code: '200',
            metric1: 2,
          },
        } as GroupByResult,
        {
          timestamp: END_FOR_DAILY_QUERY.toISOString(),
          event: {
            status_code: '300',
            metric1: 1,
          },
        } as GroupByResult,
      ],
      meta: {
        start: START_FOR_DAILY_QUERY.toISOString(),
        end: END_FOR_DAILY_QUERY.toISOString(),
        granularity_ms: 86400000,
        metric_names: ['metric1'] as any as ExploreAggregations[],
        display: {
          status_code: {
            '200': {
              name: '200',
              deleted: false,
            },
            '300': {
              name: '300',
              deleted: false,
            },
          },
        },
        query_id: '',
        metric_units: { metric1: 'units' } as MetricUnit,
      },
    }))
    const result = useExploreResultToTimeDataset(
      { fill: false },
      exploreResult,
    )

    // 200 should come first, even though it has higher counts.
    expect(result.value.datasets[0].label).toEqual('200')
  })

  it('handle no dimension query', () => {
    const exploreResult: ComputedRef<ExploreResultV4> = computed(() => ({
      data: [
        {
          timestamp: START_FOR_DAILY_QUERY.toISOString(),
          event: {
            metric: 1,
          },
        } as GroupByResult,
        {
          timestamp: END_FOR_DAILY_QUERY.toISOString(),
          event: {
            metric: 2,
          },
        } as GroupByResult,
      ],
      meta: {
        start: START_FOR_DAILY_QUERY.toISOString(),
        end: END_FOR_DAILY_QUERY.toISOString(),
        granularity_ms: 86400000,
        metric_names: ['metric'] as any as ExploreAggregations[],
        query_id: '',
        metric_units: { metric: 'units' } as MetricUnit,
        display: {},
      },
    }))
    const result = useExploreResultToTimeDataset(
      { fill: false },
      exploreResult,
    )

    expect(result.value.datasets[0].data).toEqual(
      [
        {
          x: START_FOR_DAILY_QUERY.getTime(),
          y: 1,
        },
        {
          x: END_FOR_DAILY_QUERY.getTime(),
          y: 2,
        },
      ],
    )

    expect(result.value.datasets[0].label).toEqual('metric')
  })

  it('handles multiple metrics', () => {
    const exploreResult: ComputedRef<ExploreResultV4> = computed(() => ({
      data: [
        {
          timestamp: START_FOR_DAILY_QUERY.toISOString(),
          event: {
            metric1: 1,
            metric2: 2,
          },
        } as GroupByResult,
        {
          timestamp: END_FOR_DAILY_QUERY.toISOString(),
          event: {
            metric1: 3,
            metric2: 4,
          },
        } as GroupByResult,
      ],
      meta: {
        start: START_FOR_DAILY_QUERY.toISOString(),
        end: END_FOR_DAILY_QUERY.toISOString(),
        granularity_ms: 86400000,
        metric_names: [
          'metric1',
          'metric2',
        ] as any as ExploreAggregations[],
        query_id: '',
        metric_units: { metric1: 'units', metric2: 'units' } as MetricUnit,
        display: {},
      },
    }))
    const result = useExploreResultToTimeDataset(
      { fill: false },
      exploreResult,
    )

    expect(result.value.datasets).toEqual(
      [
        expect.objectContaining(
          {
            rawDimension: 'metric1',
            rawMetric: 'metric1',
            label: 'metric1',
            data: [
              {
                x: START_FOR_DAILY_QUERY.getTime(),
                y: 1,
              },
              {
                x: END_FOR_DAILY_QUERY.getTime(),
                y: 3,
              },
            ],
            total: 4,
            lineTension: 0,
            borderWidth: BORDER_WIDTH,
            pointBorderWidth: 1.2,
            borderJoinStyle: 'round',
            fill: false,
            isSegmentEmpty: false,
          },
        ),
        expect.objectContaining(
          {
            rawDimension: 'metric2',
            rawMetric: 'metric2',
            label: 'metric2',
            data: [
              {
                x: START_FOR_DAILY_QUERY.getTime(),
                y: 2,
              },
              {
                x: END_FOR_DAILY_QUERY.getTime(),
                y: 4,
              },
            ],
            total: 6,
            lineTension: 0,
            borderWidth: BORDER_WIDTH,
            pointBorderWidth: 1.2,
            borderJoinStyle: 'round',
            fill: false,
            isSegmentEmpty: false,
          },
        ),
      ],
    )

    expect(result.value.datasets[0].label).toEqual('metric1')
  })

  it('handles empty', () => {
    const exploreResult: ComputedRef<ExploreResultV4> = computed(() => ({
      data: [
        {
          timestamp: START_FOR_DAILY_QUERY.toISOString(),
          event: {
            consumer: 'id',
            request_count: 1,
          },
        } as GroupByResult,
        {
          timestamp: START_FOR_DAILY_QUERY.toISOString(),
          event: {
            consumer: 'empty',
            request_count: 2,
          },
        } as GroupByResult,
        {
          timestamp: END_FOR_DAILY_QUERY.toISOString(),
          event: {
            consumer: 'id',
            request_count: 3,
          },
        } as GroupByResult,
        {
          timestamp: END_FOR_DAILY_QUERY.toISOString(),
          event: {
            consumer: 'empty',
            request_count: 4,
          },
        } as GroupByResult,
      ],
      meta: {
        start: START_FOR_DAILY_QUERY.toISOString(),
        end: END_FOR_DAILY_QUERY.toISOString(),
        granularity_ms: 86400000,
        metric_names: [
          'request_count',
        ] as any as ExploreAggregations[],
        query_id: '',
        metric_units: { request_count: 'units' } as MetricUnit,
        display: {
          consumer: {
            empty: { name: 'emptyConsumer' },
            id: { name: 'ID' },
          },
        },
      },
    }))
    const result = useExploreResultToTimeDataset(
      { fill: false },
      exploreResult,
    )

    expect(result.value.datasets).toEqual(
      [
        expect.objectContaining(
          {
            rawDimension: 'ID',
            rawMetric: 'request_count',
            label: 'ID',
            data: [
              {
                x: START_FOR_DAILY_QUERY.getTime(),
                y: 1,
              },
              {
                x: END_FOR_DAILY_QUERY.getTime(),
                y: 3,
              },
            ],
            total: 4,
            lineTension: 0,
            borderWidth: BORDER_WIDTH,
            pointBorderWidth: 1.2,
            borderJoinStyle: 'round',
            fill: false,
            isSegmentEmpty: false,
          },
        ),
        expect.objectContaining(
          {
            rawDimension: 'emptyConsumer',
            rawMetric: 'request_count',
            label: 'emptyConsumer',
            data: [
              {
                x: START_FOR_DAILY_QUERY.getTime(),
                y: 2,
              },
              {
                x: END_FOR_DAILY_QUERY.getTime(),
                y: 4,
              },
            ],
            total: 6,
            lineTension: 0,
            borderWidth: BORDER_WIDTH,
            pointBorderWidth: 1.2,
            borderJoinStyle: 'round',
            fill: false,
            isSegmentEmpty: true,
          },
        ),
      ],
    )
  })

  it('borderWidth 0 when fill === true', () => {
    const exploreResult: ComputedRef<ExploreResultV4> = computed(() => ({
      data: [
        {
          timestamp: START_FOR_DAILY_QUERY.toISOString(),
          event: {
            metric1: 1,
          },
        } as GroupByResult,
        {
          timestamp: END_FOR_DAILY_QUERY.toISOString(),
          event: {
            metric1: 3,
          },
        } as GroupByResult,
      ],
      meta: {
        start: START_FOR_DAILY_QUERY.toISOString(),
        end: END_FOR_DAILY_QUERY.toISOString(),
        granularity_ms: 86400000,
        metric_names: [
          'metric1',
        ] as any as ExploreAggregations[],
        query_id: '',
        metric_units: { metric1: 'units', metric2: 'units' } as MetricUnit,
        display: {},
      },
    }))
    const result = useExploreResultToTimeDataset(
      { fill: true },
      exploreResult,
    )

    expect(result.value.datasets[0].borderWidth).toEqual(NO_BORDER)
  })

  it('borderWidth set when fill === false', () => {
    const exploreResult: ComputedRef<ExploreResultV4> = computed(() => ({
      data: [
        {
          timestamp: START_FOR_DAILY_QUERY.toISOString(),
          event: {
            metric1: 1,
          },
        } as GroupByResult,
        {
          timestamp: END_FOR_DAILY_QUERY.toISOString(),
          event: {
            metric1: 3,
          },
        } as GroupByResult,
      ],
      meta: {
        start: START_FOR_DAILY_QUERY.toISOString(),
        end: END_FOR_DAILY_QUERY.toISOString(),
        granularity_ms: 86400000,
        metric_names: [
          'metric1',
        ] as any as ExploreAggregations[],
        query_id: '',
        metric_units: { metric1: 'units' } as MetricUnit,
        display: {},
      },
    }))
    const result = useExploreResultToTimeDataset(
      { fill: false },
      exploreResult,
    )

    expect(result.value.datasets[0].borderWidth).toEqual(BORDER_WIDTH)
  })

  it('generates correct number of datapoints for time range and granularity', () => {
    const exploreResult: ComputedRef<ExploreResultV4> = computed(() => ({
      data: [
        {
          timestamp: addHours(START_FOR_DAILY_QUERY, 1).toISOString(),
          event: {
            metric: 1,
            dimension: 'id',
          },
        } as GroupByResult,
        {
          timestamp: addHours(START_FOR_DAILY_QUERY, 3).toISOString(),
          event: {
            metric: 2,
            dimension: 'id',
          },
        } as GroupByResult,
      ],
      meta: {
        start: START_FOR_DAILY_QUERY.toISOString(),
        end: addHours(START_FOR_DAILY_QUERY, 6).toISOString(),
        granularity_ms: 3600000,
        display: { dimension: { id: { name: 'label' } } } as DisplayBlob,
        metric_names: ['metric'] as any as ExploreAggregations[],
        query_id: '',
        metric_units: { metric: 'units' } as MetricUnit,
      },
    }))
    const result = useExploreResultToTimeDataset(
      { fill: false },
      exploreResult,
    )

    expect(result.value.datasets[0].data.length).toEqual(6)

    expect(result.value.datasets[0].data).toEqual(
      [
        {
          x: START_FOR_DAILY_QUERY.getTime(),
          y: 0,
        },
        {
          x: addHours(START_FOR_DAILY_QUERY, 1).getTime(),
          y: 1,
        },
        {
          x: addHours(START_FOR_DAILY_QUERY, 2).getTime(),
          y: 0,
        },
        {
          x: addHours(START_FOR_DAILY_QUERY, 3).getTime(),
          y: 2,
        },
        {
          x: addHours(START_FOR_DAILY_QUERY, 4).getTime(),
          y: 0,
        },
        {
          x: addHours(START_FOR_DAILY_QUERY, 5).getTime(),
          y: 0,
        },
      ],
    )
  })

  it('Correct status code colors', () => {
    const exploreResult: ComputedRef<ExploreResultV4> = computed(() => ({
      data: [
        {
          timestamp: START_FOR_DAILY_QUERY.toISOString(),
          event: {
            status_code: 100,
            metric1: 2,
          },
        } as GroupByResult,
        {
          timestamp: START_FOR_DAILY_QUERY.toISOString(),
          event: {
            status_code: 200,
            metric1: 2,
          },
        } as GroupByResult,
        {
          timestamp: START_FOR_DAILY_QUERY.toISOString(),
          event: {
            status_code: 300,
            metric1: 2,
          },
        } as GroupByResult,
        {
          timestamp: START_FOR_DAILY_QUERY.toISOString(),
          event: {
            status_code: 400,
            metric1: 2,
          },
        } as GroupByResult,
        {
          timestamp: START_FOR_DAILY_QUERY.toISOString(),
          event: {
            status_code: 500,
            metric1: 2,
          },
        } as GroupByResult,
        {
          timestamp: END_FOR_DAILY_QUERY.toISOString(),
          event: {
            status_code: 100,
            metric1: 2,
          },
        } as GroupByResult,
        {
          timestamp: END_FOR_DAILY_QUERY.toISOString(),
          event: {
            status_code: 200,
            metric1: 2,
          },
        } as GroupByResult,
        {
          timestamp: END_FOR_DAILY_QUERY.toISOString(),
          event: {
            status_code: 300,
            metric1: 2,
          },
        } as GroupByResult,
        {
          timestamp: END_FOR_DAILY_QUERY.toISOString(),
          event: {
            status_code: 400,
            metric1: 2,
          },
        } as GroupByResult,
        {
          timestamp: END_FOR_DAILY_QUERY.toISOString(),
          event: {
            status_code: 500,
            metric1: 2,
          },
        } as GroupByResult,
      ],
      meta: {
        start: START_FOR_DAILY_QUERY.toISOString(),
        end: END_FOR_DAILY_QUERY.toISOString(),
        granularity_ms: 86400000,
        metric_names: ['metric1'] as any as ExploreAggregations[],
        display: {
          status_code: {
            100: {
              name: '100',
              deleted: false,
            },
            200: {
              name: '200',
              deleted: false,
            },
            300: {
              name: '300',
              deleted: false,
            },
            400: {
              name: '400',
              deleted: false,
            },
            500: {
              name: '500',
              deleted: false,
            },
          },
        },
        query_id: '',
        metric_units: { metric: 'units' } as MetricUnit,
      },
    }))
    const result = useExploreResultToTimeDataset(
      { fill: false, colorPalette: defaultStatusCodeColors },
      exploreResult,
    )

    expect(result.value.datasets[0].backgroundColor).toEqual(KUI_STATUS_COLOR_100)
    expect(result.value.datasets[1].backgroundColor).toEqual(KUI_STATUS_COLOR_200)
    expect(result.value.datasets[2].backgroundColor).toEqual(KUI_STATUS_COLOR_300)
    expect(result.value.datasets[3].backgroundColor).toEqual(KUI_STATUS_COLOR_400)
    expect(result.value.datasets[4].backgroundColor).toEqual(KUI_STATUS_COLOR_500)
  })

  it('maps country_code values to full country names via getCountryName', () => {
    const exploreResult: ComputedRef<ExploreResultV4> = computed(() => ({
      data: [
        {
          timestamp: START_FOR_DAILY_QUERY.toISOString(),
          event: { country_code: 'US', request_count: 10 },
        },
        {
          timestamp: START_FOR_DAILY_QUERY.toISOString(),
          event: { country_code: 'DE', request_count: 7 },
        },
      ] as AnalyticsExploreRecord[],
      meta: {
        start: START_FOR_DAILY_QUERY.toISOString(),
        end: END_FOR_DAILY_QUERY.toISOString(),
        granularity_ms: 86400000,
        metric_names: ['request_count'],
        display: {
          country_code: {
            US: { name: 'US' },
            DE: { name: 'DE' },
          },
        } as DisplayBlob,
        query_id: 'test-country',
        metric_units: { request_count: 'count' },
        truncated: false,
        limit: 1000,
      } as QueryResponseMeta,
    }))

    const result = useExploreResultToTimeDataset(
      { fill: false, colorPalette: defaultStatusCodeColors },
      exploreResult,
    )

    const us = result.value.datasets.find(d => d.rawDimension === 'United States')
    const de = result.value.datasets.find(d => d.rawDimension === 'Germany')

    expect(us).toBeTruthy()
    expect(de).toBeTruthy()

    expect(Number(us.total)).toBe(10)
    expect(Number(de.total)).toBe(7)

    expect(us.data.some(p => Number((p as { x: number, y: number }).y) === 10)).toBe(true)
    expect(de.data.some(p => Number((p as { x: number, y: number }).y) === 7)).toBe(true)
  })
})

describe('createZeroFilledTimeSeries', () => {
  const HOUR = 60 * 60 * 1000
  const START = Date.UTC(2024, 0, 1)
  const END = START + 24 * HOUR

  const recordsAt = (count: number, latestMs: number): AnalyticsExploreRecord[] => {
    // Only 24 distinct timestamps are ever used, so format them once instead of
    // calling `new Date().toISOString()` for every record. For large counts that
    // formatting was ~80% of the cost of building the fixture.
    const timestamps = Array.from({ length: 24 }, (_, hour) => new Date(latestMs - hour * HOUR).toISOString())

    return Array.from({ length: count }, (_, i) => ({
      timestamp: timestamps[i % 24],
      event: {},
    }))
  }

  // The fixture is CPU-bound. CI runs the unit tests of every changed package in parallel
  // (`pnpm --parallel`), so on a busy runner this takes several times longer than locally;
  // the generous timeout keeps it from flaking on the default 5s limit.
  it('handles more records than fit in a single function call', { timeout: 30_000 }, () => {
    // 300k records: more than a spread into Math.max() can pass as arguments
    const series = createZeroFilledTimeSeries(START, END, HOUR, 0, recordsAt(300_000, END - HOUR))

    expect(series).toHaveLength(24)
    expect(series[23]).toBe(END - HOUR)
    // ~200 ms alone, but over the default 5 s when CI runs the unit tests of every package at once
  }, 30_000)

  it('extends the series to a record later than the requested end', () => {
    const series = createZeroFilledTimeSeries(START, END, HOUR, 0, recordsAt(1, END + 6 * HOUR))

    expect(series.at(-1)).toBe(END + 6 * HOUR)
  })

  it('ends at the requested end when there are no records', () => {
    expect(createZeroFilledTimeSeries(START, END, HOUR, 0, [])).toHaveLength(24)
  })
})
