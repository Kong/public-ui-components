// Load `vue` before any spec module. Otherwise the pre-bundled `@kong/icons` chunk can be evaluated
// before the `vue` chunk it depends on, and fails with "isFunction is not a function".
import 'vue'
import { afterEach } from 'vitest'
import { assertNoVueErrors } from './vue-errors'

// Same base styles as the Cypress component test page (`cypress/support/component-index.html`)
document.body.style.margin = '0'
document.body.style.padding = '0'

afterEach(() => {
  assertNoVueErrors()
})
