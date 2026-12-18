// Load `vue` before any spec module. Otherwise the pre-bundled `@kong/icons` chunk can be evaluated
// before the `vue` chunk it depends on, and fails with "isFunction is not a function".
import 'vue'
import { afterEach, beforeEach } from 'vitest'
import './locators'
import { resetNetwork } from './network'
import { assertNoVueErrors } from './vue-errors'

// Same base styles as the Cypress component test page (`cypress/support/component-index.html`).
// The Inter web font itself isn't loaded, so text falls back to the default sans-serif font when Inter isn't installed.
document.body.style.fontFamily = "'Inter', sans-serif"
document.body.style.margin = '0'
document.body.style.padding = '0'

// Cypress clears the storage before each test, and some components persist preferences in it
beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

afterEach(() => {
  resetNetwork()
  assertNoVueErrors()
})
