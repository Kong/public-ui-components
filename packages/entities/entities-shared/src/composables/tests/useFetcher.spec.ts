import { describe, it, expect, vi, beforeEach } from 'vitest'
import useFetcher, { acceptNotFound, withFilterPagination } from '../useFetcher'
import { FetcherStatus } from '../../types'
import type { KonnectBaseTableConfig } from '../../types'

const { mockGet } = vi.hoisted(() => ({ mockGet: vi.fn() }))

vi.mock('../useAxios', () => ({
  default: () => ({
    axiosInstance: { get: mockGet, defaults: {} },
  }),
}))

import type { TableDataFetcherParams } from '@kong/kongponents'

const params = { page: 2, pageSize: 50, offset: 'abc' } as TableDataFetcherParams

describe('withFilterPagination()', () => {
  it('leaves a /search request as-is, since KSearch ignores page[size]/page[number]', () => {
    const url = 'http://foo.bar/core-entities/default/routes/search?filter[name][contains]=baz&size=50'

    expect(withFilterPagination(url, params)).toBe(url)
  })

  it('keeps page[size]/page[number] for a name-filtered request to a non-search endpoint', () => {
    const url = 'http://foo.bar/core-entities/certificates?filter[name][contains]=baz'

    expect(withFilterPagination(url, params)).toBe(`${url}&page[size]=50&page[number]=2`)
  })

  it('leaves a request without a name filter unchanged', () => {
    const url = 'http://foo.bar/core-entities/routes?size=50'

    expect(withFilterPagination(url, params)).toBe(url)
  })
})

describe('acceptNotFound()', () => {
  it('accepts a 404 and 2xx statuses by default', () => {
    const validate = acceptNotFound()
    expect(validate(200)).toBe(true)
    expect(validate(404)).toBe(true)
    expect(validate(400)).toBe(false)
    expect(validate(500)).toBe(false)
  })

  it('keeps the statuses accepted by the given validateStatus', () => {
    const validate = acceptNotFound((status: number) => status === 403 || status === 200)
    expect(validate(403)).toBe(true)
    expect(validate(404)).toBe(true)
    expect(validate(201)).toBe(false)
  })
})

describe('useFetcher()', () => {
  const config: KonnectBaseTableConfig = {
    app: 'konnect',
    controlPlaneId: 'cp-id',
    apiBaseUrl: '/api',
    createRoute: 'create',
    getViewRoute: () => 'view',
    getEditRoute: () => 'edit',
  }
  const fetchParams = { page: 1, pageSize: 30 } as TableDataFetcherParams

  beforeEach(() => {
    mockGet.mockReset()
  })

  it('resolves a 404 on an exact-match query and shows no results', async () => {
    mockGet.mockResolvedValue({ status: 404, data: { message: 'Not found' } })
    const { fetcher, fetcherState } = useFetcher({ ...config, isExactMatch: true }, '/api/routes')

    const response = await fetcher({ ...fetchParams, query: 'missing-id' })

    const [url, options] = mockGet.mock.calls[0]
    expect(url).toContain('/api/routes/missing-id')
    expect(options.validateStatus(404)).toBe(true)
    expect(options.validateStatus(500)).toBe(false)
    expect(response).toEqual({ data: [], total: 0 })
    expect(fetcherState.value.status).toBe(FetcherStatus.NoResults)
  })

  it('keeps the default status handling for a name search', async () => {
    mockGet.mockResolvedValue({ status: 200, data: { data: [] } })
    const { fetcher } = useFetcher(config, '/api/routes')

    await fetcher({ ...fetchParams, query: 'route' })

    expect(mockGet.mock.calls[0][1]).toBeUndefined()
  })

  it('keeps the default status handling without a query', async () => {
    mockGet.mockResolvedValue({ status: 200, data: { data: [] } })
    const { fetcher } = useFetcher({ ...config, isExactMatch: true }, '/api/routes')

    await fetcher(fetchParams)

    expect(mockGet.mock.calls[0][1]).toBeUndefined()
  })

  describe('ID lookup', () => {
    const id = '00d6b886-e8a9-445e-bab3-ecf6db908d8f'
    const lookup = { url: '/api/routes' }

    it('fetches a whole ID from the item endpoint instead of searching', async () => {
      mockGet.mockResolvedValue({ status: 200, data: { id, name: 'route' } })
      const { fetcher, fetcherState } = useFetcher(config, '/api/routes/search', undefined, lookup)

      const response = await fetcher({ ...fetchParams, query: ` ${id.toUpperCase()} ` })

      const [url, options] = mockGet.mock.calls[0]
      expect(url).toBe(`${window.location.origin}/api/routes/${id}`)
      expect(options.validateStatus(404)).toBe(true)
      expect(response).toEqual({ data: [{ id, name: 'route' }], total: 1 })
      expect(fetcherState.value.status).toBe(FetcherStatus.Idle)
    })

    it('shows no results for a missing ID without an error', async () => {
      mockGet.mockResolvedValue({ status: 404, data: { message: 'Not found' } })
      const { fetcher, fetcherState } = useFetcher(config, '/api/routes/search', undefined, lookup)

      const response = await fetcher({ ...fetchParams, query: id })

      expect(response).toEqual({ data: [], total: 0 })
      expect(fetcherState.value).toEqual({ status: FetcherStatus.NoResults, response })
    })

    it('searches a partial ID by name', async () => {
      mockGet.mockResolvedValue({ status: 200, data: { data: [] } })
      const { fetcher } = useFetcher(config, '/api/routes/search', undefined, lookup)

      await fetcher({ ...fetchParams, query: id.slice(0, 8) })

      const [url, options] = mockGet.mock.calls[0]
      expect(decodeURIComponent(url)).toContain(`/api/routes/search?filter[name][contains]=${id.slice(0, 8)}`)
      expect(options).toBeUndefined()
    })

    it('keeps the static params of the lookup URL and reads the entity from its data key', async () => {
      mockGet.mockResolvedValue({ status: 200, data: { consumer_group: { id }, consumers: [{ id: 'c' }] } })
      const { fetcher } = useFetcher(config, '/api/consumer_groups', 'consumer_groups', {
        url: '/api/consumer_groups?list_consumers=false',
        dataKey: 'consumer_group',
      })

      const response = await fetcher({ ...fetchParams, query: id })

      expect(mockGet.mock.calls[0][0]).toBe(`${window.location.origin}/api/consumer_groups/${id}?list_consumers=false`)
      expect(response.data).toEqual([{ id }])
    })

    it('reads the ID with getId and drops an entity the filter rejects', async () => {
      mockGet.mockResolvedValue({ status: 200, data: { id, enabled: false } })
      const getId = vi.fn(() => id)
      const filter = vi.fn((row: Record<string, any>) => row.enabled === true)
      const { fetcher } = useFetcher(config, '/api/plugins/search', undefined, { url: '/api/plugins', getId, filter })

      const response = await fetcher({ ...fetchParams, query: 'filter[enabled]=true' })

      expect(getId).toHaveBeenCalledWith('filter[enabled]=true')
      expect(filter).toHaveBeenCalledWith({ id, enabled: false }, 'filter[enabled]=true')
      expect(mockGet.mock.calls[0][0]).toBe(`${window.location.origin}/api/plugins/${id}`)
      expect(response).toEqual({ data: [], total: 0 })
    })

    it.each([
      ['an exact-match config', { ...config, isExactMatch: true }, `/api/routes/search/${id}`],
      // Kong Manager's default fuzzy filter, so only the app guard skips the lookup
      ['Kong Manager', { app: 'kongManager', apiBaseUrl: '/kong-manager', createRoute: 'create', getViewRoute: () => 'view', getEditRoute: () => 'edit', isExactMatch: false }, `/api/routes/search?${id}=`],
    ])('leaves the lookup to %s', async (_label, tableConfig, path) => {
      mockGet.mockResolvedValue({ status: 200, data: { id } })
      const { fetcher } = useFetcher(tableConfig as KonnectBaseTableConfig, '/api/routes/search', undefined, { url: '/api/other' })

      await fetcher({ ...fetchParams, query: id })

      expect(mockGet.mock.calls[0][0]).toContain(path)
      expect(mockGet.mock.calls[0][0]).not.toContain('/api/other')
    })
  })
})
