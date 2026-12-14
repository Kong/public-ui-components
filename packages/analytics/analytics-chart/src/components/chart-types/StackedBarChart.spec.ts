import type { KChartData } from '../../types'

import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import StackedBarChart from './StackedBarChart.vue'

// jsdom has no 2D canvas context; sizing is decided before Chart.js is involved
vi.mock('chart.js/auto', () => ({
  default: class {
    destroy = vi.fn()
  },
}))

const chartData = (numLabels: number): KChartData => {
  const labels = Array.from({ length: numLabels }, (_, i) => `service-${i}`)
  return {
    labels,
    datasets: labels.map((label, i) => ({
      label,
      data: labels.map((_, j) => (i === j ? 100 : null)),
    })),
  } as KChartData
}

const mountBody = (numLabels: number, orientation: 'horizontal' | 'vertical') =>
  mount(StackedBarChart, {
    props: { chartData: chartData(numLabels), orientation },
    global: { stubs: { KTooltip: true, ChartTooltip: true, ChartLegend: true } },
  }).get('.chart-body').element as HTMLElement

describe('StackedBarChart sizing', () => {
  // Chart.js measures the canvas when it builds, so the size must be final on the first render
  it('sets a min-height from the label count for horizontal bars', () => {
    const body = mountBody(150, 'horizontal')

    // 150 bars × (20px bar + 6px margin). A pixel min-height, not max(Npx, 100%), so it
    // still applies when the parent has no fixed height
    expect(body.style.minHeight).toBe('3900px')
    expect(body.style.height).toBe('')
  })

  it('sets a width from the label count for vertical bars', () => {
    const body = mountBody(150, 'vertical')

    expect(body.style.width).toBe('max(3900px, 100%)')
    expect(body.style.minHeight).toBe('')
  })

  it('sets no min-height when there are no labels', () => {
    const body = mountBody(0, 'horizontal')

    expect(body.style.minHeight).toBe('')
  })
})
