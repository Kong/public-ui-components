import type { RedisPartialPath, RedisPartialType } from './types'

/** A partial linked to a plugin, an item of the plugin's `partials` */
export interface LinkedPartial {
  id: string
  name?: string
  /** The path of the plugin config the partial is linked at, e.g. `config.redis` */
  path?: string | null
}

const REDIS_PARTIAL_TYPES: readonly string[] = ['redis-ce', 'redis-ee'] satisfies RedisPartialType[]

/**
 * The paths of the plugin config a Redis partial can be linked at, from the
 * `supported_partials` of the plugin schema, in its order.
 *
 * @example
 * getRedisPartialPaths({
 *   'redis-ce': ['config.brute_force_protection.redis'],
 *   'redis-ee': ['config.principals_cache.redis'],
 * })
 * // [
 * //   { type: 'redis-ce', path: 'config.brute_force_protection.redis' },
 * //   { type: 'redis-ee', path: 'config.principals_cache.redis' },
 * // ]
 */
export function getRedisPartialPaths(supportedPartials: Record<string, string[] | undefined> | null | undefined): RedisPartialPath[] {
  return Object.entries(supportedPartials ?? {})
    .filter(([type]) => REDIS_PARTIAL_TYPES.includes(type))
    .flatMap(([type, paths]) => (paths ?? []).map(path => ({ type: type as RedisPartialType, path })))
}

/**
 * Whether a linked partial is the one at `path`.
 *
 * A partial without a `path` is linked at the only path of the plugin: the gateway
 * resolves the path from the partial type then. With several paths, the plugin form
 * always sets it.
 *
 * @param pathCount the number of Redis partial paths of the plugin
 */
export function isPartialAt(partial: LinkedPartial, path: string, pathCount: number): boolean {
  return partial.path ? partial.path === path : pathCount <= 1
}

/**
 * The partial linked at `path`, if any.
 *
 * @param pathCount the number of Redis partial paths of the plugin
 */
export function findPartialAt(partials: LinkedPartial[] | null | undefined, path: string, pathCount: number): LinkedPartial | undefined {
  return partials?.find(partial => isPartialAt(partial, path, pathCount))
}

/**
 * `partials` with the partial at `path` set to `id`, or removed without an `id`.
 * The partials at the other paths are kept, in their places.
 *
 * With several Redis partial paths, the partial is linked with its `path`, so the
 * gateway knows which one it is for.
 *
 * @param pathCount the number of Redis partial paths of the plugin
 */
export function setPartialAt(
  partials: LinkedPartial[] | null | undefined,
  path: string,
  id: string | undefined,
  pathCount: number,
): LinkedPartial[] {
  const current = partials ?? []
  if (!id) {
    return current.filter(partial => !isPartialAt(partial, path, pathCount))
  }

  const linked: LinkedPartial = pathCount > 1 ? { id, path } : { id }
  const index = current.findIndex(partial => isPartialAt(partial, path, pathCount))
  return index === -1
    ? [...current, linked]
    : current.map((partial, i) => i === index ? linked : partial)
}
