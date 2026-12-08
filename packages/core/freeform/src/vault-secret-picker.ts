import type { Slot } from 'vue'

// The vault secret picker rendered next to referenceable fields
// (`StringField`, `NumberField`). freeform does not depend on
// `@kong-ui-public/entities-vaults`: the host renders the picker and provides
// it as a slot.
//
// Internal to this package: not exported from the package entry, because
// `@kong-ui-public/entities-plugins` re-exports this package and exports its
// own `AUTOFILL_SLOT` for the same key.

/**
 * Injection key of the vault secret picker slot.
 *
 * The value keeps its legacy name from `@kong-ui-public/forms`: hosts provide
 * the slot by this string (as `AUTOFILL_SLOT`), so it must not change.
 */
export const VAULT_SECRET_PICKER_SLOT = 'autofillSlot'

export interface VaultSecretPickerSlotProps {
  /** `referenceable` tells the host whether to render the picker */
  schema: Record<string, any>
  value: any
  /** Writes the picked secret reference back to the field */
  update: (value: any) => void
  /**
   * Set when the host field is disabled (e.g. by freeform's version
   * compatibility check) — the picker should not be interactive while this
   * is true.
   */
  disabled?: boolean
}

export type VaultSecretPickerSlot = Slot<VaultSecretPickerSlotProps>
