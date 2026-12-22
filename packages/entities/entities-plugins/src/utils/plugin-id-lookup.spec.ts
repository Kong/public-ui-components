import { describe, it, expect } from 'vitest'
import { getPluginIdLookup, matchesPluginFilter } from './plugin-id-lookup'
import type { EntityRow } from '../types'

const id = '00d6b886-e8a9-445e-bab3-ecf6db908d8f'
const routeId = '5f3c1e2a-0b6d-4c8e-9a71-2d4b6e8f0a13'

const plugin = (overrides: Partial<EntityRow> = {}): EntityRow => ({
  id,
  name: 'rate-limiting',
  config: {},
  created_at: 0,
  enabled: true,
  protocols: ['http'],
  tags: ['team-a'],
  ...overrides,
})

const query = (params: Record<string, string>): string => new URLSearchParams({ 'filter[name][contains]': id, ...params }).toString()

describe('getPluginIdLookup', () => {
  it('returns the search text when it is a whole UUID', () => {
    expect(getPluginIdLookup(query({ 'filter[enabled]': 'true' }))).toBe(id)
  })

  it('ignores a name search, a partial ID and an empty query', () => {
    expect(getPluginIdLookup('filter[name][contains]=rate')).toBeUndefined()
    expect(getPluginIdLookup('filter[name][contains]=00d6b886')).toBeUndefined()
    expect(getPluginIdLookup('')).toBeUndefined()
    expect(getPluginIdLookup(undefined)).toBeUndefined()
  })

  it('ignores filters without search text', () => {
    expect(getPluginIdLookup('filter[enabled]=true')).toBeUndefined()
  })
})

describe('matchesPluginFilter', () => {
  it('matches when only the ID is searched', () => {
    expect(matchesPluginFilter(plugin(), query({}))).toBe(true)
  })

  it('applies the scope filter, treating a plugin without scoped entities as global', () => {
    expect(matchesPluginFilter(plugin(), query({ 'filter[scope][oeq]': 'global' }))).toBe(true)
    expect(matchesPluginFilter(plugin(), query({ 'filter[scope][oeq]': 'route,service' }))).toBe(false)
    expect(matchesPluginFilter(plugin({ route: { id: routeId } }), query({ 'filter[scope][oeq]': 'route,service' }))).toBe(true)
    expect(matchesPluginFilter(plugin({ route: { id: routeId } }), query({ 'filter[scope][oeq]': 'global' }))).toBe(false)
  })

  it('applies the status filter', () => {
    expect(matchesPluginFilter(plugin(), query({ 'filter[enabled]': 'true' }))).toBe(true)
    expect(matchesPluginFilter(plugin(), query({ 'filter[enabled]': 'false' }))).toBe(false)
  })

  it('matches any of the tags', () => {
    expect(matchesPluginFilter(plugin(), query({ tags: 'team-b/team-a' }))).toBe(true)
    expect(matchesPluginFilter(plugin(), query({ tags: 'team-b' }))).toBe(false)
    expect(matchesPluginFilter(plugin({ tags: null }), query({ tags: 'team-a' }))).toBe(false)
  })

  it('keeps a nested list to its own entity', () => {
    expect(matchesPluginFilter(plugin({ route: { id: routeId } }), query({ 'filter[route][eq]': routeId }))).toBe(true)
    expect(matchesPluginFilter(plugin({ route_id: routeId }), query({ 'filter[route][eq]': routeId }))).toBe(true)
    expect(matchesPluginFilter(plugin(), query({ 'filter[route][eq]': routeId }))).toBe(false)
  })
})
