import { getIdLookupQuery } from '@kong-ui-public/entities-shared'
import type { EntityRow } from '../types'

const SCOPED_ENTITY_KEYS = ['route', 'service', 'consumer', 'consumer_group'] as const

/**
 * The plugin ID to look up when the search text of a `PluginFilter` query is a whole UUID.
 */
export const getPluginIdLookup = (query?: string): string | undefined => {
  return getIdLookupQuery(new URLSearchParams(query ?? '').get('filter[name][contains]'))
}

/**
 * Whether a plugin fetched by ID passes the other filters of a `PluginFilter` query
 * (scope, status, tags and the entity of a nested list), as `/plugins/search` would apply them.
 */
export const matchesPluginFilter = (plugin: EntityRow, query: string): boolean => {
  const params = new URLSearchParams(query)
  // Same rule as the "Applied To" column: no scoped entity means a global plugin
  const scopedKeys: string[] = SCOPED_ENTITY_KEYS.filter((key) => plugin[key]?.id || plugin[`${key}_id`])
  const scopes = scopedKeys.length ? scopedKeys : ['global']

  const scopeFilter = params.get('filter[scope][oeq]')
  if (scopeFilter && !scopeFilter.split(',').some((scope) => scopes.includes(scope))) {
    return false
  }

  const enabledFilter = params.get('filter[enabled]')
  if (enabledFilter && String(plugin.enabled) !== enabledFilter) {
    return false
  }

  // `PluginFilter` joins tags with '/', meaning any of them
  const tagsFilter = params.get('tags')
  if (tagsFilter && !tagsFilter.split('/').some((tag) => plugin.tags?.includes(tag))) {
    return false
  }

  return SCOPED_ENTITY_KEYS.every((key) => {
    const entityId = params.get(`filter[${key}][eq]`)

    return !entityId || (plugin[key]?.id || plugin[`${key}_id`]) === entityId
  })
}
