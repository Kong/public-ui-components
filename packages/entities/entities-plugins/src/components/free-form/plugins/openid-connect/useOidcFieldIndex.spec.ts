import { describe, expect, it } from 'vitest'
import { UNMAPPED_GROUP_ID, buildFieldIndex, countByGroup, highlightRanges, isFieldModified, searchFields } from './useOidcFieldIndex'
import schemaOidc from '../../../../../fixtures/schemas/oidc'

import type { RecordFieldSchema } from '@kong-ui-public/freeform'
import type { IndexedField } from './useOidcFieldIndex'

/**
 * The pure half of the field index, against the real schema fixture.
 *
 * What these guard: the grouped layout's nav badges, its Modified/Required
 * chips and its search results are all projections of this one list. A leaf the
 * walk misses is a field the redesigned form never renders; a leaf whose
 * `qualifiedLabel` does not name its ancestors is a search result the user
 * cannot tell apart from five others reading "Port".
 */

const configSchema = (schemaOidc as any).fields
  .find((field: Record<string, any>) => 'config' in field)
  .config as RecordFieldSchema

const index: IndexedField[] = buildFieldIndex(configSchema)

const byPath = (path: string): IndexedField => {
  const field = index.find(entry => entry.path === path)
  if (!field) {
    throw new Error(`no indexed field at "${path}"`)
  }
  return field
}

describe('buildFieldIndex', () => {
  it('walks the config record into one entry per renderable leaf', () => {
    // REDESIGN.md §7.4. The figure is asserted rather than described because a
    // change to it means the walk's rules changed — records multiplied by array
    // items, or a record type newly treated as a leaf.
    expect(index.length).toBe(352)
  })

  it('emits each leaf once', () => {
    const paths = index.map(field => field.path)
    expect(paths.length).toBe(new Set(paths).size)
  })

  it('keeps schema order', () => {
    const topLevelKeys = index.map(field => field.key)
    const schemaKeys: string[] = configSchema.fields.map(field => Object.keys(field)[0])
    // Each top-level key's leaves are contiguous, and the keys appear in schema
    // order: the group view renders fields in the order it reads them.
    const firstSeen = [...new Set(topLevelKeys)]
    expect(firstSeen).toEqual(schemaKeys.filter(key => firstSeen.includes(key)))
  })

  it('maps every leaf to a taxonomy group', () => {
    const unmapped = index.filter(field => field.groupId === UNMAPPED_GROUP_ID)
    expect(unmapped.map(field => field.path), 'config fields with no taxonomy bucket').toEqual([])
  })

  it('points formPath at the field under config', () => {
    expect(byPath('issuer').formPath).toBe('config.issuer')
    expect(byPath('redis.host').formPath).toBe('config.redis.host')
  })

  it('attributes a nested leaf to its top-level key, not its parent record', () => {
    expect(byPath('redis.sentinel_nodes.port').key).toBe('redis')
    expect(byPath('redis.sentinel_nodes.port').groupId).toBe('sessions')
    expect(byPath('redis.sentinel_nodes.port').subsectionId).toBe('storage')
  })

  it('recurses into array-of-record elements once, without an index segment', () => {
    const sentinelNodeLeaves = index.filter(field => field.path.startsWith('redis.sentinel_nodes.'))
    expect(sentinelNodeLeaves.map(field => field.path)).toEqual([
      'redis.sentinel_nodes.host',
      'redis.sentinel_nodes.port',
    ])
  })

  it('stops at scalar arrays and maps', () => {
    // `scopes` is a set of strings — one tag input, one leaf.
    expect(index.filter(field => field.path.startsWith('scopes'))
      .map(field => field.path)).toContain('scopes')
    expect(index.some(field => field.path.startsWith('scopes.'))).toBe(false)
  })

  it('reads required from the leaf schema', () => {
    expect(byPath('issuer').required).toBe(true)
    expect(byPath('client_id').required).toBe(false)
  })
})

describe('labels', () => {
  it('humanizes a leaf name through the framework acronym dictionary', () => {
    expect(byPath('ssl_verify').label).toBe('SSL verify')
    expect(byPath('redis.port').label).toBe('Port')
  })

  it('applies the overrides, keyed by the full config-relative path', () => {
    expect(byPath('cache_ttl').label).toBe('Cache TTL (seconds)')
    expect(byPath('redis.cloud_authentication.aws_access_key_id').label).toBe('AWS access key ID')
    expect(byPath('redis.cloud_authentication.aws_secret_access_key').label).toBe('AWS secret access key')
    expect(byPath('cluster_cache_redis.cloud_authentication.aws_assume_role_arn').label).toBe('AWS assume role ARN')
  })

  it('qualifies a nested label with its full ancestor chain', () => {
    expect(byPath('redis.cloud_authentication.aws_access_key_id').qualifiedLabel)
      .toBe('Redis › Cloud authentication › AWS access key ID')
    expect(byPath('redis.sentinel_nodes.port').qualifiedLabel)
      .toBe('Redis › Sentinel nodes › Port')
  })

  it('leaves a top-level leaf qualified by itself alone', () => {
    expect(byPath('issuer').qualifiedLabel).toBe('Issuer')
  })

  it('disambiguates every leaf labelled "Port"', () => {
    const ports = index.filter(field => field.label === 'Port')
    // REDESIGN.md §7.4: six of them, three sharing both group and subsection.
    // The group badge alone cannot tell them apart; the qualified label can.
    expect(ports.map(field => field.path)).toEqual([
      'redis.port',
      'redis.sentinel_nodes.port',
      'redis.cluster_nodes.port',
      'cluster_cache_redis.port',
      'cluster_cache_redis.sentinel_nodes.port',
      'cluster_cache_redis.cluster_nodes.port',
    ])
    const qualified = ports.map(field => field.qualifiedLabel)
    expect(new Set(qualified).size).toBe(ports.length)
  })

  it('gives every leaf a non-empty label and qualified label', () => {
    const blank = index.filter(field => !field.label.trim() || !field.qualifiedLabel.trim())
    expect(blank.map(field => field.path)).toEqual([])
  })
})

describe('searchFields', () => {
  it('returns nothing for an empty or whitespace query', () => {
    expect(searchFields(index, '')).toEqual([])
    expect(searchFields(index, '   ')).toEqual([])
  })

  it('ranks start-of-label matches above later ones', () => {
    const results = searchFields(index, 'audience')
    expect(results.length).toBeGreaterThan(1)

    const startsWithMatch = results.filter(field => field.label.toLowerCase().startsWith('audience'))
    expect(startsWithMatch.length).toBeGreaterThan(0)
    // Every start-of-label match precedes every mid-label one.
    expect(results.slice(0, startsWithMatch.length)).toEqual(startsWithMatch)
    expect(results.slice(startsWithMatch.length).every(field => !field.label.toLowerCase().startsWith('audience'))).toBe(true)
  })

  it('orders the remainder by match index, then qualified label', () => {
    const results = searchFields(index, 'port')
    const keys = results.map(field => [
      field.label.toLowerCase().indexOf('port'),
      field.qualifiedLabel,
    ] as const)
    const sorted = [...keys].sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1]))
    expect(keys).toEqual(sorted)
  })

  it('matches case-insensitively', () => {
    const lower = searchFields(index, 'redis')
    expect(lower.length).toBeGreaterThan(0)
    expect(searchFields(index, 'REDIS')).toEqual(lower)
    expect(searchFields(index, '  Redis  ')).toEqual(lower)
  })

  it('falls back to the ancestor chain, ranked below label matches', () => {
    // Nothing under `config.redis` has "redis" in its own label — the leaves are
    // "Host", "Port", "Username". Without the ancestor fallback the record was
    // unfindable by name; with it, the field actually *named* for the query
    // must still come first.
    const results = searchFields(index, 'redis')
    expect(results.some(field => field.path === 'redis.port')).toBe(true)

    const labelMatches = results.filter(field => field.label.toLowerCase().includes('redis'))
    expect(labelMatches.length).toBeGreaterThan(0)
    const lastLabelMatch = results.indexOf(labelMatches[labelMatches.length - 1])
    const firstAncestorMatch = results.findIndex(field => !field.label.toLowerCase().includes('redis'))
    expect(lastLabelMatch).toBeLessThan(firstAncestorMatch)
  })

  it('finds nothing by ancestor when the leaf label already matches', () => {
    // A label match wins outright, so a leaf is never listed twice.
    const results = searchFields(index, 'port')
    expect(new Set(results.map(f => f.path)).size).toBe(results.length)
  })

  it('finds nothing for a query no label contains', () => {
    expect(searchFields(index, 'definitely-not-a-field')).toEqual([])
  })
})

describe('highlightRanges', () => {
  it('returns the offsets of the match', () => {
    expect(highlightRanges('Session storage', 'storage')).toEqual({ start: 8, end: 15 })
    expect(highlightRanges('Audience claim', 'aud')).toEqual({ start: 0, end: 3 })
  })

  it('ignores case and surrounding whitespace in the query', () => {
    expect(highlightRanges('SSL verify', 'ssl')).toEqual({ start: 0, end: 3 })
    expect(highlightRanges('SSL verify', '  VERIFY ')).toEqual({ start: 4, end: 10 })
  })

  it('returns null when there is no match, or no query', () => {
    expect(highlightRanges('Issuer', 'redis')).toBeNull()
    expect(highlightRanges('Issuer', '')).toBeNull()
    expect(highlightRanges('Issuer', '   ')).toBeNull()
  })
})

describe('isFieldModified', () => {
  it('compares against the schema default', () => {
    expect(isFieldModified(true, true)).toBe(false)
    expect(isFieldModified(false, true)).toBe(true)
    expect(isFieldModified(['openid'], ['openid'])).toBe(false)
    expect(isFieldModified(['openid', 'email'], ['openid'])).toBe(true)
  })

  it('treats a field with no default as modified only once it holds a value', () => {
    expect(isFieldModified(null, null)).toBe(false)
    expect(isFieldModified('', undefined)).toBe(false)
    expect(isFieldModified([], null)).toBe(false)
    expect(isFieldModified({}, undefined)).toBe(false)
    expect(isFieldModified('https://idp.example', null)).toBe(true)
    expect(isFieldModified(['a'], undefined)).toBe(true)
  })

  it('does not mistake a falsy default for a missing one', () => {
    expect(isFieldModified(false, false)).toBe(false)
    expect(isFieldModified(true, false)).toBe(true)
    expect(isFieldModified(0, 0)).toBe(false)
  })
})

describe('countByGroup', () => {
  it('counts leaves per group and omits groups with none', () => {
    const counts = countByGroup(index)
    expect(counts[UNMAPPED_GROUP_ID]).toBeUndefined()
    expect(Object.values(counts).reduce((sum, count) => sum + count, 0)).toBe(index.length)
    // The General group holds plugin-framework fields, not config fields.
    expect(counts.general).toBeUndefined()
  })
})
