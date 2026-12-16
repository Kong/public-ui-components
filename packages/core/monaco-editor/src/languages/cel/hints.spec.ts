import { describe, expect, it } from 'vitest'
import { defineCelKind } from './catalog'
import { getCelDiagnostics, getCelHint } from './hints'
import { kongAclRule, kongActors, kongConsumer, kongConsumerGroup, kongContext, kongExpressibleField, kongFallback, kongHttp, kongNet, kongPluginState, kongPrincipal, kongRoute, kongService } from './kong'

const gateway = [kongHttp(), kongNet(), kongConsumer(), kongConsumerGroup(), kongRoute(), kongService(), kongPrincipal(), kongActors(), kongContext()]
const full = defineCelKind([...gateway, kongPluginState(), kongFallback()])
const acl = defineCelKind([...gateway, kongAclRule(), kongFallback()])
const expressible = defineCelKind([...gateway, kongPluginState(), kongExpressibleField()])

describe('getCelHint', () => {
  it('accepts declared variables, map keys, methods, macro variables and literals', () => {
    for (const expression of [
      'consumer.username == "alice"',
      'http.headers.x_tenant == "a" && http.path.startsWith("/v1")',
      'principal.groups.exists(g, g.id == "x" && g.type == "group")',
      'actors != null && actors.exists(a, a.type == "agent" && a.groups.exists(g, g.id == "x"))',
      'has(principal.metadata.team) && principal.metadata.team == "ai"',
      'has(kong.ctx.shared.tier) && kong.ctx.shared.tier == "gold"',
      'principal.metadata["any key"] == "a" || (has(principal.metadata.team) && principal.metadata["team"] == "b")',
      'principal.groups[0].id == "a" && principal.groups.filter(g, g.type == "team")[0].type == "team"',
      'has(kong.ctx.shared.tickets) && kong.ctx.shared["tickets"][0].id == "x" && principal.groups[0]["id"] == "y"',
      'default("gold" in consumer_group.names, false)',
      'plugins.key_auth.is_matched',
      '"consumers.id" == route.name // consumers here is text',
      'net.dst.port == 443 ? "a" : "b"',
      '{"tier": 1}.tier == 1',
      'http.headers.exists(service, service.startsWith("x-"))',
      'consumer.tags.exists(services, services == "a")',
    ]) {
      expect(getCelHint(expression, full), expression).toBeUndefined()
    }
  })

  it('suggests the declared root for a near miss', () => {
    expect(getCelHint('consumers.id == "1"', full)).toEqual({ kind: 'alias', typed: 'consumers', expected: 'consumer' })
    expect(getCelHint('"a" in consumer_groups.names', full)).toEqual({ kind: 'alias', typed: 'consumer_groups', expected: 'consumer_group' })
  })

  it('names a field the Gateway does not declare', () => {
    expect(getCelHint('principal.name == "x"', full)).toEqual({ kind: 'unknown-field', field: 'principal.name' })
    expect(getCelHint('net.src.address == "x"', full)).toEqual({ kind: 'unknown-field', field: 'net.src.address' })
    expect(getCelHint('plugins.key_auth.enabled', full)).toEqual({ kind: 'unknown-field', field: 'plugins.key_auth.enabled' })
  })

  it('checks the fields of a macro variable against its type', () => {
    expect(getCelHint('principal.groups.exists(g, g.name == "x")', full))
      .toEqual({ kind: 'unknown-member', field: 'g.name', base: 'g', type: '{ id, type }' })
    // A map macro ranges over keys, so `service` is a string here, not the global.
    expect(getCelHint('http.headers.exists(service, service.id == "x")', full))
      .toEqual({ kind: 'unknown-member', field: 'service.id', base: 'service', type: 'string' })
  })

  it('checks the fields of an actor against the copied field set', () => {
    expect(getCelHint('actors.exists(a, a.email == "x")', full))
      .toEqual({ kind: 'unknown-member', field: 'a.email', base: 'a', type: '{ id, display_name, type, metadata, groups }' })
    expect(getCelHint('actor.exists(a, a.id == "x")', full)).toEqual({ kind: 'alias', typed: 'actor', expected: 'actors' })
  })

  it('names a key that a strict object does not have, wherever it is indexed', () => {
    expect(getCelHint('http["nope"] == "x"', full)).toEqual({ kind: 'unknown-field', field: 'http.nope' })
    expect(getCelHint('principal["no-pe"] == "x"', full)).toEqual({ kind: 'unknown-field', field: 'principal["no-pe"]' })
    expect(getCelHint('principal.groups[0]["name"] == "x"', full)).toEqual({ kind: 'unknown-field', field: 'principal.groups[0].name' })
    expect(getCelHint('principal.groups.exists(g, g["name"] == "x")', full))
      .toEqual({ kind: 'unknown-member', field: 'g.name', base: 'g', type: '{ id, type }' })
    // A raw string key is a literal too.
    expect(getCelHint('principal.groups[0][r"name"] == "x"', full)).toEqual({ kind: 'unknown-field', field: 'principal.groups[0].name' })
    expect(getCelHint('principal.groups.filter(g, true)[0].name == "x"', full))
      .toEqual({ kind: 'unknown-field', field: 'principal.groups.filter(g,true)[0].name' })
  })

  it('points an index on a dotted-only map or a namespace at its dotted form', () => {
    expect(getCelHint('http.headers["x_tenant"] == "a"', full)).toEqual({ kind: 'dotted-index', field: 'http.headers', expected: 'http.headers.x_tenant' })
    expect(getCelHint('plugins["key_auth"].is_matched', full)).toEqual({ kind: 'dotted-index', field: 'plugins', expected: 'plugins.key_auth' })
    expect(getCelHint('principal["metadata"]["team"] == "a"', full)).toEqual({ kind: 'dotted-index', field: 'principal', expected: 'principal.metadata' })
    expect(getCelHint('http["path"] == "/"', full)).toEqual({ kind: 'dotted-index', field: 'http', expected: 'http.path' })
    // A computed key has no dotted form.
    expect(getCelHint('http.queries[consumer.id] == "a"', full)).toEqual({ kind: 'dotted-index', field: 'http.queries' })
    expect(getCelHint('principal[consumer.id] == "a"', full)).toEqual({ kind: 'dotted-index', field: 'principal' })
    // Only the namespace index warns; a group item is a value, so its index is fine.
    const diagnostics = [...getCelDiagnostics('principal["groups"][0]["id"] == "a"', full)]
    expect(diagnostics.map(({ hint }) => hint)).toEqual([{ kind: 'dotted-index', field: 'principal', expected: 'principal.groups' }])
  })

  it('asks for lowercase header names with _ for -', () => {
    expect(getCelHint('http.headers.X_Tenant == "a"', full)).toEqual({ kind: 'header-name', typed: 'X_Tenant', expected: 'x_tenant' })
    expect(getCelHint('http.headers_list["X-Tenant"].size() > 0', full)).toEqual({ kind: 'header-name', typed: 'X-Tenant', expected: 'x_tenant' })
  })

  it('asks for has() before reading a key of kong.ctx.shared or principal.metadata', () => {
    expect(getCelHint('kong.ctx.shared.tier == "gold"', full)).toEqual({ kind: 'unguarded', field: 'kong.ctx.shared.tier' })
    expect(getCelHint('principal.metadata.team == "ai" && has(principal.metadata.org)', full)).toEqual({ kind: 'unguarded', field: 'principal.metadata.team' })
    // An index reads the key as the dot does.
    expect(getCelHint('kong.ctx.shared["tier"] == "gold"', full)).toEqual({ kind: 'unguarded', field: 'kong.ctx.shared.tier' })
    expect(getCelHint('principal.metadata[ "team" ] == "ai"', full)).toEqual({ kind: 'unguarded', field: 'principal.metadata.team' })
  })

  it('rejects default() in an expressible field', () => {
    expect(getCelHint('default(int(http.headers.x_limit), 10)', expressible)).toEqual({ kind: 'default' })
  })

  it('asks for == instead of a single =', () => {
    expect(getCelHint('consumer.id = "c-1"', full)).toEqual({ kind: 'assignment' })
    expect(getCelHint('net.dst.port >= 443 && net.dst.port <= 8443 && consumer.id != "a"', full)).toBeUndefined()
    expect(getCelHint('route.name == "a=b"', full)).toBeUndefined()
  })

  it('rejects plugin state in ACL rules', () => {
    expect(getCelHint('plugins.key_auth.is_matched', acl)).toEqual({ kind: 'plugin-state' })
  })
})

it('locates simultaneous diagnostics in the original multiline expression', () => {
  const expression = [
    'default(consumers.id = principal.missing,',
    '  http.headers.X_Flag == http.headers_list[ "X-List" ] &&',
    '  http.headers["X-Other"] != principal.metadata.team &&',
    '  principal.groups.exists(g, g . missing) && plugins.key_auth.is_matched)',
    '// http.headers["X-Comment"] = consumers',
    '\'http.headers["X-Literal"]\'',
  ].join('\n')
  const kind = defineCelKind([...gateway, kongExpressibleField(), kongAclRule()])
  const tokens = [...getCelDiagnostics(expression, kind)].map(({ hint, range }) =>
    [hint.kind, expression.slice(range!.start, range!.end)])
  expect(tokens).toEqual([
    ['assignment', '='], ['header-name', 'X-List'], ['header-name', 'X-Other'], ['default', 'default'],
    ['alias', 'consumers'], ['unknown-field', 'missing'], ['header-name', 'X_Flag'], ['dotted-index', '[ "X-List" ]'],
    ['dotted-index', '["X-Other"]'], ['unguarded', 'team'], ['unknown-member', 'missing'], ['plugin-state', 'plugins.key_auth.is_matched'],
  ])
})
