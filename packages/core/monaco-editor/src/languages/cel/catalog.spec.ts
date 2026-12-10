import { describe, expect, it } from 'vitest'
import {
  defineCelKind, formatCelType, getCelCallables, getCelCallFrames, getCelDescription, getCelFields, getCelLocals, resolveCelChain,
} from './catalog'
import { kongAclRule, kongConsumer, kongConsumerGroup, kongContext, kongExpressibleField, kongFallback, kongHttp, kongNet, kongPluginState, kongPrincipal, kongRoute, kongService } from './kong'

const gateway = [kongHttp(), kongNet(), kongConsumer(), kongConsumerGroup(), kongRoute(), kongService(), kongPrincipal(), kongContext()]
const full = defineCelKind([...gateway, kongPluginState(), kongFallback()])
const acl = defineCelKind([...gateway, kongAclRule(), kongFallback()])
const expressible = defineCelKind([...gateway, kongPluginState(), kongExpressibleField()])
const none = new Map()
const typeOf = (chain: string, kind = full) => {
  const type = resolveCelChain(chain, none, kind)
  return type && formatCelType(type)
}

describe('index access', () => {
  it('resolves a list item, then the item members', () => {
    expect(typeOf('principal.groups[0]')).toBe('{ id, type }')
    expect(typeOf('principal.groups[0].id')).toBe('string')
    expect(typeOf('principal.groups[1].type')).toBe('string')
  })

  it('resolves an index on a list of primitives', () => {
    expect(typeOf('http.path_segments[0]')).toBe('string')
    expect(typeOf('http.path_segments[0].startsWith')).toBeUndefined()
  })

  it('resolves consecutive indexes', () => {
    const matrix = defineCelKind([{ variables: { matrix: { kind: 'list', of: { kind: 'list', of: { kind: 'record', fields: { id: { kind: 'string' } } } } } } }])

    expect(typeOf('matrix[0][1]', matrix)).toBe('{ id }')
    expect(typeOf('matrix[0][1].id', matrix)).toBe('string')
  })

  it('stops at an index on a value that cannot be indexed, or an unknown member', () => {
    expect(typeOf('principal.groups[0].id[0]')).toBeUndefined()
    expect(typeOf('principal.groups[0].missing')).toBeUndefined()
    expect(typeOf('principal.groups[0][0]')).toBeUndefined()
  })

  it('describes a path that indexes before its member', () => {
    const indexed = defineCelKind([kongPrincipal(), {
      descriptions: { 'principal.groups[*].id': 'A group id.', 'principal.groups[0].id': 'The first group id.' },
    }])

    // An exact key wins; any other index reads the `[*]` pattern.
    expect(getCelDescription('principal.groups[0].id', indexed)).toBe('The first group id.')
    expect(getCelDescription('principal.groups[3].id', indexed)).toBe('A group id.')
    expect(getCelDescription('principal.groups[0].id', full)).toBeUndefined()
  })

  it('describes a bracket map key as its dotted form', () => {
    expect(getCelDescription('principal.metadata["team"]', full)).toBe(getCelDescription('principal.metadata.team', full))
    expect(getCelDescription('principal.metadata["team"]', full)).toBeDefined()
  })

  it('resolves nothing through an index the Gateway rejects', () => {
    // Kong Gateway reads these maps only by dotted key, and `principal` is a namespace, not a map.
    expect(typeOf('plugins.key_auth.priority')).toBe('int | null')
    expect(typeOf('plugins["key_auth"]')).toBeUndefined()
    expect(typeOf('http.headers["x_tenant"]')).toBeUndefined()
    expect(typeOf('principal["metadata"]')).toBeUndefined()
    expect(typeOf('principal.metadata["team"]')).toBe('dyn')
  })
})

describe('global types', () => {
  it('declares the roots of the plugins it enables', () => {
    expect(Object.keys(full.variables)).toEqual(['http', 'net', 'consumer', 'consumer_group', 'route', 'service', 'principal', 'kong', 'plugins'])
    expect(Object.keys(acl.variables)).not.toContain('plugins')
  })

  it('types each variable as the Gateway supplies it', () => {
    expect(typeOf('http.method')).toBe('string')
    expect(typeOf('http.path_segments')).toBe('list<string>')
    expect(typeOf('http.headers')).toBe('map<string, string | null>')
    expect(typeOf('http.headers.x_tenant')).toBe('string | null')
    expect(typeOf('http.queries_list')).toBe('map<string, list<string> | null>')
    expect(typeOf('net.tls.sni')).toBe('string | null')
    expect(typeOf('net.dst.port')).toBe('int')
    expect(typeOf('consumer.username')).toBe('string | null')
    expect(typeOf('consumer_group.names')).toBe('list<string> | null')
    expect(typeOf('principal.groups')).toBe('list<{ id, type }> | null')
    expect(typeOf('principal.metadata.team')).toBe('dyn')
    expect(typeOf('kong.ctx.shared')).toBe('map<string, dyn>')
    expect(typeOf('plugins.key_auth.is_matched')).toBe('bool | null')
    expect(typeOf('plugins.key_auth.priority')).toBe('int | null')
  })

  it('names nothing for undeclared fields', () => {
    expect(typeOf('consumer.name')).toBeUndefined()
    expect(typeOf('principal.name')).toBeUndefined()
    expect(typeOf('plugins.key_auth.enabled')).toBeUndefined()
    expect(typeOf('plugins', acl)).toBeUndefined()
    expect(typeOf('http.method.length')).toBeUndefined()
  })
})

describe('getCelFields', () => {
  it('lists record fields', () => {
    const fields = (chain: string, presenceOnly = false) => getCelFields(resolveCelChain(chain, none, full)!, presenceOnly).map(([name]) => name)
    expect(fields('net')).toEqual(['protocol', 'tls', 'src', 'dst'])
    expect(fields('principal')).toEqual(['id', 'display_name', 'type', 'metadata', 'groups'])
    expect(fields('plugins.key_auth')).toEqual(['is_matched', 'priority', 'access_has_executed'])
    // has() can only test map keys, so namespaces offer the paths to a map.
    expect(fields('http', true)).toEqual(['headers', 'headers_list', 'queries', 'queries_list'])
    expect(fields('kong', true)).toEqual(['ctx'])
    expect(fields('http.headers')).toEqual([])
  })
})

describe('getCelDescription', () => {
  it('describes globals from the plugin descriptions, with * for a map key', () => {
    expect(getCelDescription('http.path', full)).toBe('The normalized request path, without the query string.')
    expect(getCelDescription('http.headers.x_tenant', full)).toBe('The first value of the header, or null when it is absent.')
    expect(getCelDescription('plugins.key_auth.priority', full)).toBe('The priority of the plugin. Null when the plugin does not match.')
    expect(getCelDescription('net', full)).toBeUndefined()
    expect(getCelDescription('principal.groups', full)).toContain('Only AI Gateway data planes load the groups')
  })
})

describe('getCelCallables', () => {
  it('offers methods by type', () => {
    const names = (chain?: string) => getCelCallables(chain ? resolveCelChain(chain, none, full) : undefined).map(c => c.name)
    expect(names()).toEqual(['has', 'matches', 'size'])
    // default() is for conditions and ACL rules; an expressible field falls back to its config value.
    expect(getCelCallables(undefined, full).map(c => c.name)).toEqual(['has', 'matches', 'size', 'default'])
    expect(getCelCallables(undefined, expressible).map(c => c.name)).toEqual(['has', 'matches', 'size'])
    expect(names('consumer.tags')).toEqual(['all', 'exists', 'map', 'filter', 'size'])
    expect(names('http.path')).toContain('startsWith')
    expect(names('principal.groups')).toContain('exists')
    expect(names('net.src.port')).toEqual([])
    expect(names('net')).toEqual([])
    expect(getCelCallables(resolveCelChain('http.headers', none, full)).find(c => c.name === 'all')?.parameters).toEqual(['key', 'predicate'])
  })
})

describe('getCelCallFrames', () => {
  it('tracks open calls, arguments and macro variables', () => {
    expect(getCelCallFrames('principal.groups.exists(g, ')).toEqual([
      { name: 'exists', receiver: 'principal.groups', method: true, argument: 1, start: 23, binding: 'g' },
    ])
    expect(getCelCallFrames('http.path.startsWith("(", ')[0]).toMatchObject({ name: 'startsWith', receiver: 'http.path', argument: 1 })
    expect(getCelCallFrames('size(x) == 1')).toEqual([])
  })
})

describe('getCelLocals', () => {
  const locals = (before: string) =>
    Object.fromEntries([...getCelLocals(before, full)].map(([name, type]) => [name, formatCelType(type)]))

  it('types a macro variable as a list item or a map key', () => {
    expect(locals('principal.groups.exists(g, ')).toEqual({ g: '{ id, type }' })
    expect(locals('consumer.tags.all(tag, ')).toEqual({ tag: 'string' })
    expect(locals('http.headers.map(service, ')).toEqual({ service: 'string' })
    expect(locals('http.queries_list.exists(k, ')).toEqual({ k: 'string' })
  })

  it('resolves nested macros through outer variables', () => {
    expect(locals('http.headers_list.exists(k, http.headers_list[k].exists(v, ')).toEqual({ k: 'string', v: 'dyn' })
    expect(locals('principal.groups.exists(g, [g.id].exists(id, ')).toEqual({ g: '{ id, type }', id: 'dyn' })
  })

  it('has no variable before the first argument ends, or after the macro closes', () => {
    expect(locals('principal.groups.exists(g')).toEqual({})
    expect(locals('principal.groups.exists(g, g.id == "a") && ')).toEqual({})
  })
})
