import { describe, expect, it, vi } from 'vitest'

vi.mock('monaco-editor', () => ({}))

import { defineCelKind } from './catalog'
import { getCelCompletionContext, getCelHover, getCelSignature, getCelSuggestions } from './language'
import { kongAclRule, kongActors, kongConsumer, kongConsumerGroup, kongContext, kongExpressibleField, kongFallback, kongHttp, kongNet, kongPluginState, kongPrincipal, kongRoute, kongService } from './kong'

const gateway = [kongHttp(), kongNet(), kongConsumer(), kongConsumerGroup(), kongRoute(), kongService(), kongPrincipal(), kongActors(), kongContext()]
const full = defineCelKind([...gateway, kongPluginState(), kongFallback()])
const acl = defineCelKind([...gateway, kongAclRule(), kongFallback()])
const expressible = defineCelKind([...gateway, kongPluginState(), kongExpressibleField()])
const labels = (before: string, kind = full) => getCelSuggestions(before, kind).map(s => s.label)
const detail = (before: string, label: string) => getCelSuggestions(before, full).find(s => s.label === label)?.detail

describe('getCelCompletionContext', () => {
  it('splits the receiver from the typed identifier', () => {
    expect(getCelCompletionContext('consumer.user', 14)).toEqual({ receiver: 'consumer', prefix: 'user', startColumn: 10 })
    expect(getCelCompletionContext('plugins.key_auth.', 18)).toEqual({ receiver: 'plugins.key_auth', prefix: '', startColumn: 18 })
    expect(getCelCompletionContext('con', 4)).toEqual({ receiver: '', prefix: 'con', startColumn: 1 })
  })

  it('suggests nothing inside a string or comment', () => {
    expect(getCelCompletionContext('route.name == "con', 19)).toBeUndefined()
    expect(getCelCompletionContext('true // con', 12)).toBeUndefined()
  })
})

describe('index access', () => {
  it('splits an indexed receiver from the typed identifier', () => {
    expect(getCelCompletionContext('principal.groups[0].')).toEqual({ receiver: 'principal.groups[0]', prefix: '', startColumn: 21 })
    expect(getCelCompletionContext('principal.groups[0].i')).toEqual({ receiver: 'principal.groups[0]', prefix: 'i', startColumn: 21 })
  })

  it('suggests the item members after an index', () => {
    expect(labels('principal.groups[0].')).toEqual(['id', 'type'])
    expect(detail('principal.groups[0].', 'id')).toBe('principal.groups[0].id · string')
    expect(labels('principal.groups[0].missing.')).toEqual([])
  })

  it('types a macro variable bound to an indexed list', () => {
    const nested = defineCelKind([{
      variables: { matrix: { kind: 'list', of: { kind: 'list', of: { kind: 'record', fields: { id: { kind: 'string' } } } } } },
    }])

    expect(getCelSuggestions('matrix[0].exists(row, row.', nested).map(suggestion => suggestion.label)).toEqual(['id'])
    expect(getCelSuggestions('matrix[0][1].', nested).map(suggestion => suggestion.label)).toEqual(['id'])
  })

  it('reads a receiver that spans lines', () => {
    expect(getCelCompletionContext('principal.groups[0]\n  .')).toEqual({ receiver: 'principal.groups[0]', prefix: '', startColumn: 4 })
    expect(labels('principal.groups\n  [0]\n  .ty')).toEqual(['id', 'type'])
  })
})

describe('getCelSuggestions', () => {
  it('suppresses completions inside multiline strings and resumes after the closing delimiter', () => {
    expect(labels('"""first line\npri')).toEqual([])
    expect(labels('"""first line\nlast""" == consumer.')).toContain('username')
  })

  it('offers globals and functions at the start of a term', () => {
    expect(labels('')).toEqual(['http', 'net', 'consumer', 'consumer_group', 'route', 'service', 'principal', 'actors', 'kong', 'plugins', 'has', 'matches', 'size', 'default'])
    expect(labels('', expressible)).not.toContain('default')
    expect(labels('', acl)).not.toContain('plugins')
  })

  it('offers only the features a dialect enables', () => {
    // An identity-only dialect, as for ACLs that cannot read the request.
    const identity = defineCelKind([kongConsumer(), kongConsumerGroup(), kongPrincipal()])
    expect(labels('', identity)).toEqual(['consumer', 'consumer_group', 'principal', 'has', 'matches', 'size'])
    expect(labels('http.', identity)).toEqual([])
  })

  it('uses the AI ACL dialect for completion, hover and signature help', () => {
    const kind = defineCelKind([
      kongConsumer(), kongConsumerGroup(), kongPrincipal(undefined, { supportsPrincipalGroups: false }),
    ], { standardCallables: ['has', 'matches', 'contains', 'startsWith', 'endsWith', 'all', 'exists', 'map', 'filter'] })
    expect(labels('', kind)).toEqual(['consumer', 'consumer_group', 'principal', 'has', 'matches'])
    expect(labels('principal.', kind)).toEqual(['id', 'display_name', 'metadata'])
    expect(labels('consumer.username.', kind)).not.toContain('size')
    expect(getCelHover('consumer.username.size()', 20, kind)).toBeUndefined()
    expect(getCelSignature('consumer.username.size(', kind)).toBeUndefined()
    expect(getCelSignature('consumer_group.ids.exists(', kind)?.callable.name).toBe('exists')
  })

  it('allows a dialect to omit all standard functions and macros', () => {
    const kind = defineCelKind([kongConsumerGroup()], { standardCallables: [] })
    expect(labels('', kind)).toEqual(['consumer_group'])
    expect(labels('has(', kind)).toEqual(['consumer_group'])
    expect(labels('consumer_group.ids.', kind)).toEqual([])
    expect(labels('consumer_group.ids.exists(item, ', kind)).toEqual(['consumer_group'])
  })

  it('offers fields and methods by the receiver type', () => {
    expect(labels('consumer.')).toEqual(['id', 'custom_id', 'username', 'tags'])
    expect(detail('consumer.', 'username')).toBe('consumer.username · string | null')
    expect(getCelSuggestions('http.', full).find(s => s.label === 'path')?.documentation).toBe('The normalized request path, without the query string.')
    // A macro variable is not a Gateway variable, so it has no description.
    expect(getCelSuggestions('principal.groups.exists(g, g.', full).find(s => s.label === 'id')?.documentation).toBeUndefined()
    expect(labels('consumer.username.')).toEqual(['contains', 'startsWith', 'endsWith', 'matches', 'size'])
    expect(labels('plugins.key_auth.')).toEqual(['is_matched', 'priority', 'access_has_executed'])
    expect(labels('net.src.port.')).toEqual([])
    expect(labels('consumer.name.')).toEqual([])
  })

  it('offers the members of whatever an index, call or group reads', () => {
    expect(labels('http.headers["x_tenant"].')).toEqual(['contains', 'startsWith', 'endsWith', 'matches', 'size'])
    expect(labels('plugins["key_auth"].')).toEqual(['is_matched', 'priority', 'access_has_executed'])
    expect(labels('principal["groups"][0].')).toEqual(['id', 'type'])
    expect(labels('principal.groups.filter(g, g.type == "team")[0].')).toEqual(['id', 'type'])
    expect(labels('(principal.groups)[0].')).toEqual(['id', 'type'])
    expect(labels('principal.groups[size(principal.groups) - 1].')).toEqual(['id', 'type'])
    expect(labels('consumer_group.ids.map(id, id).')).toEqual(['all', 'exists', 'map', 'filter', 'size'])
  })

  it('does not offer globals as members of a receiver it cannot type', () => {
    for (const receiver of ['principal["missing"]', 'consumer_group.ids.map(id, id)[0]', 'unknown(1)', '(consumer.username)']) {
      expect(labels(`${receiver}.ser`)).not.toContain('service')
      expect(labels(`${receiver}.nested.`)).toEqual([])
    }
  })

  it('types a map macro variable as the key, hiding the global of the same name', () => {
    expect(labels('http.headers.map(service, service.')).toEqual(['contains', 'startsWith', 'endsWith', 'matches', 'size'])
    expect(labels('http.headers.map(service, ')).toContain('service')
    expect(detail('http.headers.map(service, ', 'service')).toBe('service · string')
  })

  it('types a list macro variable as the item', () => {
    expect(labels('principal.groups.exists(g, g.')).toEqual(['id', 'type'])
    expect(labels('principal.groups.exists(g, g.id.')).toContain('startsWith')
  })

  it('offers the actor fields and the principal records they name', () => {
    const kind = defineCelKind([kongPrincipal(() => ({ principals: [{ id: 'p-1', metadata: { team: 'ai' } }] })), kongActors()])
    expect(labels('actors.exists(a, a.', kind)).toEqual(['id', 'display_name', 'type', 'metadata', 'groups'])
    expect(labels('actors.exists(a, a.groups.exists(g, g.', kind)).toEqual(['id', 'type'])
    // The actor metadata reads the principal key source, so `kongPrincipal` supplies the keys.
    expect(getCelSuggestions('actors.exists(a, a.metadata.', kind).find(s => s.label === 'team')?.detail).toBe('a.metadata.team · string')
    expect(getCelSuggestions('actors.exists(a, a.metadata.', defineCelKind([kongActors()])).map(s => s.label)).not.toContain('team')
  })

  it('offers principal.metadata keys from the loaded principals', () => {
    const withPrincipals = defineCelKind([kongPrincipal(() => ({ principals: [{ id: 'p-1', metadata: { team: 'ai' } }] }))])
    expect(getCelSuggestions('principal.metadata.', withPrincipals).find(s => s.label === 'team')?.detail).toBe('principal.metadata.team · string')
    expect(getCelSuggestions('principal.metadata.', full).map(s => s.label)).not.toContain('team')
  })

  it('offers nothing while naming a macro variable', () => {
    expect(labels('http.headers.map(')).toEqual([])
    expect(labels('http.headers.map(se')).toEqual([])
  })

  it('offers only paths to a map inside has()', () => {
    expect(labels('has(')).toEqual(['http', 'principal', 'kong', 'plugins'])
    expect(labels('has(http.')).toEqual(['headers', 'headers_list', 'queries', 'queries_list'])
    expect(labels('principal.groups.exists(g, has(')).toContain('g')
  })
})

describe('getCelHover', () => {
  it('resolves the hovered member after an index', () => {
    const source = 'principal.groups[0].id == "x"'
    const offset = source.indexOf('id ==')
    const hover = getCelHover(source, offset, full)

    expect(hover?.title).toBe('principal.groups[0].id: string')
  })

  it('shows the keys of an indexed receiver as written', () => {
    const source = 'kong.ctx.shared[ "the ticket" ].id == "1"'
    expect(getCelHover(source, source.indexOf('id =='), full)?.title).toBe('kong.ctx.shared["the ticket"].id: dyn')
  })

  /** Hover at `|`. */
  const hover = (marked: string) => {
    const offset = marked.indexOf('|')
    return getCelHover(marked.slice(0, offset) + marked.slice(offset + 1), offset, full)
  }

  it('shows the type and description of a Gateway variable', () => {
    expect(hover('consumer.i|d == "a"')).toEqual({
      start: 9, end: 11,
      title: 'consumer.id: string | null',
      description: expect.stringContaining('The ID of the authenticated Consumer.'),
    })
    expect(hover('con|sumer.id')).toMatchObject({ start: 0, end: 8, title: 'consumer' })
    expect(hover('http.headers.x_ten|ant')).toMatchObject({ title: 'http.headers.x_tenant: string | null', description: 'The first value of the header, or null when it is absent.' })
  })

  it('shows the type of a macro variable, where it is used and where it is declared', () => {
    expect(hover('http.headers.exists(service, servi|ce == "a")')).toEqual({ start: 29, end: 36, title: 'service: string', description: undefined })
    expect(hover('principal.groups.exists(|g, g.id == "a")')).toMatchObject({ title: 'g: { id, type }' })
    expect(hover('principal.groups.exists(g, g.i|d == "a")')).toMatchObject({ title: 'g.id: string' })
  })

  it('shows the signature and description of a function', () => {
    expect(hover('http.path.starts|With("/v1")')).toMatchObject({ title: 'startsWith(prefix)', description: 'Whether the string starts with the prefix.' })
    expect(hover('ha|s(kong.ctx.shared.x)')).toMatchObject({ title: 'has(field)' })
  })

  it('resolves the hovered member after an index on a strict object, a dotted-only map or a call', () => {
    expect(hover('plugins["key_auth"].prio|rity')).toMatchObject({
      title: 'plugins["key_auth"].priority: int | null',
      description: 'The priority of the plugin. Null when the plugin does not match.',
    })
    expect(hover('principal.groups.filter(g, g.type == "team")[0].i|d')).toEqual({
      start: 48, end: 50, title: 'principal.groups.filter(g,g.type=="team")[0].id: string', description: undefined,
    })
  })

  it('shows nothing for literals, keywords or unknown names', () => {
    expect(hover('consumer.id == "a|b"')).toBeUndefined()
    expect(hover('tr|ue')).toBeUndefined()
    expect(hover('consumer.na|me')).toBeUndefined()
  })
})

describe('getCelSignature', () => {
  it('finds the callable and the argument', () => {
    expect(getCelSignature('has(', full)).toMatchObject({ callable: { name: 'has' }, argument: 0 })
    expect(getCelSignature('principal.groups.exists(g, ', full)).toMatchObject({ callable: { name: 'exists', parameters: ['item', 'predicate'] }, argument: 1 })
    expect(getCelSignature('http.headers.all(k, ', full)).toMatchObject({ callable: { parameters: ['key', 'predicate'] } })
    expect(getCelSignature('net.src.port.exists(', full)).toBeUndefined()
  })
})
