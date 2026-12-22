import { computed, ref, toValue } from 'vue'
import type { MaybeRefOrGetter, Ref } from 'vue'
import type {
  FetcherIdLookup,
  FetcherResponse,
  FetcherState,
  KongManagerBaseTableConfig,
  KonnectBaseTableConfig,
  MaybeRef,
} from '../types'
import { FetcherStatus } from '../types'
import useAxios from './useAxios'
import useFetchUrlBuilder from './useFetchUrlBuilder'
import { getIdLookupQuery } from '../utils/id-lookup'
import type { TableDataFetcherParams } from '@kong/kongponents'

// Store cacheIdentifier => fetcherCacheKey globally so that the cache is persisted during the session
const cacheKeys = new Map<string, Ref<number>>()

export default function useFetcher(
  configRef: MaybeRefOrGetter<KonnectBaseTableConfig | KongManagerBaseTableConfig>,
  baseUrl: MaybeRef<string>,
  /**
   * Special handling for a response structure with a different base key for the data array like
   * { consumers: [{ ... }] }
   * instead of the standard the majority of the endpoints have
   * { data: [{ ... }] }
   */
  dataKeyNameRef?: MaybeRefOrGetter<string | undefined>,
  /**
   * Fetch the entity by its ID when the query is a whole ID (Konnect only).
   */
  idLookupRef?: MaybeRefOrGetter<FetcherIdLookup | undefined>,
) {
  const initialLoad = ref<boolean>(true)
  const config = toValue(configRef)

  const { axiosInstance } = useAxios(config.axiosRequestConfig)
  const buildFetchUrl = useFetchUrlBuilder(configRef, baseUrl)
  const buildItemUrl = useFetchUrlBuilder(
    () => ({ ...toValue(configRef), isExactMatch: true }),
    computed(() => toValue(idLookupRef)?.url ?? ''),
  )

  /** The ID to fetch directly, read from this request's own query */
  const getLookupId = (query?: string): string | undefined => {
    const idLookup = toValue(idLookupRef)
    const currentConfig = toValue(configRef)
    // `isExactMatch: true` already fetches `{url}/{query}`
    if (!query || !idLookup?.url || currentConfig.app !== 'konnect' || currentConfig.isExactMatch === true) {
      return undefined
    }

    return (idLookup.getId ?? getIdLookupQuery)(query)
  }

  const state = ref<FetcherState>({
    status: FetcherStatus.Idle,
  })

  const fetcher = async (fetcherParams: TableDataFetcherParams): Promise<FetcherResponse> => {
    const idLookup = toValue(idLookupRef)
    const lookupId = getLookupId(fetcherParams.query)
    const dataKeyName = (lookupId ? idLookup?.dataKey : toValue(dataKeyNameRef)) || 'data'
    try {
      state.value = initialLoad.value ? { status: FetcherStatus.InitialLoad } : { status: FetcherStatus.Loading }
      initialLoad.value = false

      const requestUrl = lookupId
        ? buildItemUrl({ ...fetcherParams, query: lookupId, page: 1 })
        : withFilterPagination(buildFetchUrl(fetcherParams), fetcherParams)

      // Both an ID lookup and an exact-match query request a single entity, so a 404 means "no results".
      // Resolve it instead of rejecting so that host app interceptors don't treat it as a missing page.
      const isItemLookup = !!lookupId || (!!fetcherParams.query && toValue(configRef).isExactMatch === true)
      const res = await axiosInstance.get(requestUrl, isItemLookup ? { validateStatus: acceptNotFound(axiosInstance.defaults.validateStatus) } : undefined)
      if (isItemLookup && res.status === 404) {
        const response = { data: [], total: 0 }
        state.value = { status: FetcherStatus.NoResults, response }
        return response
      }

      // If the host app treats 4xx and 5xx responses as resolved through its validateStatus,
      // we need to throw the error to trigger the catch block
      // because we still need to show the error UI accordingly.
      if (res.status >= 400) {
        throw res
      }

      const data = res.data
      const dataKey = (dataKeyName && dataKeyName.replace(/[^\w-_]/gi, ''))
      let tableData


      if (data[dataKey]) {
        tableData = Array.isArray(data[dataKey]) ? data[dataKey] : [data[dataKey]]
      } else if (Array.isArray(data)) {
        // An array of object is returned
        tableData = data
      } else {
        // Single object is returned, so wrap in an array
        tableData = Object.keys(data).length ? [data] : []
      }

      const lookupFilter = lookupId ? idLookup?.filter : undefined
      if (lookupFilter) {
        const query = fetcherParams.query ?? ''
        tableData = tableData.filter((row: Record<string, any>) => lookupFilter(row, query))
      }

      const response = {
        data: tableData,
        total: tableData.length,
        ...(data.offset
          ? {
            pagination: {
              offset: data.offset,
            },
          }
          : null),
      }

      if (response.data.length === 0 && !fetcherParams.query) {
        state.value = {
          status: FetcherStatus.NoRecords,
          response,
        }
      } else {
        state.value = {
          status: FetcherStatus.Idle,
          response,
        }
      }

      return response
    } catch (error: any) {
      const response = {
        data: [],
        total: 0,
      }

      // If response is 404, and there is a filterQuery, show no results instead of error
      if (fetcherParams.query && (error.response?.status === 404 || error.status === 404)) {
        state.value = {
          status: FetcherStatus.NoResults,
          response,
          error: error.response ? error : { response: error },
        }

        return response
      }

      state.value = {
        status: FetcherStatus.Error,
        response,
        error: error.response ? error : { response: error },
      }

      return response
    }
  }

  const cacheId = config.cacheIdentifier
  const fetcherCacheKey = useFetcherCacheKey(cacheId)

  return { fetcher, fetcherState: state, fetcherCacheKey }
}

/**
 * Extend a `validateStatus` so that a 404 response resolves as well.
 */
export function acceptNotFound(validateStatus?: ((status: number) => boolean) | null): (status: number) => boolean {
  return (status: number) => status === 404 || (validateStatus ? validateStatus(status) : status >= 200 && status < 300)
}

/**
 * Add `page[size]`/`page[number]` to a name-filtered request.
 *
 * Konnect `/search` endpoints (KSearch) ignore these params and page with `size` and an
 * `offset` cursor instead, which the url builder adds, so `/search` requests are left as-is.
 */
export function withFilterPagination(requestUrl: string, { pageSize, page }: TableDataFetcherParams): string {
  if (!requestUrl.includes('filter[name]')) {
    return requestUrl
  }

  try {
    if (new URL(requestUrl, window.location.origin).pathname.endsWith('/search')) {
      return requestUrl
    }
  } catch {
    // Not a parseable URL: fall through to the legacy behavior
  }

  return `${requestUrl}&page[size]=${pageSize}&page[number]=${page}`
}

export function useFetcherCacheKey(cacheId?: string) {
  if (cacheId) {
    let key = cacheKeys.get(cacheId)
    if (!key) {
      key = ref(1)
      cacheKeys.set(cacheId, key)
    }
    return key
  }

  return ref(1)
}
