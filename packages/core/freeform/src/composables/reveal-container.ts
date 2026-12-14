import { computed, inject, onBeforeUnmount, toValue, watch, watchPostEffect } from 'vue'
import { FIELD_PATH_KEY } from './constants'
import { useFormShared } from './form-context'
import { coversFieldPath, findDeepest, getCoverDepth, renderSlot, scanRevealTree } from './reveal-tree'
import * as utils from '../utils'

import type { MaybeRefOrGetter, Slot } from 'vue'
import type { FieldCover } from './reveal-tree'

export interface RevealContainerOptions {
  /**
   * The container's root element. A target that renders in what the container
   * has mounted, shown or not, opens it, e.g. a collapsed section that keeps
   * its content mounted.
   */
  el?: MaybeRefOrGetter<Element | null | undefined>
  /**
   * The slots whose content shows only while the container opens them, by
   * name, e.g. the panels of tabs. A target that renders in one of them opens
   * it, mounted or not.
   */
  slots?: MaybeRefOrGetter<Record<string, Slot | undefined> | undefined>
  /**
   * Which of `slots` shows now, e.g. the active tab. With `el`, the container
   * learns which of its slots shows each field that mounts in it, so it opens
   * for that field once the slot has closed, even when the field renders in
   * the template of a component in the slot, which `slots` can't see.
   */
  active?: MaybeRefOrGetter<string | null | undefined>
  /**
   * Opens the container: for a target in one of `slots`, that slot. Only view
   * state should change.
   */
  open: (slotName?: string) => void
}

interface Located {
  slot?: string
}

/**
 * Opens a container when a reveal heads for a field inside it. Call it in the
 * container's `setup`; the container must be rendered inside a free-form
 * `Form`.
 *
 * The container tells where the field is itself, from what it has:
 * - Content it has mounted, e.g. a collapsed section that hides it with
 *   `v-show`: the field's element is inside `el`.
 * - Content it has not mounted, e.g. an inactive tab: `slots` render the
 *   fields written in them, without mounting them (see `scanRevealTree`).
 * - Content it mounted once: it remembers which of `slots` showed each field
 *   that mounted in `el` (see `active`).
 *
 * The containers inside it check as they mount, so a reveal opens them one
 * after the other, outermost first.
 */
export function useRevealContainer(options: RevealContainerOptions) {
  const {
    containerTarget, containerOpened, findCoveringField, findCoveringElement, onFieldMounted, onFieldUnmounting,
  } = useFormShared()
  const base = inject(FIELD_PATH_KEY, computed(() => ''))

  /** The fields the container has seen mount, by path, with the slot they showed in */
  const seen = new Map<string, { cover: FieldCover, slot: string }>()
  const initialSlot = toValue(options.active)
  // The slot the container rendered last: `active` names the next one while
  // the fields of the last one unmount
  let renderedSlot = initialSlot
  watch(() => toValue(options.active), (slot) => {
    renderedSlot = slot
  }, { flush: 'post' })

  function scanSlot(slot: Slot): FieldCover[] {
    return scanRevealTree(renderSlot(slot), base.value)
  }

  function locate(target: string): Located | null {
    const root = toValue(options.el)
    if (root) {
      const element = findCoveringElement(target)
      if (element && element !== root && root.contains(element)) {
        return { slot: toValue(options.active) ?? undefined }
      }
    }

    // The field that covers the target best: in a slot, or as seen before
    let found: Located | null = null
    let foundDepth = -1
    for (const [name, slot] of Object.entries(toValue(options.slots) ?? {})) {
      const depth = slot ? getCoverDepth(findDeepest(scanSlot(slot), target)) : -1
      if (depth > foundDepth) {
        found = { slot: name }
        foundDepth = depth
      }
    }
    for (const { cover, slot } of seen.values()) {
      const depth = getCoverDepth(cover)
      if (depth > foundDepth && coversFieldPath(cover, target)) {
        found = { slot }
        foundDepth = depth
      }
    }

    // A field elsewhere may cover the target more closely, e.g. one mounted
    // in another container
    return found && foundDepth >= getCoverDepth(findCoveringField(target)) ? found : null
  }

  // What it last opened for, so it opens once per target
  let lastOpened: string | null = null

  // After rendering: the root element is there, and slots called now are not
  // part of any component's setup
  watchPostEffect(() => {
    const target = containerTarget.value
    if (!target) {
      lastOpened = null
      return
    }
    const located = locate(target)
    if (!located) {
      return
    }
    const key = `${target}\0${located.slot ?? ''}`
    if (key === lastOpened) {
      return
    }
    lastOpened = key
    options.open(located.slot)
    containerOpened()
  })

  // The fields that mounted in a slot that showed after the first one, to
  // check whether the slot renders them itself
  let mounted: Array<{ path: string, slot: string }> = []
  // Once per field: a slot mounts its fields again each time it shows
  const warned = new Set<string>()

  // Not in the hook a field mounts in: a slot called there is part of its setup
  function warnUnseen() {
    // A field component and the one it dispatches to both mount the field
    const fields = [...new Map(mounted.map(field => [field.path, field])).values()].filter(({ path, slot }) => {
      const content = toValue(options.slots)?.[slot]
      return !warned.has(path) && content && !findDeepest(scanSlot(content), path)
    })
    mounted = []
    // Children mount before their record: name the record only
    const outermost = fields.filter(field => !fields.some(other => other !== field && utils.isWithinPath(field.path, other.path)))
    for (const { path, slot } of outermost) {
      warned.add(path)
      console.warn(`[FreeForm] \`${path}\` mounted in the "${slot}" slot of a reveal container, but the slot doesn't render it itself: a component in it does, in its own template. Until the slot first shows, a reveal can't find the field there and its errors match no field. Pass the field through the slot instead.`)
    }
  }

  function see(field: FieldCover, element: Element | null, slot: string | null | undefined): slot is string {
    const root = toValue(options.el)
    if (!root || !slot || !element || !root.contains(element)) {
      return false
    }
    seen.set(field.path, { cover: field, slot })
    return true
  }

  // A field may have no element as it mounts (e.g. its control shows once its
  // data loads): it is seen as it unmounts at the latest
  const stopUnmounting = onFieldUnmounting((field, element) => {
    see(field, element, renderedSlot)
  })

  const stopMounted = onFieldMounted((field, element) => {
    const slot = toValue(options.active)
    if (!see(field, element, slot)) {
      return
    }

    // The slot that shows first has mounted before any reveal
    if (slot !== initialSlot) {
      if (!mounted.length) {
        void Promise.resolve().then(warnUnseen)
      }
      mounted.push({ path: field.path, slot })
    }
  })
  onBeforeUnmount(() => {
    stopMounted()
    stopUnmounting()
  })
}
