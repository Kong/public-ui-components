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

  it('resolves a 404 on an ID lookup and shows no results', async () => {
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
})
