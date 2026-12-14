import { describe, expect, it } from 'vitest'
import { findPartialAt, getRedisPartialPaths, isPartialAt, setPartialAt } from './redis-partials'

describe('getRedisPartialPaths', () => {
  it('returns every Redis partial path, in the order of the schema', () => {
    expect(getRedisPartialPaths({
      'redis-ce': ['config.brute_force_protection.redis'],
      'redis-ee': ['config.principals_cache.redis'],
    })).toEqual([
      { type: 'redis-ce', path: 'config.brute_force_protection.redis' },
      { type: 'redis-ee', path: 'config.principals_cache.redis' },
    ])
  })

  it('returns every path of a partial type', () => {
    expect(getRedisPartialPaths({ 'redis-ee': ['config.a.redis', 'config.b.redis'] })).toEqual([
      { type: 'redis-ee', path: 'config.a.redis' },
      { type: 'redis-ee', path: 'config.b.redis' },
    ])
  })

  it('ignores the partial types that are not Redis', () => {
    expect(getRedisPartialPaths({
      'vault': ['config.vault'],
      'redis-ee': ['config.redis'],
    })).toEqual([{ type: 'redis-ee', path: 'config.redis' }])
  })

  it('returns no paths without supported partials', () => {
    expect(getRedisPartialPaths(undefined)).toEqual([])
    expect(getRedisPartialPaths(null)).toEqual([])
    expect(getRedisPartialPaths({})).toEqual([])
  })
})

describe('isPartialAt', () => {
  it('matches a partial by its path', () => {
    expect(isPartialAt({ id: 'p1', path: 'config.a.redis' }, 'config.a.redis', 2)).toBe(true)
    expect(isPartialAt({ id: 'p1', path: 'config.a.redis' }, 'config.b.redis', 2)).toBe(false)
    expect(isPartialAt({ id: 'p1', path: 'config.a.redis' }, 'config.b.redis', 1)).toBe(false)
  })

  it('links a partial without a path at the only path', () => {
    expect(isPartialAt({ id: 'p1' }, 'config.redis', 1)).toBe(true)
    expect(isPartialAt({ id: 'p1', path: null }, 'config.redis', 1)).toBe(true)
  })

  it('does not link a partial without a path at any of several paths', () => {
    expect(isPartialAt({ id: 'p1' }, 'config.a.redis', 2)).toBe(false)
  })
})

describe('findPartialAt', () => {
  it('finds the partial at the path', () => {
    const partials = [{ id: 'p1', path: 'config.a.redis' }, { id: 'p2', path: 'config.b.redis' }]
    expect(findPartialAt(partials, 'config.b.redis', 2)).toEqual({ id: 'p2', path: 'config.b.redis' })
    expect(findPartialAt(partials, 'config.c.redis', 2)).toBeUndefined()
  })

  it('finds nothing without partials', () => {
    expect(findPartialAt(undefined, 'config.redis', 1)).toBeUndefined()
    expect(findPartialAt(null, 'config.redis', 1)).toBeUndefined()
  })
})

describe('setPartialAt', () => {
  describe('with one path', () => {
    it('links a partial without its path', () => {
      expect(setPartialAt(undefined, 'config.redis', 'p1', 1)).toEqual([{ id: 'p1' }])
    })

    it('replaces the linked partial', () => {
      expect(setPartialAt([{ id: 'p1', name: 'one', path: 'config.redis' }], 'config.redis', 'p2', 1)).toEqual([{ id: 'p2' }])
    })

    it('unlinks the partial', () => {
      expect(setPartialAt([{ id: 'p1' }], 'config.redis', undefined, 1)).toEqual([])
    })
  })

  describe('with several paths', () => {
    it('links a partial with its path, keeping the partials at the other paths', () => {
      expect(setPartialAt([{ id: 'p1', path: 'config.a.redis' }], 'config.b.redis', 'p2', 2)).toEqual([
        { id: 'p1', path: 'config.a.redis' },
        { id: 'p2', path: 'config.b.redis' },
      ])
    })

    it('replaces the partial at the path in its place', () => {
      expect(setPartialAt([
        { id: 'p1', path: 'config.a.redis' },
        { id: 'p2', path: 'config.b.redis' },
      ], 'config.a.redis', 'p3', 2)).toEqual([
        { id: 'p3', path: 'config.a.redis' },
        { id: 'p2', path: 'config.b.redis' },
      ])
    })

    it('unlinks only the partial at the path', () => {
      expect(setPartialAt([
        { id: 'p1', path: 'config.a.redis' },
        { id: 'p2', path: 'config.b.redis' },
      ], 'config.a.redis', undefined, 2)).toEqual([{ id: 'p2', path: 'config.b.redis' }])
    })
  })
})
