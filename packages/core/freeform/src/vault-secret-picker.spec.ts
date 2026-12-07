import { describe, expect, it } from 'vitest'
import { VAULT_SECRET_PICKER_SLOT } from './vault-secret-picker'

describe('VAULT_SECRET_PICKER_SLOT', () => {
  // Hosts provide the vault secret picker slot by this string key, so renaming
  // it would make the picker disappear without an error
  it('keeps the key hosts provide the vault secret picker slot by', () => {
    expect(VAULT_SECRET_PICKER_SLOT).toBe('autofillSlot')
  })
})
