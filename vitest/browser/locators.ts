import { expect } from 'vitest'
import { locators, page } from 'vitest/browser'
import type { Locator } from 'vitest/browser'

declare module 'vitest/browser' {
  interface LocatorSelectors {
    /**
     * Find elements by CSS selector, like `cy.get(selector)` / `.find(selector)`.
     * Playwright's CSS extensions work too, e.g. `:visible`.
     * Prefer `getByTestId` and the role/text locators when the element has them.
     */
    getByCss(selector: string): Locator
  }
}

locators.extend({
  getByCss(selector: string) {
    return `css=${selector}`
  },
})

/**
 * The closest ancestor (or the element itself) of the element `locator` finds, that matches `selector`,
 * like `.closest(selector)` in Cypress. It waits for `locator` to find an element first.
 * The returned locator points at that ancestor element, so it doesn't follow re-renders that replace it.
 */
export const closest = async (locator: Locator, selector: string): Promise<Locator> => {
  await expect.element(locator).toBeInTheDocument()
  const ancestor = locator.element().closest(selector)
  if (!ancestor) {
    throw new Error(`No ancestor of ${locator.selector} matches "${selector}"`)
  }
  return page.elementLocator(ancestor)
}
