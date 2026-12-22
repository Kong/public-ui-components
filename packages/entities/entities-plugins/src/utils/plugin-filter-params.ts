/**
 * The `/plugins/search` query params that `PluginFilter` emits. The plugin ID lookup reads
 * the same params to apply the filters to a single plugin, so both must use these.
 */
export const PLUGIN_FILTER_PARAMS = {
  name: 'filter[name][contains]',
  scope: 'filter[scope][oeq]',
  enabled: 'filter[enabled]',
  tags: 'tags',
} as const

/** Scopes in `filter[scope][oeq]` are joined with ',' and mean any of them */
export const PLUGIN_SCOPE_SEPARATOR = ','

/** Tags joined with '/' mean any of them (',' would mean all of them) */
export const PLUGIN_TAGS_OR_SEPARATOR = '/'

/** Limits the search of a nested list to its entity, e.g. `filter[service][eq]` */
export const getPluginEntityFilterParam = (scope: string): string => `filter[${scope}][eq]`
