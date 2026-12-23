import type { SelectItem, SelectFilterFunctionParams } from '@kong/kongponents'
import type { Field } from './index'

/** Base filter configuration */
interface BaseFilterConfig {
  /**
   * Picks the filter UI only: `true` is a single text input, `false` is the filter menu with a field per column.
   * Whether the list does an exact lookup or a search is decided by the list config's own `isExactMatch`.
   * See "Search and `isExactMatch`" in packages/entities/README.md.
   */
  isExactMatch: boolean
}

/**
 * Exact match filter configuration
 * FIXME: "Exact match" here is no longer accurate, in reality it works as an indicator
 * to use a single input field for filtering.
 */
export interface ExactMatchFilterConfig extends BaseFilterConfig {
  isExactMatch: true
  /** Placeholder for the exact match filter input */
  placeholder: string
}

/** Fuzzy match filter fields */
export interface FilterFields {
  [key: string]: Field
}

/** Fuzzy match filter schema */
export interface FilterSchema {
  [key: string]: {
    /** Used in the filter dropdown to determine the type of input */
    type: 'select' | 'number' | 'text'
    /** Support customizing the filter function of the select input. */
    filterFunction?: (params: SelectFilterFunctionParams<string | number>) => SelectItem[]
    /** Options for the select input, only used if type is 'select' */
    values?: string[] | SelectItem[]
    /** Allow users to create custom items in the select input, only used if type is 'select' */
    enableItemCreation?: boolean
  }
}

/**
 * Fuzzy match filter configuration
 * FIXME: "Fuzzy match" here is no longer accurate, in reality it works as an indicator
 * to use a relatively complex form for filtering.
 */
export interface FuzzyMatchFilterConfig extends BaseFilterConfig {
  isExactMatch: false
  /** Fuzzy match filter fields */
  fields: FilterFields
  /** Fuzzy match filter schema */
  schema: FilterSchema
}
