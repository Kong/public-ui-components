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

  describe('single search input', () => {
    const konnectConfig = {
      apiBaseUrl: '/',
      app: 'konnect',
      controlPlaneId: 'default',
    } as KonnectConfig

    it('should ignore whitespace around the name filter', () => {
      const builder = useFetchUrlBuilder(konnectConfig, 'http://foo.bar/core-entities/default/upstreams/search')
      const url = new URL(builder({ page: 1, pageSize: 10, query: '  my-upstream \t' } as TableDataFetcherParams))

      expect(url.searchParams.get('filter[name][contains]')).toBe('my-upstream')
    })

    it('should not filter when the query is only whitespace', () => {
      const builder = useFetchUrlBuilder(konnectConfig, 'http://foo.bar/core-entities/default/upstreams/search')
      const url = new URL(builder({ page: 1, pageSize: 10, query: '   ' } as TableDataFetcherParams))

      expect(url.searchParams.has('filter[name][contains]')).toBe(false)
      expect(url.pathname).toBe('/core-entities/default/upstreams/search')
    })

    it.each(['a+b', 'a#b', 'a&size=1', '100%', 'a b'])('should send %s in the name filter as typed', (query) => {
      const builder = useFetchUrlBuilder(konnectConfig, 'http://foo.bar/core-entities/default/upstreams/search')
      const url = new URL(builder({ page: 1, pageSize: 10, query } as TableDataFetcherParams))

      expect(url.searchParams.get('filter[name][contains]')).toBe(query)
      expect(url.searchParams.get('size')).toBe('10')
      expect(url.hash).toBe('')
    })

    it('should trim and encode the exact match path segment', () => {
      const builder = useFetchUrlBuilder({ ...konnectConfig, isExactMatch: true }, 'http://foo.bar/entity?list_consumers=false')
      const url = new URL(builder({ page: 1, pageSize: 10, query: ' a/b#c ' } as TableDataFetcherParams))

      expect(url.pathname).toBe('/entity/a%2Fb%23c')
      expect(url.search).toBe('?list_consumers=false')
    })

    it('should leave the fuzzy filter query untouched', () => {
      const builder = useFetchUrlBuilder({
        apiBaseUrl: '/',
        app: 'kongManager',
        workspace: 'default',
        isExactMatch: false,
      } as KongManagerConfig, 'http://foo.bar/entity')

      expect(builder({ page: 1, pageSize: 10, query: 'name=baz' } as TableDataFetcherParams)).toBe('http://foo.bar/entity?name=baz&size=10')
    })
  })
})
