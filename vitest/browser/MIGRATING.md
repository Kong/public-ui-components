# Migrating Cypress component specs to Vitest Browser Mode

How to turn a `*.cy.ts` component spec into a `*.browser.spec.ts` that runs in [Vitest Browser Mode](../../README.md#vitest-browser-mode-component-tests). Two migrated specs to copy from:

- `packages/entities/entities-plugins/src/components/free-form/plugins/acl/ACLForm.browser.spec.ts`: rendering, clicks, emitted events
- `packages/entities/entities-plugins/src/components/CreateConsumerCredentialForm.browser.spec.ts`: mocked requests, request bodies

## Rules

A migration must keep what the spec tests. These rules are what reviewers and `scripts/checkCypressMigration.mjs` check:

1. **One file for one file.** `Foo.cy.ts` becomes `Foo.browser.spec.ts` in the same directory, and the same commit deletes `Foo.cy.ts`. A spec that takes much longer than the others may be split into parts, `Foo.<part>.browser.spec.ts` in the same directory, so CI shards can balance. Vitest shards by file, and the slowest file sets the floor. Shared setup then moves into a `test-utils/` folder next to the specs, which the package's build must exclude. The check script reads the parts together.
2. **Keep every test.** Same `describe` blocks, same `it` titles (word for word), same order, same number of tests. No `.only`, `.skip` or `.todo`.
3. **Keep every assertion, with the same meaning.** One Cypress assertion becomes one Vitest assertion. Don't loosen one (exact text to a substring, `have.length 3` to "at least one", `toEqual` to `toBeTruthy`), and don't drop one. Merging a few into one matcher (for example several `.its(...).should(...)` into one `toMatchObject`) is fine when it checks the same values. Say so in the PR, because it lowers the assertion count the script reports.
4. **When a migrated test fails, fix how it tests, not what it expects.** Change the locator, the interaction, the waiting or the mock, never the expected value. If you think the Cypress expectation itself was wrong and only passed because of a Cypress quirk, don't change it: leave the test failing and report it.
5. **Only touch spec files.** Don't change components or other source files, and don't change the shared helpers in `/vitest/browser/`. If a helper is missing, report it. Spec-local helpers (for example a package's `test-utils/`) may be ported.

## Checks before you're done

From the repository root:

```sh
# Run the migrated specs (more than one path is fine)
pnpm --filter @kong-ui-public/entities-plugins run test:browser src/components/Foo.browser.spec.ts

# Every migrated spec of the branch keeps its tests: must report 0 errors.
# Each warning (fewer assertions) must be explained in the PR description.
node scripts/checkCypressMigration.mjs --base <base branch of the PR>

# Types: the package has unrelated type errors, so only look at the migrated files
(cd packages/entities/entities-plugins && npx vue-tsc -p tsconfig.json --noEmit | grep 'browser.spec')

npx eslint <migrated files>
```

To debug, run `test:browser:open` instead of `test:browser` for a headed browser with the Vitest UI. Failure screenshots are written to `<package>/node_modules/.vitest/screenshots/`.

## How things map

Import the helpers from `@test-utils/browser`, `page` / `userEvent` from `vitest/browser`, and `describe` / `it` / `expect` / `vi` from `vitest`.

### Mounting

| Cypress | Vitest |
| --- | --- |
| `cy.mount(Comp, options)` | `const screen = await renderComponent(Comp, options)` |
| `cy.mount(Comp, { router })` | `renderComponent(Comp, { router })` |
| `cy.mount(...).then(({ wrapper }) => wrapper.emitted())` | `screen.emitted()` |
| `wrapper.setProps(props)` | `await screen.rerender(props)` |
| `cy.viewport(w, h)` | `await page.viewport(w, h)`. The default is 500 × 500, the same as Cypress. |
| `Cypress.config('viewportHeight')` | `window.innerHeight` |

`renderComponent` installs the same globals as `cy.mount`. A component that throws fails the test, as with `cy.mount`.

### Finding elements

Locators are lazy and find their element again every time they're used, so define them once and reuse them. `screen` finds elements anywhere in `document.body`, which includes teleported modals and popovers.

Locators are strict: acting on or asserting about a locator that matches several elements fails, while Cypress used the first one or checked them all. Pick the one the test means with `.first()` / `.nth(n)`, a `:visible` CSS selector, or a scoped locator. For `contain.text` on several elements, Cypress checked their joined text, so compare against the elements' joined `textContent`.

| Cypress | Vitest |
| --- | --- |
| `cy.getTestId(id)` | `screen.getByTestId(id)` |
| `cy.get(css)` | `screen.getByCss(css)`. Playwright CSS extensions like `:visible` work. |
| `$el.find(css)` / `$el.findTestId(id)` | `locator.getByCss(css)` / `locator.getByTestId(id)` |
| `.eq(n)` / `.first()` / `.last()` | `.nth(n)` / `.first()` / `.last()` |
| `cy.contains(text)` | `screen.getByText(text)`. It's case-insensitive; pass `{ exact: true }` for a whole, case-sensitive match. |
| `cy.contains(css, text)` | `screen.getByCss(css).filter({ hasText: text })` |
| `.within(() => { ... })` | Find from a scoped locator: `const card = screen.getByTestId('card')`, then `card.getByTestId(...)` |
| `.closest(css)` | `await closest(locator, css)` from `@test-utils/browser`. It returns the nearest matching ancestor (or the element itself) and throws when none matches. |
| `.parents(css)` | `.parents` finds every matching ancestor and excludes the element itself, so `closest` doesn't fit a negative check or several matches. Select the ancestor by what it contains: `screen.getByCss('.k-input:has([data-testid="my-input"])')`. It retries and follows re-renders, so `.should('not.exist')` keeps its meaning as `.not.toBeInTheDocument()`. |
| `.filter(css)` | `locator.and(screen.getByCss(css))` |
| `.invoke('attr', name)` / `.invoke('text')` | After the element is there, `locator.element().getAttribute(name)` / `locator.element().textContent` |
| `.then(($el) => ...)` | `locator.element()` gives the DOM element. Wait for it first with `await expect.element(locator).toBeInTheDocument()`, because `element()` doesn't retry. |

### Interacting

Every interaction is async: `await` it.

| Cypress | Vitest |
| --- | --- |
| `.click()` | `await locator.click()` |
| `.click({ force: true })` | `await locator.click({ force: true })` skips the actionability checks but not the visibility check. On a hidden element (e.g. a visually hidden checkbox), wait for it, then `locator.element().click()`, which is what a forced Cypress click did. |
| `.type(text)` into an empty field | `await locator.fill(text)` |
| `.type(text)` that appends to a value, or types keys like `{enter}` | `await userEvent.type(locator, 'text{Enter}')` |
| `.clear()` | `await locator.clear()` |
| `.check()` / `.uncheck()` | Click only when the state has to change, because `.check()` on a checked box did nothing: `if (!(locator.element() as HTMLInputElement).checked) await locator.click()` |
| `.trigger('mouseenter')` / `mouseover` | `await locator.hover()` |
| other `.trigger(event)` | `locator.element().dispatchEvent(new Event(event, { bubbles: true }))` |
| `.focus()` / `.blur()` | `locator.element().focus()` / `locator.element().blur()` |
| `.scrollIntoView()` / `cy.scrollTo()` / `win.scrollTo()` | `locator.element().scrollIntoView()` / `window.scrollTo(...)` |

`fill` and `type` need the `<input>` or `<textarea>` itself. Cypress also typed into a wrapper element, so when a test ID is on a wrapper, go one level down: `screen.getByTestId('ff-key').getByTestId('sensitive-input')`, or `.getByRole('textbox')`.

### Assertions on elements

`await expect.element(locator)` retries until the assertion passes, like `.should()`. Don't assert on `locator.element()` with plain `expect` unless the element is already known to be there.

| Cypress `.should(...)` | `await expect.element(locator)...` |
| --- | --- |
| `'exist'` / `'not.exist'` | `.toBeInTheDocument()` / `.not.toBeInTheDocument()` |
| `'be.visible'` / `'not.be.visible'` | `.toBeVisible()` / `.not.toBeVisible()` |
| `'contain.text', t` / `'contain', t` / `'include.text', t` | `.toHaveTextContent(t)` (a substring match) |
| `'have.text', t` | `.toHaveTextContent(/^exact text$/)` for a whole-text match (escape regular expression characters in `t`) |
| `'match', /re/` on text | `.toHaveTextContent(/re/)` |
| `'have.value', v` | `.toHaveValue(v)`. On `<input type="number">` it compares numbers, so for `have.value '0'` use `await expect.poll(() => (locator.element() as HTMLInputElement).value).toBe('0')`. |
| `'have.attr', name` / `'have.attr', name, value` | `.toHaveAttribute(name)` / `.toHaveAttribute(name, value)` |
| `'have.class', c` | `.toHaveClass(c)` |
| `'have.css', prop, value` | `.toHaveStyle({ [prop]: value })` |
| `'be.disabled'` / `'be.enabled'` / `'be.checked'` / `'be.focused'` | `.toBeDisabled()` / `.toBeEnabled()` / `.toBeChecked()` / `.toHaveFocus()` |
| `'be.empty'` | `.toBeEmptyDOMElement()` |
| `'have.length', n` | `await expect.poll(() => locator.elements()).toHaveLength(n)` |
| `.should(($el) => { ... })` | `await expect.poll(() => valueFrom(locator.element())).toBe(...)`, or wait for the element, then plain `expect` |

### Chai to Vitest

| Chai (inside `.then` / `.should` callbacks) | Vitest |
| --- | --- |
| `expect(a).to.equal(b)` / `.to.eq(b)` | `expect(a).toBe(b)` |
| `.to.deep.equal(b)` / `.to.eql(b)` | `.toEqual(b)` |
| `.to.be.true` / `.to.be.false` / `.to.be.undefined` / `.to.be.null` | `.toBe(true)` / `.toBe(false)` / `.toBeUndefined()` / `.toBeNull()` |
| `.to.have.length(n)` / `.to.have.lengthOf(n)` | `.toHaveLength(n)` |
| `.to.include(x)` / `.to.contain(x)` | `.toContain(x)`; on objects, `.toMatchObject(x)` |
| `.to.have.property(k, v)` | `.toHaveProperty(k, v)` |
| `.to.be.greaterThan(n)` / `.to.be.lessThan(n)` | `.toBeGreaterThan(n)` / `.toBeLessThan(n)` |
| `.to.be.closeTo(n, delta)` | `expect(Math.abs(a - n)).toBeLessThanOrEqual(delta)`. `toBeCloseTo` takes digits, not a delta. |

### Spies

| Cypress | Vitest |
| --- | --- |
| `cy.spy().as('onChange')` | `const onChange = vi.fn()`, passed as the `onChange` prop |
| `cy.get('@onChange').should('have.been.called')` | `await expect.poll(() => onChange).toHaveBeenCalled()` |
| `'have.been.calledOnce'` / `'have.callCount', n` | `.toHaveBeenCalledOnce()` / `.toHaveBeenCalledTimes(n)` |
| `'have.been.calledWith', a, b` | `.toHaveBeenCalledWith(a, b)` |
| `'have.been.calledOnceWith', a` | `.toHaveBeenCalledExactlyOnceWith(a)` |
| `'have.been.calledWithMatch', { a: { b: 1 } }` | `.toHaveBeenCalledWith(expect.objectContaining({ a: expect.objectContaining({ b: 1 }) }))`. Sinon's match is deep and partial, so nest `objectContaining` at every object level. |
| `'have.been.calledWithMatch', Cypress.sinon.match(fn)` | `await expect.poll(() => onChange.mock.calls.some(([value]) => fn(value))).toBe(true)` |
| `'not.have.been.calledWithMatch', Cypress.sinon.match(fn)` | `expect(onChange.mock.calls.some(([value]) => fn(value))).toBe(false)` |
| `.its('lastCall.args.0.config')` | `await expect.poll(() => onChange.mock.lastCall?.[0]?.config)...` |

### Network

`mockRequest` replaces `cy.intercept`. Await it before rendering the component. Its `url` is matched like a Cypress URL glob: `*` and `**` match anything, the query string only counts when the pattern has a `?`, and the latest matching mock wins.

| Cypress | Vitest |
| --- | --- |
| `cy.intercept({ method: 'GET', url }, { statusCode, body, headers, delay }).as('getX')` | `const getX = await mockRequest({ method: 'get', url, status, body, headers, delay })` |
| `cy.intercept('GET', url, { body })` | `await mockRequest({ method: 'get', url, body })` |
| `cy.intercept(matcher, (req) => req.reply({ statusCode, body }))` | `mockRequest({ ..., status, body: (request) => ... })`. `request.query.get('size')` replaces `req.query.size`. |
| a reply only for some requests (`if (...) req.reply(...)`) | `mockRequest({ ..., when: (request) => ... })`. Declined requests go to the previous mock. |
| `cy.intercept(matcher).as('x')` without a response | `const x = await mockRequest({ ..., passthrough: true })` |
| the 1st, 2nd, ... `cy.wait('@x')` | `await waitForRequests(x)`, then `await waitForRequests(x, 2)`, ... The nth `cy.wait` waited until there were at least n requests, so don't use `toHaveLength(n)` for it: it fails when one more has already arrived. |
| `cy.wait('@x').its('request.body')` | `x[i].body`, after `await waitForRequests(x, i + 1)` |
| `.its('request.url')` / `req.query` | `x[i].url.href` / `x[i].query` |
| `cy.get('@x.all').should('have.length', n)` | `await expect.poll(() => x).toHaveLength(n)`: an exact count |

For anything else, use the MSW worker: `await startNetwork()`, then `network.use(http.get(url, resolver))`.

### Other

| Cypress | Vitest |
| --- | --- |
| `cy.on('uncaught:exception', (err) => !err.message.includes('ResizeObserver loop'))` | Delete it: the shared config ignores that error everywhere |
| Monaco's `Canceled` rejections, when an editor is disposed with work pending | Nothing to do: the shared config ignores them everywhere. Don't add waits or listeners for them. |
| `wrapper.vm` / `findComponent(...).vm` | Not available. Assert on what the component renders or emits. If a test has to call an exposed method, render the component inside a wrapper with a template ref: `renderComponent(() => h(Comp, { ref: compRef }))`. |
| `cy.then(() => ...)`, `.then(...)` chains, `cy.wrap(value)` | Plain `await` code and values |
| `Cypress.Buffer.from(text)` | What the code under test needs, usually `new TextEncoder().encode(text)` or `new Blob([text])` |
| `cy.window().then((win) => ...)` | `window` |
