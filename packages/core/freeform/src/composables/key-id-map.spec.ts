import { describe, expect, it } from 'vitest'

import { serializeData, deserializeData } from './key-id-map'
import { buildSchemaMap, generalizePath } from './schema'

import type { FormSchema } from '../form-schema'
import type { KeyId } from '../types'

const schema: FormSchema = {
  type: 'record',
  fields: [
    {
      config: {
        type: 'record',
        fields: [
          { headers: { type: 'map', keys: { type: 'string' }, values: { type: 'string' } } },
        ],
      },
    },
  ],
}
const schemaMap = buildSchemaMap(schema)
const getSchema = ((path?: string) => schemaMap[path ? generalizePath(path, schemaMap) : '']) as Parameters<typeof serializeData>[1]

function createStore() {
  const names = new Map<KeyId, string>()
  let counter = 0
  return {
    createKeyId: (name: string) => {
      const id: KeyId = `kid:${++counter}`
      names.set(id, name)
      return id
    },
    getName: (id: KeyId) => names.get(id),
  }
}

describe('serializeData with a base path', () => {
  it('replaces map keys with key IDs for data under a subtree', () => {
    const { createKeyId, getName } = createStore()

    const serialized = serializeData({ headers: { 'X-Foo': 'bar' } }, getSchema, createKeyId, 'config')

    const ids = Object.keys(serialized.headers)
    expect(ids).toHaveLength(1)
    expect(ids[0]).toMatch(/^kid:\d+$/)
    expect(serialized.headers[ids[0]]).toBe('bar')

    // Round trip: the entry survives deserialization
    expect(deserializeData({ config: serialized }, getSchema, getName))
      .toEqual({ config: { headers: { 'X-Foo': 'bar' } } })
  })
})
