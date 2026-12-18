import { describe, expect, it } from 'vitest'
import { defineComponent, h, useTemplateRef } from 'vue'
import { renderComponent } from '@test-utils/browser'
import { useStickyLayers } from './useStickyLayers'

// In a scroll container with a padding of its own: an always-shown layer at the bottom,
// one above it, then one with a gap below it
const Layers = defineComponent({
  props: {
    enabled: { type: Boolean, default: true },
    showMiddle: { type: Boolean, default: false },
    showTop: { type: Boolean, default: false },
  },
  setup(props) {
    const root = useTemplateRef<HTMLElement>('root')
    const { bottoms } = useStickyLayers({
      enabled: () => props.enabled,
      root,
      layers: [
        { selector: '.bottom' },
        { selector: '.middle', shows: () => props.showMiddle },
        { selector: '.top', shows: () => props.showTop, gap: 8 },
      ],
    })
    // A string style: Vue sets an object style again on each render, padding included
    return () => h('div', {
      'data-testid': 'scroll-host',
      style: 'height: 100vh; overflow-y: auto; scroll-padding-bottom: 4px',
    }, [
      h('div', { ref: 'root' }, [
        h('div', { 'data-testid': 'bottoms' }, bottoms.value.join(',')),
        h('div', { class: 'bottom', style: { height: '40px' } }),
        props.showMiddle ? h('div', { class: 'middle', style: { height: '20px' } }) : null,
        props.showTop ? h('div', { class: 'top', style: { height: '30px' } }) : null,
      ]),
    ])
  },
})

type Screen = Awaited<ReturnType<typeof renderComponent>>

describe('useStickyLayers', () => {
  const shouldPadBy = async (screen: Screen, padding: string) => {
    const host = screen.getByTestId('scroll-host')
    await expect.element(host).toBeInTheDocument()
    await expect.poll(() => (host.element() as HTMLElement).style.scrollPaddingBottom).toBe(padding)
  }

  it('stacks the layers that show, and pads the scroll container by the height they cover', async () => {
    const screen = await renderComponent(Layers)
    const bottoms = screen.getByTestId('bottoms')

    await expect.element(bottoms).toHaveTextContent(/^0,40,48$/)
    await shouldPadBy(screen, '40px')

    await screen.rerender({ showMiddle: true })
    await expect.element(bottoms).toHaveTextContent(/^0,40,68$/)
    await shouldPadBy(screen, '60px')

    // With the gap below the top layer
    await screen.rerender({ showTop: true })
    await expect.element(bottoms).toHaveTextContent(/^0,40,68$/)
    await shouldPadBy(screen, '98px')

    await screen.rerender({ showMiddle: false })
    await expect.element(bottoms).toHaveTextContent(/^0,40,48$/)
    await shouldPadBy(screen, '78px')
  })

  it('gives the scroll container its own padding back when disabled', async () => {
    const screen = await renderComponent(Layers)

    await shouldPadBy(screen, '40px')

    await screen.rerender({ enabled: false })
    await shouldPadBy(screen, '4px')
  })
})
