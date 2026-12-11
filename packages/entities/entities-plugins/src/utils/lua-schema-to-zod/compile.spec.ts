import { describe, expect, it } from 'vitest'
import rateLimitingSchema from '../../../fixtures/schemas/rate-limiting'
import corsSchema from '../../../fixtures/schemas/cors'
import { compileLuaField, compileLuaSchema } from './compile'

import type { LuaField, LuaFormSchema } from './types'

const base = { fault_tolerant: true, sync_rate: -1, hide_client_headers: false, redis: {} }

describe('compileLuaSchema', () => {
  describe('validation', () => {
    it('accepts a valid rate-limiting config', () => {
      const { schema } = compileLuaSchema(rateLimitingSchema)

      const result = schema.safeParse({
        config: {
          ...base,
          minute: 100,
          policy: 'redis',
          redis: { host: 'redis.internal', port: 6379, timeout: 2000 },
          error_code: 429,
          error_message: 'slow down',
        },
      })

      expect(result.success).toBe(true)
    })

    it('rejects a number outside its `between` range', () => {
      const { schema } = compileLuaSchema(rateLimitingSchema)

      expect(schema.safeParse({ config: { ...base, redis: { port: 999999 } } }).success).toBe(false)
    })

    it('rejects a string not in `one_of`', () => {
      const { schema } = compileLuaSchema(rateLimitingSchema)

      expect(schema.safeParse({ config: { ...base, limit_by: 'not-a-real-option' } }).success).toBe(false)
    })

    it('enforces `starts_with` and `match_none`', () => {
      const { schema } = compileLuaSchema(rateLimitingSchema)

      expect(schema.safeParse({ config: { ...base, path: '/ok/path' } }).success).toBe(true)
      expect(schema.safeParse({ config: { ...base, path: 'missing-leading-slash' } }).success).toBe(false)
      expect(schema.safeParse({ config: { ...base, path: '/has//empty//segment' } }).success).toBe(false)
    })

    it('accepts a vault reference on a `referenceable` field', () => {
      const { schema } = compileLuaSchema(rateLimitingSchema)

      expect(schema.safeParse({ config: { ...base, redis: { host: '{vault://env/redis-host}' } } }).success).toBe(true)
    })

    it('accepts an explicit `null` on a field that is not required', () => {
      const { schema } = compileLuaSchema(rateLimitingSchema)

      expect(schema.safeParse({ config: { ...base, minute: null, limit_by: null } }).success).toBe(true)
    })

    it('rejects a missing or `null` required field', () => {
      const { schema } = compileLuaSchema({ fields: [{ name: { type: 'string', required: true } }] })

      expect(schema.safeParse({}).success).toBe(false)
      expect(schema.safeParse({ name: null }).success).toBe(false)
      expect(schema.safeParse({ name: 'ok' }).success).toBe(true)
    })

    it('does not require an `auto` field', () => {
      const { schema } = compileLuaSchema({ fields: [{ id: { type: 'string', uuid: true, required: true, auto: true } }] })

      expect(schema.safeParse({}).success).toBe(true)
    })

    it('counts string lengths in bytes', () => {
      const { schema } = compileLuaField({ type: 'string', len_max: 3 }, 'name')

      expect(schema.safeParse('abc').success).toBe(true)
      // 2 characters, 6 bytes
      expect(schema.safeParse('中文').success).toBe(false)
    })

    it('skips a `match_any` check with a pattern it can not translate', () => {
      const { schema } = compileLuaField({ type: 'string', match_any: { patterns: ['%b()', '^a+$'] } }, 'name')

      // Only the `%b()` alternative allows it: the server decides
      expect(schema.safeParse('(x)').success).toBe(true)
    })

    it('enforces a `match_any` check it can translate', () => {
      const { schema } = compileLuaField({ type: 'string', match_any: { patterns: ['^a+$', '^b+$'] } }, 'name')

      expect(schema.safeParse('bb').success).toBe(true)
      expect(schema.safeParse('ab').success).toBe(false)
    })

    it('rejects an empty string unless `len_min` allows it', () => {
      expect(compileLuaField({ type: 'string' }, 'name').schema.safeParse('').success).toBe(false)
      expect(compileLuaField({ type: 'string', len_min: 0 }, 'name').schema.safeParse('').success).toBe(true)
    })
  })

  describe('JSON Schema', () => {
    it('keeps the type of a required field', () => {
      const json = compileLuaSchema({ fields: [{ name: { type: 'string', required: true } }] }).toJSONSchema()

      expect(json).toMatchObject({
        type: 'object',
        properties: { name: { type: 'string', minLength: 1 } },
        required: ['name'],
      })
      expect(json).not.toHaveProperty('$schema')
    })

    it('leaves a field with a default out of `required`', () => {
      const json = compileLuaSchema({ fields: [{ name: { type: 'string', required: true, default: 'x' } }] }).toJSONSchema()

      expect(json.required).toBeUndefined()
      expect(json).toMatchObject({ properties: { name: { default: 'x' } } })
    })

    it('carries the field description', () => {
      const json = compileLuaField(
        { type: 'integer', between: [0, 65535], description: 'A port.' },
        'port',
      ).toJSONSchema()

      expect(json).toMatchObject({
        description: 'A port.',
        anyOf: [{ type: 'integer', minimum: 0, maximum: 65535 }, { type: 'null' }],
      })
    })

    it('describes a vault reference on a `referenceable` field', () => {
      const json = compileLuaField({ type: 'string', referenceable: true, required: true }, 'host').toJSONSchema()

      expect(json).toMatchObject({
        anyOf: [
          { type: 'string' },
          { type: 'string', pattern: expect.stringContaining('vault'), description: expect.stringContaining('vault reference') },
        ],
      })
    })

    it('turns one translatable pattern into `pattern`', () => {
      const json = compileLuaField({ type: 'string', required: true, match: '^%d+$' }, 'code').toJSONSchema()

      expect(json).toMatchObject({ type: 'string', pattern: '^\\d+$' })
    })

    it('describes Lua patterns and prefixes JSON Schema can not express', () => {
      const json = compileLuaField({
        type: 'string',
        required: true,
        starts_with: '/',
        match_none: [{ pattern: '//', err: 'must not have empty segments' }],
      }, 'path').toJSONSchema()

      expect(json.description).toContain('Must start with "/".')
      expect(json.description).toContain('Must not match the Lua pattern `//`.')
    })

    it('marks a set as unique items', () => {
      const field: LuaField = { type: 'set', required: true, elements: { type: 'string' } }

      expect(compileLuaField(field, 'protocols').toJSONSchema()).toMatchObject({
        type: 'array',
        uniqueItems: true,
        items: { type: 'string' },
      })
    })

    it('describes a map with its keys and values', () => {
      const field: LuaField = { type: 'map', required: true, keys: { type: 'string' }, values: { type: 'integer' }, len_max: 2 }

      expect(compileLuaField(field, 'headers').toJSONSchema()).toMatchObject({
        type: 'object',
        additionalProperties: { type: 'integer' },
        maxProperties: 2,
      })
    })

    it('converts a whole plugin schema', () => {
      const json = compileLuaSchema(corsSchema as LuaFormSchema).toJSONSchema()

      expect(json).toMatchObject({
        type: 'object',
        properties: {
          config: { type: 'object', properties: { origins: expect.any(Object) } },
        },
      })
    })
  })
})
