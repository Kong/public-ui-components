import { describe, it, expect } from 'vitest'
import { withFilterPagination } from '../useFetcher'

import type { TableDataFetcherParams } from '@kong/kongponents'

const params = { page: 2, pageSize: 50, offset: 'abc' } as TableDataFetcherParams

describe('withFilterPagination()', () => {
  it('sends size to a /search endpoint instead of page[size]/page[number]', () => {
    const url = 'http://foo.bar/core-entities/default/routes/search?filter[name][contains]=baz&offset=abc'

    expect(withFilterPagination(url, params)).toBe(`${url}&size=50`)
  })

  it('does not add a second size to a /search endpoint that already has one', () => {
    const url = 'http://foo.bar/core-entities/plugins/search?filter[name][contains]=baz&size=50'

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
