import { describe, expect, it, vi } from 'vitest'
import { cloneDeep } from 'lodash-es'
import { createPluginFormAgentTools, TOOL_NAMESPACE } from './tools'

import type { LuaFormSchema } from '../../../utils/lua-schema-to-zod'
import type { PluginFormAgentToolsOptions } from './tools'
import type { AgentTool } from './types'

const schema: LuaFormSchema = {
  fields: [
    { enabled: { type: 'boolean', default: true } },
    {
      config: {
        type: 'record',
        required: true,
        fields: [
          { minute: { type: 'number', gt: 0 } },
          { policy: { type: 'string', one_of: ['local', 'redis'], default: 'local' } },
          { limits: { type: 'array', elements: { type: 'integer', between: [1, 100] } } },
          { headers: { type: 'map', keys: { type: 'string' }, values: { type: 'string' } } },
          {
            redis: {
              type: 'record',
              fields: [
                { host: { type: 'string', referenceable: true } },
                { tls: { type: 'record', fields: [{ verify: { type: 'boolean' } }] } },
              ],
            },
          },
        ],
      },
    },
  ],
}

function setup(options: Partial<PluginFormAgentToolsOptions> = {}) {
  let value: Record<string, any> = { enabled: true, config: { minute: 5, policy: 'local', limits: [10] } }
  const setValue = vi.fn((next: Record<string, any>) => {
    value = next
  })
  const reveal = vi.fn(async () => ({}))
  const tools = createPluginFormAgentTools({
    pluginName: 'rate-limiting',
    schema,
    getValue: () => cloneDeep(value),
    setValue,
    reveal,
    ...options,
  })
  const tool = (name: string): AgentTool => {
    const found = tools.find(t => t.name === `${TOOL_NAMESPACE}.${name}`)
    if (!found) throw new Error(`no tool ${name}`)
    return found
  }
  return { tools, tool, setValue, reveal, getValue: () => value }
}

describe('createPluginFormAgentTools', () => {
  it('names the tools in its namespace, and has no validate tool without a validator', () => {
    const { tools } = setup()

    expect(tools.map(t => t.name)).toEqual([
      'kong_plugin_form.get_schema',
      'kong_plugin_form.get_value',
      'kong_plugin_form.set_fields',
      'kong_plugin_form.reveal',
    ])
  })

  it('links the docs in the description of get_schema', () => {
    const { tool } = setup({
      docs: { overview: 'https://docs.test/rate-limiting.md', reference: 'https://docs.test/rate-limiting/reference.md' },
    })

    expect(tool('get_schema').description).toContain('Docs: https://docs.test/rate-limiting.md')
    expect(tool('get_schema').description).toContain('Configuration reference: https://docs.test/rate-limiting/reference.md')
    expect(tool('get_schema').description).toContain('do not navigate this tab')
  })

  describe('get_schema', () => {
    it('returns the JSON Schema of the whole form', async () => {
      const result: any = await setup().tool('get_schema').execute({})

      expect(result.ok).toBe(true)
      expect(result.schema).toMatchObject({
        type: 'object',
        properties: { config: { type: 'object', properties: { policy: { default: 'local', anyOf: [{ enum: ['local', 'redis'] }, { type: 'null' }] } } } },
        required: ['config'],
      })
    })

    it('returns the JSON Schema of the field at a path', async () => {
      const result: any = await setup().tool('get_schema').execute({ path: 'config.limits[0]' })

      expect(result).toEqual({ ok: true, schema: { type: 'integer', minimum: 1, maximum: 100 } })
    })

    it('does not expand records below the depth', async () => {
      // `config` is the first level, `config.redis` the second
      const result: any = await setup().tool('get_schema').execute({ path: 'config', depth: 2 })

      const redis = result.schema.properties.redis
      expect(redis.anyOf[0].properties).toHaveProperty('host')
      expect(redis.anyOf[0].properties.tls.description).toContain('Not expanded')
      expect(redis.anyOf[0].properties.tls.anyOf[0].properties).toEqual({})
    })

    it('reports a path with no field', async () => {
      const result: any = await setup().tool('get_schema').execute({ path: 'config.nope' })

      expect(result).toEqual({ ok: false, errors: [{ code: 'INVALID_PATH', message: 'no field at "config.nope"', path: 'config.nope' }] })
    })
  })

  describe('get_value', () => {
    it('returns the whole value', async () => {
      const result: any = await setup().tool('get_value').execute({})

      expect(result).toEqual({ ok: true, value: { enabled: true, config: { minute: 5, policy: 'local', limits: [10] } } })
    })

    it('rejects paths that are not an array', async () => {
      expect(await setup().tool('get_value').execute({ paths: 'config.minute' })).toMatchObject({
        ok: false,
        errors: [{ code: 'INVALID_VALUE' }],
      })
    })

    it('returns the values at paths, `null` for a missing one', async () => {
      const result: any = await setup().tool('get_value').execute({ paths: ['config.minute', 'config.limits[0]', 'config.redis.host'] })

      expect(result).toEqual({ ok: true, values: { 'config.minute': 5, 'config.limits[0]': 10, 'config.redis.host': null } })
    })
  })

  describe('set_fields', () => {
    it('sets valid values, creating the records on the way', async () => {
      const { tool, getValue } = setup()

      const result: any = await tool('set_fields').execute({
        patches: [
          { path: 'config.policy', value: 'redis' },
          { path: 'config.redis.host', value: '{vault://env/redis-host}' },
          { path: 'config.headers["x-id"]', value: 'abc' },
        ],
      })

      expect(result).toEqual({ ok: true, applied: ['config.policy', 'config.redis.host', 'config.headers.x-id'] })
      expect(getValue().config).toMatchObject({
        policy: 'redis',
        redis: { host: '{vault://env/redis-host}' },
        headers: { 'x-id': 'abc' },
      })
    })

    it('sets nothing when any value is invalid', async () => {
      const { tool, setValue } = setup()

      const result: any = await tool('set_fields').execute({
        patches: [
          { path: 'config.policy', value: 'redis' },
          { path: 'config.minute', value: 0 },
        ],
      })

      expect(result.ok).toBe(false)
      expect(result.errors).toEqual([expect.objectContaining({ code: 'INVALID_VALUE', path: 'config.minute' })])
      expect(setValue).not.toHaveBeenCalled()
    })

    it('reports the path of an invalid value inside the value', async () => {
      const result: any = await setup().tool('set_fields').execute({ patches: [{ path: 'config.limits', value: [1, 200] }] })

      expect(result.errors).toEqual([expect.objectContaining({ code: 'INVALID_VALUE', path: 'config.limits.1' })])
    })

    it('clears a field that is not required with `null`', async () => {
      const { tool, getValue } = setup()

      expect(await tool('set_fields').execute({ patches: [{ path: 'config.minute', value: null }] })).toMatchObject({ ok: true })
      expect(getValue().config.minute).toBeNull()
    })

    it('rejects `null` on a required field', async () => {
      const result: any = await setup().tool('set_fields').execute({ patches: [{ path: 'config', value: null }] })

      expect(result.ok).toBe(false)
    })

    it('appends an array item at the index past the end, and rejects one further', async () => {
      const { tool, getValue } = setup()

      expect(await tool('set_fields').execute({ patches: [{ path: 'config.limits[1]', value: 20 }] })).toMatchObject({ ok: true })
      expect(getValue().config.limits).toEqual([10, 20])

      const result: any = await tool('set_fields').execute({ patches: [{ path: 'config.limits.5', value: 30 }] })
      expect(result.errors).toEqual([expect.objectContaining({ code: 'INVALID_PATH', path: 'config.limits.5' })])
    })

    it('rejects an index past the end of an array inside the path', async () => {
      const { tool, setValue } = setup({
        schema: {
          fields: [{
            config: {
              type: 'record',
              fields: [{ nodes: { type: 'array', elements: { type: 'record', fields: [{ host: { type: 'string' } }] } } }],
            },
          }],
        },
      })

      const result: any = await tool('set_fields').execute({ patches: [{ path: 'config.nodes.2.host', value: '10.0.0.1' }] })

      expect(result.errors).toEqual([expect.objectContaining({ code: 'INVALID_PATH', path: 'config.nodes.2' })])
      expect(setValue).not.toHaveBeenCalled()
    })

    it('rejects a path with no field, or no path at all', async () => {
      const { tool } = setup()

      expect(await tool('set_fields').execute({ patches: [{ path: 'config.nope', value: 1 }] })).toMatchObject({
        ok: false,
        errors: [{ code: 'INVALID_PATH', path: 'config.nope' }],
      })
      expect(await tool('set_fields').execute({ patches: [{ path: '', value: {} }] })).toMatchObject({ ok: false })
      expect(await tool('set_fields').execute({ patches: [] })).toMatchObject({ ok: false })
    })
  })

  it('reveals a field', async () => {
    const { tool, reveal } = setup()

    expect(await tool('reveal').execute({ path: 'config.minute' })).toEqual({ ok: true, revealed: true })
    expect(reveal).toHaveBeenCalledWith('config.minute')
  })

  it('validates with the validator', async () => {
    const validate = vi.fn(async () => ({ valid: false, errors: [{ path: 'config.minute', message: 'required' }] }))
    const { tool } = setup({ validate })

    expect(await tool('validate').execute({})).toEqual({
      ok: true,
      valid: false,
      errors: [{ path: 'config.minute', message: 'required' }],
    })
  })
})
