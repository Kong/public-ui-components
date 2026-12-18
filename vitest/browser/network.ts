import { http, HttpResponse } from 'msw'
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
  url: URL
  /** The parsed JSON body, or the raw text if it isn't JSON */
  body: unknown
}

export interface MockRequestOptions {
  method: 'get' | 'post' | 'put' | 'patch' | 'delete'
  /** A URL or path, with optional `:param` and `*` segments, as in MSW */
  url: string
  /** @default 200 */
  status?: number
  /** JSON response body */
  body?: JsonBodyType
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

/**
 * Answer the matching requests with a static JSON response, like `cy.intercept(routeMatcher, staticResponse)`.
 * Mocks only last for the current test.
 *
 * Returns the requests it answered. Instead of `cy.wait('@alias')`, wait for them with
 * `await expect.poll(() => requests).toHaveLength(1)`, or just assert on what the component renders next.
 */
export const mockRequest = async ({ method, url, status = 200, body = null }: MockRequestOptions): Promise<MockedRequest[]> => {
  await startNetwork()

  const requests: MockedRequest[] = []
  network.use(http[method](url, async ({ request }) => {
    requests.push({ url: new URL(request.url), body: await readBody(request) })
    return HttpResponse.json(body, { status })
  }))

  return requests
}
