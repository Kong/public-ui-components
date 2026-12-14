import { describe, it, expect } from 'vitest'
import useFetchUrlBuilder from '../useFetchUrlBuilder'

import type { KongManagerConfig, KonnectConfig } from 'src/types'
import type { TableDataFetcherParams } from '@kong/kongponents'

describe('useFetchUrlBuilder()', () => {
  it('should apply correct query schema for kongManager when isExactMatch is not activated', () => {
    const config = {
      apiBaseUrl: '/',
      app: 'kongManager',
      workspace: 'default',
      isExactMatch: false,
    } as KongManagerConfig

    const builder = useFetchUrlBuilder(config, 'http://foo.bar/entity')

    const query: TableDataFetcherParams = {
      page: 1,
      pageSize: 10,
      offset: '0',
      sortColumnKey: 'name',
      sortColumnOrder: 'asc',
      query: 'name=baz',
    }

    expect(builder(query)).toBe('http://foo.bar/entity?name=baz&sort_by=name&size=10')
  })

  it('should apply correct query schema for kongManager when isExactMatch activated', () => {
    const config = {
      apiBaseUrl: '/',
      app: 'kongManager',
      workspace: 'default',
      isExactMatch: true,
    } as KongManagerConfig

    const builder = useFetchUrlBuilder(config, 'http://foo.bar/entity')

    const query: TableDataFetcherParams = {
      page: 1,
      pageSize: 10,
      offset: '0',
      sortColumnKey: 'name',
      sortColumnOrder: 'asc',
      query: 'testQuery',
    }

    expect(builder(query)).toBe('http://foo.bar/entity/testQuery')
  })

  it('should apply correct query schema for konnect when isExactMatch is not activated', () => {
    const config = {
      apiBaseUrl: '/',
      app: 'konnect',
      controlPlaneId: 'default',
    } as KonnectConfig

    const builder = useFetchUrlBuilder(config, 'http://foo.bar/entity')

    const query: TableDataFetcherParams = {
      page: 1,
      pageSize: 10,
      offset: '0',
      sortColumnKey: 'name',
      sortColumnOrder: 'asc',
      query: 'testQuery',
    }

    expect(builder(query)).toBe('http://foo.bar/entity?filter[name][contains]=testQuery')
  })

  it('should send size and the offset cursor on every page of a konnect /search request', () => {
    const config = {
      apiBaseUrl: '/',
      app: 'konnect',
      controlPlaneId: 'default',
    } as KonnectConfig

    const builder = useFetchUrlBuilder(config, 'http://foo.bar/core-entities/default/routes/search')
    const firstPage = new URL(builder({ page: 1, pageSize: 50, query: 'baz' } as TableDataFetcherParams))
    const nextPage = new URL(builder({ page: 2, pageSize: 50, offset: 'abc', query: 'baz' } as TableDataFetcherParams))

    expect(firstPage.searchParams.get('filter[name][contains]')).toBe('baz')
    expect(firstPage.searchParams.get('size')).toBe('50')
    expect(firstPage.searchParams.has('offset')).toBe(false)
    expect(nextPage.searchParams.get('filter[name][contains]')).toBe('baz')
    expect(nextPage.searchParams.get('size')).toBe('50')
    expect(nextPage.searchParams.get('offset')).toBe('abc')
  })

  it('should apply correct query schema for konnect when isExactMatch activated', () => {
    const config = {
      apiBaseUrl: '/',
      app: 'konnect',
      controlPlaneId: 'default',
      isExactMatch: true,
    } as KonnectConfig

    const builder = useFetchUrlBuilder(config, 'http://foo.bar/entity')

    const query: TableDataFetcherParams = {
      page: 1,
      pageSize: 10,
      offset: '0',
      sortColumnKey: 'name',
      sortColumnOrder: 'asc',
      query: 'testQuery',
    }

    expect(builder(query)).toBe('http://foo.bar/entity/testQuery')
  })

  it('should apply fuzzy multi-field passthrough for konnect when isExactMatch is explicitly false', () => {
    const config = {
      apiBaseUrl: '/',
      app: 'konnect',
      controlPlaneId: 'default',
      isExactMatch: false,
    } as KonnectConfig

    const builder = useFetchUrlBuilder(config, 'http://foo.bar/entity')

    const query: TableDataFetcherParams = {
      page: 1,
      pageSize: 10,
      offset: '0',
      query: 'filter[name][contains]=foo&filter[enabled]=true',
    }

    expect(builder(query)).toBe('http://foo.bar/entity?filter%5Bname%5D%5Bcontains%5D=foo&filter%5Benabled%5D=true&size=10')
  })

  it('should preserve base URL query params in the exact match URL for konnect', () => {
    const config = {
      apiBaseUrl: '/',
      app: 'konnect',
      controlPlaneId: 'default',
      isExactMatch: true,
    } as KonnectConfig

    const builder = useFetchUrlBuilder(config, 'http://foo.bar/entity?list_consumers=false')

    const query: TableDataFetcherParams = {
      page: 1,
      pageSize: 10,
      offset: '0',
      sortColumnKey: 'name',
      sortColumnOrder: 'asc',
      query: 'test-id',
    }

    expect(builder(query)).toBe('http://foo.bar/entity/test-id?list_consumers=false')
  })
})
