import { Comment, Fragment, Text, isVNode } from 'vue'
import * as utils from '../utils'

import type { VNode, VNodeChild } from 'vue'
import type { RenderRules } from '../types'

/**
 * A field a part of the form covers: the field at `path` and everything below
 * it, except the children named in `exclude` (e.g. `ObjectField`'s `omit`)
 */
export interface FieldCover {
  path: string
  exclude?: string[]
  /**
   * The render rules the field applies to its children (e.g. `ObjectField`'s
   * `renderRules`). A field registers them only as it mounts, so the form reads
   * them here to know which children they hide before then.
   */
  renderRules?: RenderRules
}

/** Reads the field a field component renders from its props */
type FieldOf = (props: Record<string, any>) => FieldCover | undefined

const fieldComponents = new WeakMap<object, FieldOf>()

/**
 * Marks a component as a field component: the field it renders is read from
 * its props, and the fields in its default slot are relative to it. Internal:
 * the built-in field components are marked in `reveal-fields.ts`.
 */
export function markFieldComponent(component: object, fieldOf: FieldOf) {
  fieldComponents.set(component, fieldOf)
}

/** Whether a component is marked as a field component, see `markFieldComponent` */
export function isFieldComponent(component: unknown): boolean {
  return (typeof component === 'object' || typeof component === 'function') && !!component && fieldComponents.has(component)
}

/** Deeper than any real form; stops a slot that renders itself */
const MAX_DEPTH = 64

/** A `name` prop, resolved as `useFieldPath` does: relative to the field around it */
function resolveName(base: string, name: string): string {
  if (utils.isAbsolute(name)) {
    return name.slice(utils.resolveRoot('').length)
  }
  return base ? utils.resolve(base, name) : name
}

/** The slots of a component vnode, as functions */
function getSlots(vnode: VNode): Array<[string, (...args: any[]) => VNodeChild]> {
  const { children } = vnode
  if (Array.isArray(children)) {
    return [['default', () => children]]
  }
  if (children && typeof children === 'object') {
    return Object.entries(children).filter((entry): entry is [string, (...args: any[]) => VNodeChild] =>
      entry[0] !== '_' && typeof entry[1] === 'function')
  }
  return []
}

/**
 * Renders a slot to vnodes without mounting them. Its props are unknown here,
 * so a slot that needs them may throw: it then holds no field the form knows of.
 */
export function renderSlot(slot: (...args: any[]) => VNodeChild): VNodeChild {
  try {
    return slot({})
  } catch {
    return null
  }
}

function scanChildren(children: VNodeChild, base: string, depth: number): FieldCover[] {
  if (depth > MAX_DEPTH) {
    return []
  }
  if (Array.isArray(children)) {
    return children.flatMap(child => scanChildren(child, base, depth))
  }
  return isVNode(children) ? scanVNode(children, base, depth) : []
}

function scanVNode(vnode: VNode, base: string, depth: number): FieldCover[] {
  const { type } = vnode
  if (type === Text || type === Comment) {
    return []
  }
  // Elements, fragments, teleports: their children show with them
  if (typeof type === 'string' || type === Fragment || !(typeof type === 'object' || typeof type === 'function') || '__isTeleport' in type) {
    return Array.isArray(vnode.children) ? scanChildren(vnode.children as VNodeChild, base, depth + 1) : []
  }

  const field = fieldComponents.get(type)?.(vnode.props ?? {})
  if (field?.path) {
    const cover = { ...field, path: resolveName(base, field.path) }
    const inner = getSlots(vnode)
      .filter(([name]) => name === 'default')
      .flatMap(([, slot]) => scanChildren(renderSlot(slot), cover.path, depth + 1))
    return [cover, ...inner]
  }

  // Any other component: what its slots hold shows with it, at some point. Its
  // own template is not rendered, so the fields it renders there are not found.
  return getSlots(vnode).flatMap(([, slot]) => scanChildren(renderSlot(slot), base, depth + 1))
}

/**
 * Finds the fields that vnodes render, without mounting them. It renders the
 * slots of components to read them, so the fields of content that is not
 * mounted (e.g. an inactive tab) are found too. A component's own template is
 * not rendered: the fields it renders there are found once they mount.
 *
 * @param base The field path the vnodes' field names are relative to
 */
export function scanRevealTree(vnodes: VNodeChild, base = ''): FieldCover[] {
  return scanChildren(vnodes, base, 0)
}

/**
 * Whether a cover stands for the field at `fieldPath`: its own path, or a path
 * below it that is not in a child it leaves out
 */
export function coversFieldPath(cover: FieldCover, fieldPath: string): boolean {
  if (fieldPath === cover.path) {
    return true
  }
  if (!utils.isWithinPath(fieldPath, cover.path)) {
    return false
  }
  const child = utils.toArray(fieldPath)[utils.toArray(cover.path).length]
  return !cover.exclude?.includes(child)
}

/**
 * The cover that most closely stands for `fieldPath`: the deepest one that
 * covers it (see `coversFieldPath`). At the same depth, the first one wins.
 */
export function findDeepest<T extends FieldCover>(covers: Iterable<T>, fieldPath: string): T | null {
  let found: T | null = null
  let foundDepth = -1
  for (const cover of covers) {
    const depth = getCoverDepth(cover)
    if (depth > foundDepth && coversFieldPath(cover, fieldPath)) {
      found = cover
      foundDepth = depth
    }
  }
  return found
}

/** How many segments a cover's path has; `-1` for no cover */
export function getCoverDepth(cover: FieldCover | null | undefined): number {
  return cover ? utils.toArray(cover.path).length : -1
}
