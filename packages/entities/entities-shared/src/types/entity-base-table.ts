import type { RouteLocationRaw } from 'vue-router'
import type { Field, KongManagerConfig, KonnectConfig } from './index'
import type { TableState } from '@kong/kongponents'

export interface KonnectBaseTableConfig extends KonnectConfig {
  /** Additional message to show when there are no records */
  additionMessageForEmptyState?: string
  /** The cache identifier of current table */
  cacheIdentifier?: string
}

export interface KongManagerBaseTableConfig extends KongManagerConfig {
  /** Additional message to show when there are no records */
  additionMessageForEmptyState?: string
  /** The cache identifier of current table */
  cacheIdentifier?: string
  /**
   * `true` shows a single input and makes the query an exact `/{entity}/{nameOrId}` lookup.
   * Otherwise the list shows the filter menu and sends its query string as query params.
   * See "Search and `isExactMatch`" in packages/entities/README.md.
   */
  isExactMatch?: boolean
  /** Whether to disable table sorting */
  disableSorting?: boolean
}

export interface BaseTableHeaders {
  [key: string]: Field
}

export interface EmptyStateOptions {
  ctaPath?: RouteLocationRaw
  ctaText?: string
  message: string
  title: string
  showCta?: boolean
}

export interface FetcherResponse {
  data: any[]
  total?: number
  pagination?: {
    offset?: string | null
    next?: string | null
  }
}

/**
 * Fetch a Konnect entity by its ID when the list query is a whole ID, instead of searching by name.
 * Lists that use the exact-match item path (`config.isExactMatch: true`) already do so and skip this.
 */
export interface FetcherIdLookup {
  /** The collection to fetch `{url}/{id}` from */
  url: string
  /**
   * Reads the ID from the table query.
   * @default getIdLookupQuery, a whole UUID
   */
  getId?: (query: string) => string | undefined
  /** Keeps the fetched entity only if it matches the rest of the query */
  filter?: (row: any, query: string) => boolean
  /** The response key holding the entity, if it isn't the response itself */
  dataKey?: string
}

export enum FetcherStatus {
  InitialLoad,
  Loading,
  Idle,
  NoResults,
  NoRecords,
  Error,
}

export interface FetcherState {
  status: FetcherStatus
  response?: FetcherResponse
  error?: any
}

interface InternalHeaderForFields {
  key: string
  label: string
  sortable: boolean
  hidable: boolean
}

interface InternalHeaderForActions {
  key: string
  hideLabel: boolean
}

export type InternalHeader = InternalHeaderForFields | InternalHeaderForActions

export interface TableSortParams {
  prevKey: string
  sortColumnKey: string
  sortColumnOrder: 'asc' | 'desc'
}

export type TableErrorMessage = { title?: string, message?: string } | null

export interface TableStateParams {
  state: TableState
  hasData: boolean
}

export interface EntityBaseTableStateParams extends TableStateParams {
  query: string
}
