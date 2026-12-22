import { getIdLookupQuery } from '@kong-ui-public/entities-shared'
import type { EntityRow } from '../types'
import {
  PLUGIN_FILTER_PARAMS,
  PLUGIN_SCOPE_SEPARATOR,
  PLUGIN_TAGS_OR_SEPARATOR,
  getPluginEntityFilterParam,
} from './plugin-filter-params'

const SCOPED_ENTITY_KEYS = ['route', 'service', 'consumer', 'consumer_group'] as const

/**
 * The plugin ID to look up when the search text of a `PluginFilter` query is a whole UUID.
 */
export const getPluginIdLookup = (query?: string): string | undefined => {
  return getIdLookupQuery(new URLSearchParams(query ?? '').get(PLUGIN_FILTER_PARAMS.name))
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

  const scopeFilter = params.get(PLUGIN_FILTER_PARAMS.scope)
  if (scopeFilter && !scopeFilter.split(PLUGIN_SCOPE_SEPARATOR).some((scope) => scopes.includes(scope))) {
    return false
  }

  const enabledFilter = params.get(PLUGIN_FILTER_PARAMS.enabled)
  if (enabledFilter && String(plugin.enabled) !== enabledFilter) {
    return false
  }

  const tagsFilter = params.get(PLUGIN_FILTER_PARAMS.tags)
  if (tagsFilter && !tagsFilter.split(PLUGIN_TAGS_OR_SEPARATOR).some((tag) => plugin.tags?.includes(tag))) {
    return false
  }

  return SCOPED_ENTITY_KEYS.every((key) => {
    const entityId = params.get(getPluginEntityFilterParam(key))

    return !entityId || (plugin[key]?.id || plugin[`${key}_id`]) === entityId
  })
}
