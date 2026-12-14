import { computed, shallowRef, toValue, watch, watchEffect, type MaybeRefOrGetter } from 'vue'
import { useElementSize } from '@vueuse/core'

export interface StickyLayer {
  /** Finds the layer in the root */
  selector: string
  /** Whether the layer shows: it is looked up again when this changes */
  shows?: () => boolean
  /** The space between the layer and the ones below, when it shows */
  gap?: number
}

export interface UseStickyLayersOptions {
  enabled: MaybeRefOrGetter<boolean>
  /** Holds the layers */
  root: MaybeRefOrGetter<HTMLElement | null | undefined>
  /** From the bottom up */
  layers: StickyLayer[]
}

/** The closest ancestor that scrolls, the page if none */
const getScrollContainer = (element: HTMLElement): HTMLElement => {
  for (let ancestor = element.parentElement; ancestor; ancestor = ancestor.parentElement) {
    if (/auto|scroll|overlay/.test(getComputedStyle(ancestor).overflowY)) {
      return ancestor
    }
  }
  return (document.scrollingElement ?? document.documentElement) as HTMLElement
}

/**
 * Stacks layers that stick to the bottom of the scroll container, e.g. a form's actions
 * and the errors of a failed save above them.
 *
 * Returns the offset from the bottom each layer sticks at. The scroll container is padded
 * by the height they cover, so a field that Tab focuses scrolls into view above them,
 * not behind.
 */
export function useStickyLayers({ enabled, root, layers }: UseStickyLayersOptions) {
  const heights = layers.map(({ selector, shows }) => {
    const layer = shallowRef<HTMLElement>()
    // Looked up after the render: `useElementSize` reads a computed target before it,
    // when a layer that just showed is not there yet
    watch(() => toValue(enabled) && (shows?.() ?? true) && toValue(root), (rootEl) => {
      layer.value = (rootEl && rootEl.querySelector<HTMLElement>(selector)) || undefined
    }, { flush: 'post', immediate: true })
    // A layer that does not show measures 0
    return useElementSize(layer, undefined, { box: 'border-box' }).height
  })

  /** The height the first `count` layers cover */
  const coveredBy = (count: number) => heights.slice(0, count)
    .reduce((sum, height, index) => sum + (height.value ? height.value + (layers[index].gap ?? 0) : 0), 0)

  const bottoms = computed(() => layers.map((layer, index) => coveredBy(index) + (layer.gap ?? 0)))

  watchEffect((onCleanup) => {
    const rootEl = toValue(root)
    if (!toValue(enabled) || !rootEl) {
      return
    }
    const container = getScrollContainer(rootEl)
    const previous = container.style.scrollPaddingBottom
    container.style.scrollPaddingBottom = `${coveredBy(layers.length)}px`
    onCleanup(() => {
      container.style.scrollPaddingBottom = previous
    })
  })

  return { bottoms }
}
