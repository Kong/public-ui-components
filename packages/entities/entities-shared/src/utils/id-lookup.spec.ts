import { describe, it, expect } from 'vitest'
import { getIdLookupQuery } from './id-lookup'

describe('getIdLookupQuery', () => {
  const id = '00d6b886-e8a9-445e-bab3-ecf6db908d8f'

  it('returns a whole UUID', () => {
    expect(getIdLookupQuery(id)).toBe(id)
  })

  it('accepts upper case and surrounding whitespace, and returns the canonical form', () => {
    expect(getIdLookupQuery(` ${id.toUpperCase()}\n`)).toBe(id)
  })

  it.each([
    ['empty', ''],
    ['undefined', undefined],
    ['null', null],
    ['a name', 'my-service'],
    ['a partial UUID', '00d6b886-e8a9'],
    ['a UUID inside other text', `plugin-${id}`],
    ['a UUID with a trailing character', `${id}0`],
  ])('ignores %s', (_label, query) => {
    expect(getIdLookupQuery(query)).toBeUndefined()
  })
})
