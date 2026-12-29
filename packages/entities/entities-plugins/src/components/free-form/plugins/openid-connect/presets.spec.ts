import { describe, expect, it } from 'vitest'
import { OIDC_PRESETS } from './presets'
import schemaOidc from '../../../../../fixtures/schemas/oidc'
import { OIDC_GROUPS } from './taxonomy'

/**
 * A preset writes real config values, so a key that no longer exists or a value
 * outside a field's `one_of` would produce a plugin the gateway rejects — at
 * save time, long after the user picked the example. These checks move that
 * failure to the build.
 */

const configSchema = (schemaOidc as any).fields
  .find((field: Record<string, any>) => 'config' in field).config

const fieldSchema = (key: string): Record<string, any> | undefined =>
  configSchema.fields.find((field: Record<string, any>) => Object.keys(field)[0] === key)?.[key]

const groupIds = new Set(OIDC_GROUPS.map(group => group.id))

describe('OIDC_PRESETS', () => {
  it('has unique ids', () => {
    const ids = OIDC_PRESETS.map(preset => preset.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it.each(OIDC_PRESETS)('$id lands on a real group', (preset) => {
    expect(groupIds.has(preset.landingGroupId)).toBe(true)
  })

  it.each(OIDC_PRESETS)('$id sets at least one field', (preset) => {
    expect(Object.keys(preset.config).length).toBeGreaterThan(0)
  })

  it.each(OIDC_PRESETS)('$id only sets fields the schema has', (preset) => {
    for (const key of Object.keys(preset.config)) {
      expect(fieldSchema(key), `config.${key} is not in the schema`).toBeDefined()
    }
  })

  it.each(OIDC_PRESETS)('$id only sets values the schema allows', (preset) => {
    for (const [key, value] of Object.entries(preset.config)) {
      const schema = fieldSchema(key)!
      const allowed: string[] | undefined = schema.one_of ?? schema.elements?.one_of
      if (!allowed) {
        continue
      }
      for (const entry of Array.isArray(value) ? value : [value]) {
        expect(allowed, `config.${key} rejects ${JSON.stringify(entry)}`).toContain(entry)
      }
    }
  })

  /**
   * The mechanism in `presets.ts` only works if applying a preset actually
   * changes something: a value equal to the field's default is not "modified",
   * so it would be absent from the Modified chip the card sends the user to,
   * while still being counted in that card's "Sets N settings" label.
   */
  it.each(OIDC_PRESETS)('$id only sets values that differ from the default', (preset) => {
    for (const [key, value] of Object.entries(preset.config)) {
      const { default: defaultValue } = fieldSchema(key)!
      expect(value, `config.${key} is already ${JSON.stringify(defaultValue)} by default`)
        .not.toEqual(defaultValue)
    }
  })

  it.each(OIDC_PRESETS)('$id points at a plugin docs page', (preset) => {
    expect(preset.docsUrl).toMatch(/^https:\/\/developer\.konghq\.com\/plugins\/openid-connect\//)
  })
})
