import type { ExploreResultV4 } from '@kong-ui-public/analytics-utilities'

/** The metric and dimensions an explore result was grouped by, read from its meta */
export const exploreResultFields = (meta: ExploreResultV4['meta'] | undefined): { metric?: string, dimensions: string[] } => ({
  metric: meta?.metric_names?.[0],
  // `display` is keyed by the query's dimensions in query order
  dimensions: meta?.display ? Object.keys(meta.display) : [],
})
