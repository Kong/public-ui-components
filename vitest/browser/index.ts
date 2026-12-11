/**
 * Helpers for component specs that run in Vitest Browser Mode (`*.browser.spec.ts`).
 * Import them as `@test-utils/browser`.
 */
export { closest } from './locators'
export { renderComponent } from './render'
export type { RenderComponentOptions } from './render'
export { compileUrlPattern, mockRequest, network, startNetwork, waitForRequests } from './network'
export type { MockedRequest, MockRequestOptions } from './network'
