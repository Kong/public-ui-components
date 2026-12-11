import { expect } from 'vitest'
import { delay as wait, http, HttpResponse, passthrough as passThrough } from 'msw'
import { setupWorker } from 'msw/browser'
import type { JsonBodyType } from 'msw'

/**
 * The MSW service worker for the specs. Its script is served by the `msw/vite` plugin in `config.ts`.
 * It's started by the first `mockRequest` of a spec file, so specs that don't mock requests don't pay for it.
 *
 * Use it directly for what `mockRequest` doesn't cover, after starting it:
 * `await startNetwork()`, then `network.use(http.get(url, resolver))`.
 */
export const network = setupWorker()

let starting: Promise<unknown> | undefined

/** Start the worker once. `mockRequest` calls it; a spec that uses `network` directly must await it first. */
export const startNetwork = (): Promise<unknown> => {
  starting ??= network.start({
    quiet: true,
    // Same as Cypress: requests without a mock go through to the test server
    onUnhandledFrame: 'bypass',
  })
  return starting
}

/** Drop the mocks of the previous test. Called after each test from `setup.ts`. */
export const resetNetwork = (): void => {
  if (starting) {
    network.resetHandlers()
  }
}

export interface MockedRequest {
  method: string
  url: URL
  /** Same as `url.searchParams`, like `req.query` in Cypress, but with string values */
  query: URLSearchParams
  headers: Headers
  /** The parsed JSON body, or the raw text if it isn't JSON */
  body: unknown
}

export interface MockRequestOptions {
  method: 'get' | 'post' | 'put' | 'patch' | 'delete'
  /**
   * The URL to match, in the style of a Cypress `cy.intercept` URL glob:
   * - `*` and `**` match any characters, `/` and `?` included
   * - Without a `?`, the query string of the request is ignored. With one, it must match too.
   * - A pattern that doesn't start with `http(s)://` or a wildcard is matched from the start of the path.
   *
   * Examples: `/us/kong-api/v2/control-planes/cp-1/core-entities/plugins`, `**\/partials?size=1000`, `/plugins/${id}*`
   */
  url: string
  /** Only answer the requests this returns `true` for. Other requests fall through to the previous mocks. */
  when?: (request: MockedRequest) => boolean
  /**
   * Record the requests and let them through instead of answering them,
   * like `cy.intercept(url).as('alias')` without a response.
   */
  passthrough?: boolean
  /** @default 200 */
  status?: number
  /** JSON response body, or a function of the request for dynamic replies (`req.reply` in Cypress) */
  body?: JsonBodyType | ((request: MockedRequest) => JsonBodyType)
  headers?: Record<string, string>
  /** Delay the response by this many milliseconds */
  delay?: number
}

const escapeRegExp = (value: string): string => value.replace(/[.+^${}()|[\]\\?]/g, '\\$&')

/** Compile a Cypress-style URL glob into a matcher of the request URL */
export const compileUrlPattern = (pattern: string): (url: URL) => boolean => {
  const withQuery = pattern.includes('?')
  const isAbsolute = /^https?:\/\//.test(pattern)
  const source = pattern
    .split(/\*+/)
    .map(escapeRegExp)
    .join('.*')
  const regExp = new RegExp(`^${source}$`)

  return (url: URL): boolean => {
    const path = withQuery ? `${url.pathname}${url.search}` : url.pathname
    return regExp.test(isAbsolute ? `${url.origin}${path}` : path)
  }
}

const readBody = async (request: Request): Promise<unknown> => {
  const text = await request.text()
  if (!text) {
    return undefined
  }
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

const toMockedRequest = async (request: Request): Promise<MockedRequest> => {
  const url = new URL(request.url)
  return {
    method: request.method,
    url,
    query: url.searchParams,
    headers: request.headers,
    body: await readBody(request.clone()),
  }
}

/**
 * Answer the matching requests with a JSON response, like `cy.intercept(routeMatcher, staticResponse)`,
 * or only record them with `passthrough: true`. Mocks only last for the current test.
 * When several mocks match a request, the last one added wins, as in Cypress.
 *
 * Returns the requests it handled. Instead of `cy.wait('@alias')`, wait for them with
 * `await waitForRequests(requests)`, or just assert on what the component renders next.
 * `requests.length` replaces `cy.get('@alias.all')`.
 */
export const mockRequest = async (options: MockRequestOptions): Promise<MockedRequest[]> => {
  const { method, url, when, passthrough = false, status = 200, body = null, headers, delay } = options
  await startNetwork()

  const matchesUrl = compileUrlPattern(url)
  const requests: MockedRequest[] = []

  network.use(http[method]('*', async ({ request }) => {
    if (!matchesUrl(new URL(request.url))) {
      return undefined
    }

    const mockedRequest = await toMockedRequest(request)
    if (when && !when(mockedRequest)) {
      return undefined
    }

    requests.push(mockedRequest)
    if (passthrough) {
      return passThrough()
    }

    if (delay) {
      await wait(delay)
    }
    const responseBody = typeof body === 'function' ? body(mockedRequest) : body
    return HttpResponse.json(responseBody, { status, headers })
  }))

  return requests
}

/**
 * Wait until `requests` (from `mockRequest`) has at least `count` requests, like the `count`th
 * `cy.wait('@alias')` on the same alias. It doesn't fail when more have arrived, as `cy.wait`
 * didn't: assert an exact number with `expect(requests).toHaveLength(n)`, like `@alias.all`.
 */
export const waitForRequests = async (requests: MockedRequest[], count = 1): Promise<void> => {
  await expect.poll(() => requests.length).toBeGreaterThanOrEqual(count)
}
