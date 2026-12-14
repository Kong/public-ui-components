import SingleValue from './SingleValue.vue'
import { INJECT_QUERY_PROVIDER } from '../../constants'
import { createPinia, setActivePinia } from 'pinia'
import type { DatasourceConfig } from '@kong-ui-public/analytics-utilities'

const buildExploreResult = ({
  previous = 10,
  current = 100,
  metricName = 'request_per_minute',
  metricUnit = 'count/minute',
}: {
  previous?: number
  current?: number
  metricName?: string
  metricUnit?: string
} = {}) => ({
  data: [
    {
      timestamp: '2023-05-30T13:09:00.987Z',
      event: {
        [metricName]: previous,
      },
    },
    {
      timestamp: '2023-05-30T14:09:00.987Z',
      event: {
        [metricName]: current,
      },
    },
  ],
  meta: {
    start: '2023-05-30T13:09:00.987Z',
    end: '2023-05-30T19:09:00.987Z',
    query_id: 'trend-test',
    metric_names: [metricName],
    metric_units: {
      [metricName]: metricUnit,
    },
    granularity_ms: 3600000,
    truncated: false,
    limit: 10,
  },
})

// Chrome 158+ computes `flex-start`/`flex-end` as `flow-start`/`flow-end`
const FLEX_START = /^(flex|flow)-start$/
const FLEX_END = /^(flex|flow)-end$/

describe('<SingleValue />', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('left-aligns the value and trend by default and responds to alignment changes', () => {
    cy.mount(SingleValue, {
      props: {
        data: buildExploreResult(),
        showTrend: true,
      },
    }).then(({ wrapper }) => {
      cy.getTestId('single-value-parent').should('have.css', 'justify-content').and('match', FLEX_START)
      cy.get('.single-value-metric').should('have.css', 'align-items').and('match', FLEX_START)
      cy.get('.single-value-trend').should('have.css', 'justify-content').and('match', FLEX_START)

      cy.then(() => wrapper.setProps({ alignX: 'right' }))
      cy.getTestId('single-value-parent').should('have.css', 'justify-content').and('match', FLEX_END)
      cy.get('.single-value-metric').should('have.css', 'align-items').and('match', FLEX_END)
      cy.get('.single-value-trend').should('have.css', 'justify-content').and('match', FLEX_END)

      cy.then(() => wrapper.setProps({ alignX: 'center', showTrend: false }))
      cy.getTestId('single-value-parent').should('have.css', 'justify-content', 'center')
      cy.get('.single-value-metric').should('have.css', 'align-items', 'center')
      cy.getTestId('single-value-trend').should('not.exist')
    })
  })

  it('renders the value from the first bucket when trend is disabled', () => {
    const exploreResult = buildExploreResult({ previous: 100, current: 250 })

    cy.mount(SingleValue, {
      props: {
        data: exploreResult,
        showTrend: false,
      },
    })

    const expected = parseFloat(
      exploreResult.data[0].event.request_per_minute.toFixed(2),
    )

    cy.getTestId('single-value-chart')
      .should('be.visible')
      .contains(expected)

    cy.getTestId('single-value-trend').should('not.exist')
  })

  it('uses the second bucket as the current value and shows trend when trend is enabled', () => {
    const exploreResult = buildExploreResult({ previous: 100, current: 250 })

    cy.mount(SingleValue, {
      props: {
        data: exploreResult,
        showTrend: true,
      },
    })

    const expected = parseFloat(
      exploreResult.data[1].event.request_per_minute.toFixed(2),
    )

    cy.getTestId('single-value-chart')
      .should('be.visible')
      .contains(expected)

    cy.getTestId('single-value-trend').should('be.visible')
  })

  it('when showing trend and only have a current result, displays that value and show indeterminate change', () => {
    const exploreResult = buildExploreResult({ previous: 100, current: 250 })
    const resultOneValue = {
      ...exploreResult,
      data: [
        exploreResult.data[1], // the current data
      ],
    }

    cy.mount(SingleValue, {
      props: {
        data: resultOneValue,
        showTrend: true,
      },
    })

    const expected = parseFloat(
      exploreResult.data[1].event.request_per_minute.toFixed(2),
    )

    cy.getTestId('single-value-chart')
      .should('be.visible')
      .contains(expected)

    cy.getTestId('single-value-trend').should('be.visible')
    cy.get('.trend-change').should('have.class', 'neutral').and('have.text', 'Not available')
    cy.get('.trend-change .indeterminate-small-icon').should('exist')
  })

  it('when showing trend and only have a previous result, display - and show -100% change', () => {
    const exploreResult = buildExploreResult({ previous: 100, current: 250 })
    const resultOneValue = {
      ...exploreResult,
      data: [
        exploreResult.data[0], // the previous data
      ],
    }

    cy.mount(SingleValue, {
      props: {
        data: resultOneValue,
        showTrend: true,
      },
    })

    cy.getTestId('single-value-chart')
      .should('be.visible')
      .contains('-')

    cy.getTestId('single-value-trend').should('be.visible')
    cy.get('.trend-change').should('have.class', 'negative').and('have.text', '100.00%')
    cy.get('.trend-change .trend-down-icon').should('exist')
  })

  it('treats a non-numeric value as empty and shows the error state', () => {
    const exploreResult = buildExploreResult({ previous: 100, current: 250 })
    // @ts-expect-error - this is intentionally invalid for the test
    exploreResult.data[0].event.request_per_minute = 'not a number'

    cy.mount(SingleValue, {
      props: {
        data: exploreResult,
      },
    })

    cy.getTestId('single-value-chart').should('not.exist')
    cy.getTestId('single-value-error').should('be.visible')
  })

  it('shows the error state when no metric name is provided', () => {
    const exploreResult = buildExploreResult({ previous: 100, current: 250 })
    exploreResult.meta.metric_names = []

    cy.mount(SingleValue, {
      props: {
        data: exploreResult,
      },
    })

    cy.getTestId('single-value-chart').should('not.exist')
    cy.getTestId('single-value-error').should('be.visible')
  })

  it('maps leftAlign and alignX props to container alignment class', () => {
    const exploreResult = buildExploreResult({ previous: 100, current: 250 })

    // leftAlign takes precedence
    cy.mount(SingleValue, {
      props: {
        data: exploreResult,
        leftAlign: true,
        alignX: 'right',
      },
    })

    cy.getTestId('single-value-parent')
      .should('have.class', 'align-left')

    // alignX is used when leftAlign is false
    cy.mount(SingleValue, {
      props: {
        data: exploreResult,
        leftAlign: false,
        alignX: 'center',
      },
    })

    cy.getTestId('single-value-parent')
      .should('have.class', 'align-center')
  })

  const tileCases = [
    { width: 240, metricName: 'request_count', metricUnit: 'count', current: 8412 },
    { width: 240, metricName: 'response_latency_p95', metricUnit: 'ms', current: 35.4 },
    { width: 240, metricName: 'ai_cost', metricUnit: 'usd', current: 127.25 },
    { width: 480, metricName: 'request_count', metricUnit: 'count', current: 8412 },
    { width: 480, metricName: 'response_latency_p95', metricUnit: 'ms', current: 35.4 },
    { width: 480, metricName: 'ai_cost', metricUnit: 'usd', current: 127.25 },
  ]

  tileCases.forEach(({ width, ...sample }) => {
    it(`keeps ${sample.metricUnit} values and trends within a ${width}px tile`, () => {
      cy.mount(SingleValue, {
        props: { data: buildExploreResult(sample), showTrend: true },
        attrs: { style: { width: `${width}px` } },
      })

      cy.getTestId('single-value-parent').should(($parent) => {
        const parent = $parent[0]
        expect(parent.scrollWidth).to.be.at.most(parent.clientWidth)
      })
      cy.getTestId('single-value-chart').should('be.visible')
      cy.getTestId('single-value-trend').should('be.visible')
    })
  })

  it('applies positive/negative classes based on increaseIsBad', () => {
    const exploreResult = buildExploreResult({ previous: 100, current: 250 })

    // increase is good (default): green color, arrow still points up
    cy.mount(SingleValue, {
      props: {
        data: exploreResult,
        showTrend: true,
        increaseIsBad: false,
      },
    })

    cy.get('.trend-change').should('have.class', 'positive')
    cy.get('.trend-change .trend-up-icon').should('exist')

    // increase is bad: red color, but arrow should still point up
    cy.mount(SingleValue, {
      props: {
        data: exploreResult,
        showTrend: true,
        increaseIsBad: true,
      },
    })

    cy.get('.trend-change').should('have.class', 'negative')
    cy.get('.trend-change .trend-up-icon').should('exist')
  })

  it('renders value and unit on the same horizontal line', () => {
    const exploreResult = buildExploreResult({ previous: 100, current: 250 })

    cy.mount(SingleValue, {
      props: {
        data: exploreResult,
        showTrend: false,
      },
    })

    const getBaseline = (el: HTMLElement) => {
      const range = document.createRange()
      range.selectNodeContents(el)
      const rects = range.getClientRects()
      return rects[rects.length - 1].bottom
    }

    // Verify value and unit appear horizontally, not stacked vertically
    cy.get('.single-value').then($value => {
      cy.get('.single-value-unit').then($unit => {
        const valueRect = $value[0].getBoundingClientRect()
        const unitRect = $unit[0].getBoundingClientRect()

        const valueBaseline = getBaseline($value[0])
        const unitBaseline = getBaseline($unit[0])

        // Unit should start after the value horizontally, not below it
        expect(unitRect.left).to.be.greaterThan(valueRect.left)

        // Baselines of selections are sometimes as different as 3 pixels. This
        // doesn't mean the text isn't aligned, it just means there are rendering
        // differences depending on the relative font sizes and glyphs used.
        expect(Math.abs(valueBaseline - unitBaseline)).to.be.lessThan(3)
      })
    })
  })

  it('renders expected unit for request_per_minute', () => {
    const exploreResult = buildExploreResult({ metricName: 'request_per_minute', metricUnit: 'count/minute' })
    cy.mount(SingleValue, { props: { data: exploreResult, showTrend: false } })
    cy.get('.single-value-unit').should('have.html', ' &nbsp;rpm')
  })

  it('renders expected unit for total_tokens_per_minute', () => {
    const exploreResult = buildExploreResult({ metricName: 'total_tokens_per_minute', metricUnit: 'tokens/minute' })
    cy.mount(SingleValue, { props: { data: exploreResult, showTrend: false } })
    cy.get('.single-value-unit').should('have.html', ' &nbsp;tpm')
  })

  it('renders expected unit for _latency_ measures', () => {
    const exploreResult = buildExploreResult({ metricName: 'response_latency_avg', metricUnit: 'ms' })
    cy.mount(SingleValue, { props: { data: exploreResult, showTrend: false } })
    cy.get('.single-value-unit').should('have.html', ' &nbsp;ms')
  })

  it('renders expected unit for error_rate measure', () => {
    const exploreResult = buildExploreResult({ metricName: 'error_rate', metricUnit: '%' })
    cy.mount(SingleValue, { props: { data: exploreResult, showTrend: false } })
    cy.get('.single-value-unit').should('have.html', ' &nbsp;%')
  })

  it('renders no unit when backend returns unexpected result', () => {
    const exploreResult = buildExploreResult({ metricName: 'error_rate', metricUnit: 'percent' })
    cy.mount(SingleValue, { props: { data: exploreResult, showTrend: false } })
    cy.get('.single-value-unit').should('not.exist')
  })

  it('renders no unit when the unit is something unique', () => {
    const exploreResult = buildExploreResult({ metricName: 'foo_bar_baz', metricUnit: 'foo' })
    cy.mount(SingleValue, { props: { data: exploreResult, showTrend: false } })
    cy.get('.single-value-unit').should('not.exist')
  })

  it('formats small usd values with a currency symbol and no separate unit label', () => {
    const exploreResult = buildExploreResult({ metricName: 'cost', metricUnit: 'usd', previous: 0.00412, current: 0.001 })
    cy.mount(SingleValue, { props: { data: exploreResult, showTrend: false } })
    cy.getTestId('single-value-chart').should('contain.text', '$0.00412')
    cy.get('.single-value-unit').should('not.exist')
  })

  it('formats standard usd values with a currency symbol and no separate unit label', () => {
    const exploreResult = buildExploreResult({ metricName: 'cost', metricUnit: 'usd', previous: 12.34, current: 5.00 })
    cy.mount(SingleValue, { props: { data: exploreResult, showTrend: false } })
    cy.getTestId('single-value-chart').should('contain.text', '$12.34')
    cy.get('.single-value-unit').should('not.exist')
  })

  it('formats bytes values when metric_units is bytes', () => {
    const exploreResult = buildExploreResult({ metricName: 'response_size_average', metricUnit: 'bytes', previous: 1500000, current: 1500000 })
    cy.mount(SingleValue, { props: { data: exploreResult, showTrend: false } })
    cy.getTestId('single-value-chart').should('contain.text', 'MB')
    cy.get('.single-value-unit').should('not.exist')
  })

  it('renders a non-empty trend range when trend is enabled', () => {
    const exploreResultWithMeta = {
      data: [
        {
          timestamp: '2023-05-30T13:00:00.000Z',
          event: {
            TotalRequests: 100,
          },
        },
        {
          timestamp: '2023-05-31T13:00:00.000Z',
          event: {
            TotalRequests: 200,
          },
        },
      ],
      meta: {
        metric_names: ['TotalRequests'],
        metric_units: {
          TotalRequests: 'count',
        },
        start: '2023-05-30T13:00:00.000Z',
        end: '2023-05-31T13:00:00.000Z',
        truncated: false,
        limit: 2,
        granularity_ms: 60 * 60 * 1000,
        query_id: 'single-value-trend-range-test',
      },
    }

    cy.mount(SingleValue, {
      props: {
        data: exploreResultWithMeta,
        showTrend: true,
      },
    })

    cy.getTestId('single-value-trend-range')
      .should('exist')
      .should('be.visible')
      .invoke('text')
      .then((text) => {
        expect(text.trim()).to.not.equal('')
        expect(text.trim()).to.equal('vs previous 12 hours')
      })
  })

  it('prefers labels from the datasource config store', () => {
    const datasourceConfig: DatasourceConfig[] = [{
      name: 'api_usage',
      showInUI: true,
      fields: [{
        name: 'request_per_minute',
        label: 'Custom RPM label',
        showInUI: true,
        aggregation: true,
        group: false,
      }],
      timeRangeOptions: [],
    }]

    cy.mount(SingleValue, {
      props: {
        data: buildExploreResult(),
      },
      global: {
        provide: {
          [INJECT_QUERY_PROVIDER]: {
            datasourceConfigFn: () => Promise.resolve(datasourceConfig),
          },
        },
      },
    })

    cy.get('.single-value-metric-name').should('have.text', 'Custom RPM label')
  })

  it('falls back to i18n labels when the metric is not in the datasource config', () => {
    cy.mount(SingleValue, {
      props: {
        data: buildExploreResult(),
      },
    })

    cy.get('.single-value-metric-name').should('have.text', 'Requests per minute')
  })

  describe('compact', () => {
    it('shows the metric name only when not compact', () => {
      cy.mount(SingleValue, {
        props: {
          data: buildExploreResult(),
        },
      }).then(({ wrapper }) => {
        cy.get('.single-value-metric-name').should('exist')

        cy.then(() => wrapper.setProps({ compact: true }))
        cy.get('.single-value-metric-name').should('not.exist')
        cy.getTestId('single-value-chart').should('be.visible')
      })
    })

    it('uses a fixed value size regardless of container width', () => {
      cy.mount(SingleValue, {
        props: {
          data: buildExploreResult(),
        },
      }).then(({ wrapper }) => {
        // Sanity check: at this width the default layout scales the value past 24px.
        cy.getTestId('single-value-chart').should('not.have.css', 'font-size', '24px')

        cy.then(() => wrapper.setProps({ compact: true }))
        cy.getTestId('single-value-chart').should('have.css', 'font-size', '24px')
      })
    })

    it('colors the whole trend line by polarity and drops the pill background', () => {
      cy.mount(SingleValue, {
        props: {
          data: buildExploreResult({ previous: 10, current: 100 }),
          showTrend: true,
          compact: true,
        },
      })

      cy.get('.single-value-trend').should('have.class', 'positive')
      cy.get('.trend-change').should('have.css', 'background-color', 'rgba(0, 0, 0, 0)')

      // The range text inherits the same color as the change.
      cy.get('.trend-change').invoke('css', 'color').then((changeColor) => {
        cy.getTestId('single-value-trend-range').should('have.css', 'color', changeColor)
      })
    })
  })
})
