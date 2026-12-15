import { describe, expect, it } from 'vitest'

import { schemaUsesClassification, stripLuaCommentsAndStrings } from './custom-plugin-classification'

const schemaWithField = (field: string): string => `
local typedefs = require "kong.db.schema.typedefs"

return {
  name = "my-plugin",
  fields = {
    { config = {
        type = "record",
        fields = {
          ${field},
        },
    } },
  },
}
`

describe('schemaUsesClassification', () => {
  it.each([
    ['a typedefs tier', '{ secret = { type = "string", classification = typedefs.classification.CONFIDENTIAL } }'],
    ['a tier held in a local', '{ secret = { type = "string", classification = CONFIDENTIAL } }'],
    ['a string tier', '{ secret = { type = "string", classification = "confidential" } }'],
    ['the attribute as the first key', '{ secret = { classification = CONFIDENTIAL, type = "string" } }'],
    ['a string key', '{ secret = { type = "string", ["classification"] = CONFIDENTIAL } }'],
    ['a long string key', '{ secret = { type = "string", [ [[classification]] ] = CONFIDENTIAL } }'],
    ['a semicolon separator', '{ secret = { type = "string"; classification = CONFIDENTIAL } }'],
    ['no spaces', '{ secret = {type="string",classification=CONFIDENTIAL} }'],
  ])('detects %s', (_, field) => {
    expect(schemaUsesClassification(schemaWithField(field))).toBe(true)
  })

  it('detects the attribute on a new line', () => {
    expect(schemaUsesClassification(schemaWithField(`{ secret = {
            type = "string",
            classification = CONFIDENTIAL,
          } }`))).toBe(true)
  })

  it.each([
    ['an empty schema', ''],
    ['a schema without classification', schemaWithField('{ greeting = { type = "string", default = "hello" } }')],
    ['a line comment', schemaWithField('{ greeting = { type = "string" } } -- , classification = CONFIDENTIAL')],
    ['a block comment', schemaWithField('{ greeting = { type = "string" --[[ , classification = CONFIDENTIAL ]] } }')],
    ['a leveled block comment', schemaWithField('{ greeting = { type = "string" --[==[ , classification = X ]] ]==] } }')],
    ['a string value', schemaWithField('{ note = { type = "string", description = "{ classification = CONFIDENTIAL }" } }')],
    ['a long string value', schemaWithField('{ note = { type = "string", description = [[, classification = X]] } }')],
    ['a similar field name', schemaWithField('{ classification_note = { type = "string" } }')],
    ['a field named classification', schemaWithField('{ classification = { type = "string" } }')],
    ['a prefixed field name', schemaWithField('{ data_classification = { type = "string" } }')],
    ['an equality check', 'return { f = function(t) return { t.x, classification == nil } end }'],
    ['a field access only', 'local tiers = typedefs.classification'],
  ])('ignores %s', (_, schema) => {
    expect(schemaUsesClassification(schema)).toBe(false)
  })

  it.each([null, undefined])('returns false for %s', (schema) => {
    expect(schemaUsesClassification(schema)).toBe(false)
  })
})

describe('stripLuaCommentsAndStrings', () => {
  it('keeps code and blanks out comments and strings', () => {
    expect(stripLuaCommentsAndStrings('local a = "x--y" -- note\nlocal b = \'it\\\'s\'')).toBe('local a = ""  \nlocal b = ""')
  })

  it('treats an unterminated block comment as running to the end', () => {
    expect(stripLuaCommentsAndStrings('local a = 1 --[[ open')).toBe('local a = 1  ')
  })
})
