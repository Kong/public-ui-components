import { computed, nextTick, shallowReactive, shallowRef, type VNode } from 'vue'
import { get, isEqual } from 'lodash-es'
import * as utils from '../utils'
import { FIELD_CONTROL_SELECTOR, FOCUSABLE_SELECTOR } from '../constants'
import { isKid } from './key-id-map'

import type { KeyId } from '../types'
import type { UnionFieldSchema } from '../form-schema'
import { findDeepest } from './reveal-tree'
import type { FieldCover } from './reveal-tree'

export interface RevealResult {
  /**
   * The data path that was revealed, in the `formatDataPath` format: the
   * target itself, or its nearest visible ancestor when the target can't be
   * shown (e.g. it sits in a record that is switched off).
   */
  path: string
  /** Whether the target itself was revealed */
  exact: boolean
}

export interface RevealOptions {
  /**
   * How long the scroll to the field takes, in ms. `0` jumps there at once.
   * Users who prefer reduced motion always get `0`.
   * @default 300
   */
  duration?: number
  /**
   * Whether to flash the field once it is reached, so the eye finds it. The
   * flash lasts twice the scroll, or `DEFAULT_REVEAL_HIGHLIGHT_DURATION` when
   * there is no scroll animation. Users who prefer reduced motion get none.
   * @default true
   */
  highlight?: boolean
}

export const DEFAULT_REVEAL_DURATION = 300

/** How long the highlight lasts when the scroll is not animated, in ms */
export const DEFAULT_REVEAL_HIGHLIGHT_DURATION = 600

export interface FieldElementEntry {
  /** The field path, with key IDs for map entries */
  path: () => string
  element: () => Element | null
  /**
   * Child fields it leaves out, e.g. `ObjectField`'s `omit`. The entry stands
   * for its path and everything below it except these.
   */
  exclude?: () => string[] | undefined
}

/**
 * A field that has unmounted, e.g. as a `v-if` took it out, see
 * `rememberField`
 */
export interface FieldMemory extends FieldCover {
  /** Its ancestors as it unmounts */
  ancestors: Element[]
  /** Its anchors as it mounted and as it unmounts */
  anchors: Array<string | null>
}

/** Whether an element is on the page and takes up space */
function isVisible(element: Element | null | undefined): element is Element {
  return !!element?.isConnected && element.getClientRects().length > 0
}

/** How many elements are above it */
function getDepth(element: Element): number {
  let depth = 0
  for (let current = element.parentElement; current; current = current.parentElement) {
    depth++
  }
  return depth
}

type PathMapOptions = {
  formData: Record<string, any>
  getSchema: (path: string) => UnionFieldSchema | undefined
  getKey: (id: KeyId) => string | undefined
}

type FieldRevealOptions = PathMapOptions & {
  /** The fields the form's content renders, mounted or not, see `scanRevealTree` */
  getTreeFields?: () => FieldCover[]
  /** Whether render rules hide the field at a path, e.g. for the data's current mode */
  isFieldHidden?: (fieldPath: string) => boolean
}

/**
 * Turns data path segments into a field path: map keys become the key IDs
 * the form data is keyed by. A key that isn't in the data is kept as is, so
 * it simply matches no field.
 */
export function toFieldPath(segments: string[], { formData, getSchema, getKey }: PathMapOptions): string {
  const result: string[] = []

  for (const segment of segments) {
    const parentSchema = result.length ? getSchema(utils.resolve(...result)) : undefined

    if (parentSchema?.type === 'map') {
      const entries = get(formData, result) as Record<string, unknown> | undefined
      const keyId = entries && Object.keys(entries).find(id => isKid(id) && getKey(id) === segment)
      result.push(keyId ?? segment)
    } else {
      result.push(segment)
    }
  }

  return utils.resolve(...result)
}

/**
 * Turns a field path back into a data path in the `formatDataPath` format:
 * key IDs become the map keys they stand for.
 */
export function toDataPath(fieldPath: string, getKey: PathMapOptions['getKey']): string {
  return utils.formatDataPath(
    utils.toArray(fieldPath).map(segment => isKid(segment) ? getKey(segment) ?? segment : segment),
  )
}

/** Told when a field mounts or is about to unmount, see `onFieldMounted` */
export type FieldMountListener = (field: FieldCover, element: Element | null) => void

/**
 * How many renders a reveal waits at most for the containers on the way to
 * open, beyond one for each level of the path
 */
const MAX_CONTAINER_RENDERS = 32

/**
 * Lets a form reveal a field by its data path: containers on the way open
 * themselves (see `useField`'s `revealTarget` and `useRevealContainer`), then
 * the field is scrolled into view and focused.
 */
export function createFieldReveal(options: FieldRevealOptions) {

  /**
   * The field path being revealed. Containers whose path it is within open
   * themselves while it is set.
   */
  const revealTarget = shallowRef<string | null>(null)

  // Reactive, so what depends on which fields are mounted (e.g. matching
  // errors) follows records expanding and tabs switching
  const fieldElements = shallowReactive(new Set<FieldElementEntry>())

  // The fields that have unmounted, by path, see `rememberField`
  const memories = shallowReactive(new Map<string, FieldMemory>())

  const mountListeners = new Set<FieldMountListener>()
  const unmountListeners = new Set<FieldMountListener>()

  // How many times a container has opened for a reveal, so the reveal knows
  // to wait for what that mounts
  let openCount = 0

  // The fields of the reveal tree, mounted or not. The form's content scans
  // again on any change it reads, so they are kept while they stay the same.
  const treeCovers = computed<FieldCover[]>((previous) => {
    const covers = (options.getTreeFields?.() ?? []).map(({ path, exclude }) => ({ path, exclude }))
    return previous && isEqual(previous, covers) ? previous : covers
  })
  const treeLeaves = computed(() => new Set(treeCovers.value.map(cover => cover.path)))

  function registerFieldElement(entry: FieldElementEntry) {
    fieldElements.add(entry)
    // On the page again, the field has no use for its memory and the removed
    // elements it holds
    memories.delete(entry.path())
    return () => {
      fieldElements.delete(entry)
    }
  }

  /**
   * The visible element of a mounted field. Hidden fields (e.g. by a render
   * rule) have no client rects.
   */
  function findFieldElement(fieldPath: string): Element | null {
    for (const entry of fieldElements) {
      if (entry.path() !== fieldPath) {
        continue
      }
      const element = entry.element()
      if (isVisible(element)) {
        return element
      }
    }
    return null
  }

  /**
   * The field the form renders that most closely stands for `fieldPath`, see
   * `findDeepest`: a mounted one, one the form's content holds but has not
   * mounted (e.g. in a closed tab), or a remembered one. Only a mounted field
   * has an element: at the same depth, it wins over the others.
   */
  function findCoveringField(fieldPath: string): (FieldCover & { element?: () => Element | null }) | null {
    const mounted = [...fieldElements].map(entry => ({ path: entry.path(), exclude: entry.exclude?.(), element: entry.element }))
    return findDeepest([...mounted, ...treeCovers.value, ...memories.values()], fieldPath)
  }

  /**
   * Whether the form shows the field at `fieldPath`, now or once the user
   * expands it or opens its container. A field left out with `omit`
   * everywhere is not.
   */
  function isFieldRendered(fieldPath: string): boolean {
    return !!findCoveringField(fieldPath)
  }

  /**
   * The element of the mounted field that most closely stands for
   * `fieldPath`, visible or not, so a collapsed section can tell whether the
   * field is inside it
   */
  function findCoveringElement(fieldPath: string): Element | null {
    return findCoveringField(fieldPath)?.element?.() ?? null
  }

  /**
   * Whether render rules hide the field or one of its ancestors: for the
   * current data it isn't there at all, so a reveal neither opens containers
   * for it nor lands where it was once shown
   */
  function isHiddenByRules(fieldPath: string): boolean {
    if (!options.isFieldHidden) {
      return false
    }
    const segments = utils.toArray(fieldPath)
    return segments.some((_, i) => options.isFieldHidden!(utils.resolve(...segments.slice(0, i + 1))))
  }

  /** The first anchor of a remembered field that the reveal tree still holds */
  function getMemoryAnchor(memory: FieldMemory): string | undefined {
    return memory.anchors.find((anchor): anchor is string => !!anchor && treeLeaves.value.has(anchor))
  }

  /** Where a remembered field was: the closest of its ancestors still on the page */
  function getMemoryLanding(memory: FieldMemory): Element | null {
    const kept = memory.ancestors.find(isVisible)
    // Its section may have been rendered again (e.g. a tab shown again), so
    // the old ancestors are gone: the anchor's section is where it was
    const anchor = getMemoryAnchor(memory)
    const anchorSection = anchor ? findFieldElement(anchor)?.parentElement : null
    if (isVisible(anchorSection) && (!kept || kept.contains(anchorSection))) {
      return anchorSection
    }
    return kept ?? null
  }

  /**
   * The target, or the closer of its nearest ancestor that has a visible
   * element and the place a remembered field was last shown.
   */
  function findLanding(fieldPath: string) {
    const segments = utils.toArray(fieldPath)
    let ancestor: { path: string, element: Element } | null = null
    for (let length = segments.length; length > 0; length--) {
      const path = utils.resolve(...segments.slice(0, length))
      const element = findFieldElement(path)
      if (element) {
        ancestor = { path, element }
        break
      }
    }
    if (ancestor?.path === fieldPath || isHiddenByRules(fieldPath)) {
      return ancestor
    }
    const landings = [...memories.values()].flatMap((memory) => {
      const element = getMemoryLanding(memory)
      return isVisible(element) ? [{ ...memory, element, remembered: true as const }] : []
    })
    const remembered = findDeepest(landings, fieldPath)
    if (remembered && (!ancestor || utils.toArray(remembered.path).length >= utils.toArray(ancestor.path).length)) {
      return remembered
    }
    return ancestor
  }

  /**
   * For a mounted field: the other field of the reveal tree closest to it on
   * the page. Once the field unmounts (e.g. as a `v-if` takes it out) and its
   * section is rendered again, the anchor's section is where it was.
   */
  function findAnchor(fieldPath: string, element: Element | null): string | null {
    if (!element || !treeLeaves.value.size) {
      return null
    }
    let found: string | null = null
    let foundDepth = -1
    for (const entry of fieldElements) {
      // The path first: finding an element walks the field's vnodes
      const path = entry.path()
      if (path === fieldPath || !treeLeaves.value.has(path)) {
        continue
      }
      const other = entry.element()
      if (!other?.isConnected) {
        continue
      }
      let common = element.parentElement
      while (common && !common.contains(other)) {
        common = common.parentElement
      }
      const depth = common ? getDepth(common) : -1
      if (depth > foundDepth) {
        found = path
        foundDepth = depth
      }
    }
    return found
  }

  /**
   * Remembers a field as it unmounts, e.g. as a `v-if` takes it out, so the
   * form still knows it renders the field, and a reveal can land where it was.
   * The container it showed in knows to open for it (see
   * `useRevealContainer`). It is forgotten once the field mounts again or the
   * form unmounts.
   *
   * @param memory.ancestors The field's ancestors as it unmounts: the closest
   *   one still on the page is where it was
   * @param memory.anchors Its anchors as it mounted and as it unmounts: the
   *   first one the reveal tree still holds counts. A `v-if` may take the one it
   *   had on mount out with it; a tab takes out the fields around it first.
   */
  function rememberField(memory: FieldMemory) {
    memories.set(memory.path, memory)
  }

  /**
   * Tells `listener` about every field that mounts from now on, with its
   * element, e.g. so a container learns which of its panels shows the field.
   * Returns a function that stops it.
   */
  function onFieldMounted(listener: FieldMountListener) {
    mountListeners.add(listener)
    return () => {
      mountListeners.delete(listener)
    }
  }

  function fieldMounted(field: FieldCover, element: Element | null) {
    mountListeners.forEach(listener => listener(field, element))
  }

  /**
   * Tells `listener` about every field about to unmount from now on, with its
   * element, still on the page. A field may have no element as it mounts, e.g.
   * one whose control shows once its data loads. Returns a function that stops it.
   */
  function onFieldUnmounting(listener: FieldMountListener) {
    unmountListeners.add(listener)
    return () => {
      unmountListeners.delete(listener)
    }
  }

  function fieldUnmounting(field: FieldCover, element: Element | null) {
    unmountListeners.forEach(listener => listener(field, element))
  }

  // The target while the containers on the way open: not while the reveal
  // scrolls, or a container would open again as the user switches away from it
  const openingTarget = shallowRef<string | null>(null)

  /**
   * The field path being revealed, for the containers on the way to open for:
   * `null` while none is, once they have opened, or when render rules hide the
   * field, as it is then not there for the current data
   */
  const containerTarget = computed(() => {
    const target = openingTarget.value
    return target && !isHiddenByRules(target) ? target : null
  })

  /** Called by a container as it opens for a reveal, see `useRevealContainer` */
  function containerOpened() {
    openCount++
  }

  let lastRevealId = 0

  /**
   * Reveals the field at a data path, e.g. `config.redis.host` or
   * `config.headers["x.y"]` (see `parseDataPath`).
   *
   * Only view state changes: records expand and array tabs switch. A record
   * that is switched off is not switched on, so the reveal stops at it.
   *
   * @returns Where it landed, or `null` when nothing on the path is visible,
   *          the path is malformed, or a later `reveal` call took over.
   */
  async function reveal(
    path: string,
    { duration = DEFAULT_REVEAL_DURATION, highlight: withHighlight = true }: RevealOptions = {},
  ): Promise<RevealResult | null> {
    let segments: string[]
    try {
      segments = utils.parseDataPath(path)
    } catch {
      return null
    }
    if (!segments.length) {
      return null
    }

    const id = ++lastRevealId
    const target = toFieldPath(segments, options)
    revealTarget.value = target
    openingTarget.value = target

    try {
      // Containers open themselves as they see the target (see
      // `useRevealContainer`), after a render, and what they mount may open in
      // turn. Give them a render at least, each level of the path one until the
      // field shows, and more while containers still open.
      for (let i = 0; i <= segments.length + MAX_CONTAINER_RENDERS; i++) {
        const opened = openCount
        await nextTick()
        if (id !== lastRevealId) {
          return null
        }
        const settled = openCount === opened
        if (settled && (findFieldElement(target) || i >= segments.length)) {
          break
        }
      }
      // Done opening: a container the user leaves while the reveal scrolls
      // stays closed
      openingTarget.value = null

      // Expanding records animate their height with `overflow: hidden`;
      // scrolling before that ends would scroll the clipped box instead.
      await waitForSlideTransitions()
      if (id !== lastRevealId) {
        return null
      }

      const landing = findLanding(target)
      if (!landing) {
        return null
      }

      // A remembered field is not on the page: the reveal lands near it
      const exact = !('remembered' in landing) && landing.path === target
      const reducedMotion = prefersReducedMotion()
      const realDuration = reducedMotion ? 0 : Math.max(0, duration)
      await scrollToCenter(landing.element, realDuration, () => id !== lastRevealId)
      if (id !== lastRevealId) {
        return null
      }
      if (exact) {
        focusWithin(landing.element)
      }
      if (withHighlight && !reducedMotion) {
        highlight(landing.element, realDuration > 0 ? realDuration * 2 : DEFAULT_REVEAL_HIGHLIGHT_DURATION)
      }

      return { path: toDataPath(landing.path, options.getKey), exact }
    } finally {
      // Left set, it would keep opening containers the user expands later
      if (id === lastRevealId) {
        revealTarget.value = null
        openingTarget.value = null
      }
    }
  }

  return {
    revealTarget,
    registerFieldElement,
    rememberField,
    findAnchor,
    onFieldMounted,
    fieldMounted,
    onFieldUnmounting,
    fieldUnmounting,
    containerTarget,
    containerOpened,
    isFieldRendered,
    findCoveringField,
    findCoveringElement,
    reveal,
  }
}

function nextFrame() {
  return new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
}

/**
 * Waits until no `SlideTransition` is running, at most `timeout` ms. Vue adds
 * `ff-slide-active` as the element is inserted and removes it when the
 * transition ends, the same marker the record filler waits on. Transitions
 * elsewhere on the page don't hold the reveal up.
 */
async function waitForSlideTransitions(timeout = 1000) {
  const deadline = performance.now() + timeout
  while (document.querySelector('.ff-slide-active') && performance.now() < deadline) {
    await nextFrame()
  }
}

/**
 * The first element a vnode renders, or `null` when it renders none. A
 * fragment is searched up to its end anchor only, so a component that
 * renders nothing doesn't hand out the element of the field after it.
 *
 * A `KAlert` for a field error is not the field: a reveal should land on the
 * field's wrapper, where its input and label are. A field that renders only an
 * alert (e.g. one with no renderer) still lands on it.
 */
export function getVNodeElement(vnode: VNode): Element | null {
  if (vnode.component) {
    return getVNodeElement(vnode.component.subTree)
  }

  const end = vnode.anchor as Node | null
  let node = vnode.el as Node | null
  let alert: Element | null = null
  while (node) {
    if (node.nodeType === Node.ELEMENT_NODE) {
      const element = node as Element
      if (!element.classList.contains('k-alert')) {
        return element
      }
      alert ??= element
    }
    if (!end || node === end) {
      return alert
    }
    node = node.nextSibling
  }
  return alert
}

function prefersReducedMotion() {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * The ancestors that scroll, innermost first, ending with the page when it
 * scrolls
 */
function findScrollContainers(element: Element): HTMLElement[] {
  const containers: HTMLElement[] = []
  for (let node = element.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node)
    if (/auto|scroll|overlay/.test(overflowY) && node.scrollHeight > node.clientHeight) {
      containers.push(node)
    }
  }
  const page = document.scrollingElement
  if (page instanceof HTMLElement && page.scrollHeight > page.clientHeight && !containers.includes(page)) {
    containers.push(page)
  }
  return containers
}

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
}

/**
 * Scrolls the element to the middle of each scroll container it sits in,
 * from the innermost out, in `duration` ms, as `scrollIntoView` would move
 * them all. Its smooth behavior can't be timed, hence the frames. Stops when
 * `cancelled` turns true, e.g. a later reveal took over.
 */
async function scrollToCenter(element: Element, duration: number, cancelled: () => boolean) {
  if (duration === 0) {
    element.scrollIntoView({ block: 'center' })
    return
  }

  const rect = element.getBoundingClientRect()
  // Where the element's top is in the viewport, once the containers inside
  // the current one have scrolled
  let top = rect.top

  const moves = findScrollContainers(element).map((scroller) => {
    const isPage = scroller === document.scrollingElement
    const viewTop = isPage ? 0 : scroller.getBoundingClientRect().top
    const viewHeight = isPage ? window.innerHeight : scroller.clientHeight
    const from = scroller.scrollTop
    const max = scroller.scrollHeight - scroller.clientHeight
    const to = Math.min(max, Math.max(0, from + top - viewTop - (viewHeight - rect.height) / 2))
    top -= to - from
    return { scroller, from, to }
  }).filter(({ from, to }) => Math.abs(to - from) >= 1)

  if (!moves.length) {
    return
  }

  const start = performance.now()
  await new Promise<void>((resolve) => {
    const step = (now: number) => {
      if (cancelled()) {
        resolve()
        return
      }
      const progress = Math.min(1, (now - start) / duration)
      const eased = easeInOutCubic(progress)
      for (const { scroller, from, to } of moves) {
        scroller.scrollTop = from + (to - from) * eased
      }
      if (progress < 1) {
        requestAnimationFrame(step)
      } else {
        resolve()
      }
    }
    requestAnimationFrame(step)
  })
}

/**
 * Flashes the landing so the eye finds it; the style is in `Form.vue`
 */
function highlight(element: Element, duration: number) {
  if (!(element instanceof HTMLElement)) {
    return
  }
  element.classList.remove('ff-reveal-highlight')
  // Restart the animation when the same field is revealed again
  void element.offsetWidth
  element.style.setProperty('--kong-ui-freeform-reveal-highlight-duration', `${duration}ms`)
  element.classList.add('ff-reveal-highlight')
  element.addEventListener('animationend', () => {
    element.classList.remove('ff-reveal-highlight')
    element.style.removeProperty('--kong-ui-freeform-reveal-highlight-duration')
  }, { once: true })
}

/**
 * Focuses the field's control, or else the first focusable element (e.g. a
 * record's toggle). The label comes first in the field, so the first focusable
 * element may be a tooltip trigger in it.
 *
 * Only an element that renders can take focus, so one that doesn't is skipped,
 * e.g. the search input in the closed dropdown of a `KMultiselect`, whose
 * trigger takes focus instead.
 */
function focusWithin(element: Element) {
  for (const selector of [FIELD_CONTROL_SELECTOR, FOCUSABLE_SELECTOR]) {
    const candidates = element.matches(selector) ? [element] : element.querySelectorAll(selector)
    const focusable = Array.from(candidates).find(found => found instanceof HTMLElement && found.getClientRects().length > 0)
    if (focusable instanceof HTMLElement) {
      focusable.focus({ preventScroll: true })
      return
    }
  }
}
