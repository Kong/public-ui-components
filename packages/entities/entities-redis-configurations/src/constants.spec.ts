import { describe, expect, it } from 'vitest'
import { FORMS_CONFIG } from './constants'

describe('FORMS_CONFIG', () => {
  // Hosts provide the form config by this string key, so renaming it would
  // break the injection without an error
  it('keeps the key hosts provide the form config by', () => {
    expect(FORMS_CONFIG).toBe('kong-ui-forms-config')
  })
})
