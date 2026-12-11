/**
 * Tests of the shared Vitest Browser Mode helpers in `/vitest/browser/`.
 * They live here, in the first package that uses them, so CI runs them.
 */
import { describe, expect, it } from 'vitest'
import { http, HttpResponse } from 'msw'
import { closest, compileUrlPattern, mockRequest, network, renderComponent, startNetwork, waitForRequests } from '@test-utils/browser'

const matches = (pattern: string, url: string): boolean => compileUrlPattern(pattern)(new URL(url, location.origin))

describe('compileUrlPattern', () => {
  it('matches a path from the start and ignores the query string', () => {
    expect(matches('/us/kong-api/v2/plugins', '/us/kong-api/v2/plugins?size=30')).toBe(true)
    expect(matches('/us/kong-api/v2/plugins', '/us/kong-api/v2/plugins/abc')).toBe(false)
    expect(matches('/kong-api/v2/plugins', '/us/kong-api/v2/plugins')).toBe(false)
  })

  it('matches `*` and `**` across `/` and `?`', () => {
    expect(matches('**/partials', '/us/kong-api/v2/core-entities/partials')).toBe(true)
    expect(matches('/plugins*', '/plugins/search?q=a')).toBe(true)
    expect(matches('/schemas/*/fields', '/schemas/plugins/acl/fields')).toBe(true)
  })

  it('matches the query string when the pattern has one', () => {
    expect(matches('**/partials?size=1000', '/v2/partials?size=1000')).toBe(true)
    expect(matches('**/partials?size=1000', '/v2/partials?size=10')).toBe(false)
    expect(matches('**/partials?size=1000', '/v2/partials')).toBe(false)
    expect(matches('/plugins?*', '/plugins?size=30&offset=x')).toBe(true)
  })

  it('treats regular expression characters literally', () => {
    expect(matches('/v1/a.b', '/v1/a.b')).toBe(true)
    expect(matches('/v1/a.b', '/v1/aXb')).toBe(false)
  })

  it('matches the origin for an absolute pattern', () => {
    expect(matches(`${location.origin}/v1/realms*`, '/v1/realms?x=1')).toBe(true)
    expect(matches('https://example.com/v1/realms', '/v1/realms')).toBe(false)
  })
})

describe('mockRequest', () => {
  it('answers with the status, body and headers, and records the request', async () => {
    const requests = await mockRequest({ method: 'post', url: '/zz/items', status: 201, body: { id: 'a' }, headers: { 'x-test': '1' } })

    const response = await fetch('/zz/items?dry=1', { method: 'POST', body: JSON.stringify({ name: 'kai' }) })

    expect(response.status).toBe(201)
    expect(response.headers.get('x-test')).toBe('1')
    expect(await response.json()).toEqual({ id: 'a' })
    expect(requests).toHaveLength(1)
    expect(requests[0].body).toEqual({ name: 'kai' })
    expect(requests[0].query.get('dry')).toBe('1')
  })

  it('computes the body from the request', async () => {
    await mockRequest({ method: 'get', url: '/zz/page*', body: (request) => ({ size: Number(request.query.get('size')) }) })

    expect(await (await fetch('/zz/page?size=5')).json()).toEqual({ size: 5 })
  })

  it('lets the latest matching mock win and falls through when `when` declines', async () => {
    const older = await mockRequest({ method: 'get', url: '/zz/list*', body: { from: 'older' } })
    const newer = await mockRequest({ method: 'get', url: '/zz/list*', body: { from: 'newer' }, when: (request) => !request.url.pathname.endsWith('/search') })

    expect(await (await fetch('/zz/list')).json()).toEqual({ from: 'newer' })
    expect(await (await fetch('/zz/list/search')).json()).toEqual({ from: 'older' })
    expect(newer).toHaveLength(1)
    expect(older).toHaveLength(1)
  })

  it('records and lets the request through with `passthrough`', async () => {
    await startNetwork()
    network.use(http.get('*/zz/real', () => HttpResponse.json({ from: 'server' })))
    const requests = await mockRequest({ method: 'get', url: '/zz/real', passthrough: true })

    const response = await fetch('/zz/real')

    expect(requests).toHaveLength(1)
    // `passthrough` skips every mock and sends the request to the test server, which has no such route
    expect(response.headers.get('content-type') ?? '').not.toContain('application/json')
  })

  it('delays the response', async () => {
    await mockRequest({ method: 'get', url: '/zz/slow', delay: 300 })

    const start = performance.now()
    await fetch('/zz/slow')

    expect(performance.now() - start).toBeGreaterThanOrEqual(250)
  })

  it('drops the mocks of the previous test', async () => {
    const response = await fetch('/zz/items', { method: 'POST' })

    expect(response.status).not.toBe(201)
  })
})

describe('locators', () => {
  it('finds elements by CSS, including `:visible`, and their closest ancestor', async () => {
    const screen = await renderComponent({
      template: '<section class="card" data-testid="card"><p class="hint" style="display: none">hidden</p><p class="hint">shown</p><button data-testid="btn">Go</button></section>',
    })

    await expect.element(screen.getByCss('.hint:visible')).toHaveTextContent('shown')
    expect(screen.getByCss('.hint').elements()).toHaveLength(2)
    const card = await closest(screen.getByTestId('btn'), 'section.card')
    await expect.element(card).toHaveAttribute('data-testid', 'card')
  })
})

describe('harmless errors', () => {
  it('ignores the Canceled rejections of a disposed Monaco editor', async () => {
    const canceled = new Error('Canceled')
    canceled.name = 'Canceled'
    void Promise.reject(canceled)
    // Let the rejection go unhandled before the test ends
    await new Promise((resolve) => setTimeout(resolve, 50))
  })
})

describe('waitForRequests and storage', () => {
  it('waits for at least that many requests', async () => {
    const requests = await mockRequest({ method: 'get', url: '/zz/count' })
    await Promise.all([fetch('/zz/count'), fetch('/zz/count'), fetch('/zz/count')])

    await waitForRequests(requests, 2)
    expect(requests).toHaveLength(3)
  })

  it('starts each test with empty storage (part 1)', () => {
    localStorage.setItem('zz', '1')
    sessionStorage.setItem('zz', '1')
  })

  it('starts each test with empty storage (part 2)', () => {
    expect(localStorage.getItem('zz')).toBeNull()
    expect(sessionStorage.getItem('zz')).toBeNull()
  })
})
