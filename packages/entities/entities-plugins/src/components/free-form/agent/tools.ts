import { cloneDeep, get } from 'lodash-es'
import { formatDataPath, parseDataPath } from '@kong-ui-public/freeform'
import { compileLuaField, compileLuaSchema } from '../../../utils/lua-schema-to-zod'
import { findFieldAtPath, limitFieldDepth, limitFieldsDepth } from './schema-path'

import type { CompiledLuaSchema, LuaFormSchema } from '../../../utils/lua-schema-to-zod'
import type { FieldAtPath } from './schema-path'
import type { AgentTool, PluginFormDocs, PluginFormValidate, ToolError, ToolResult } from './types'

/** The prefix of every tool name */
export const TOOL_NAMESPACE = 'kong_plugin_form'

/** How many levels of records `get_schema` expands below the path it reads */
export const DEFAULT_SCHEMA_DEPTH = 3

export interface PluginFormAgentToolsOptions {
  pluginName: string
  /** The schema the form renders */
  schema: LuaFormSchema
  getValue: () => Record<string, any>
  setValue: (value: Record<string, any>) => void
  reveal: (path: string) => Promise<unknown>
  docs?: PluginFormDocs
  /** Without it, there is no `validate` tool */
  validate?: PluginFormValidate
}

interface Patch {
  path: string
  value?: unknown
}

const PATH_FORMAT = 'Paths are dot-separated, array indexes included, e.g. `config.limits.0` (`config.limits[0]` works too); a map key with `.`, `[`, `]` or `"` in it goes in quoted brackets, e.g. `config.headers["x.y"]`. An empty path is the whole form.'

function parsePath(path: unknown): { segments: string[] } | { error: ToolError } {
  if (typeof path !== 'string') {
    return { error: { code: 'INVALID_PATH', message: 'path must be a string' } }
  }
  try {
    return { segments: path === '' ? [] : parseDataPath(path) }
  } catch {
    return { error: { code: 'INVALID_PATH', message: `malformed path "${path}"`, path } }
  }
}

function describeDocs(docs: PluginFormDocs | undefined): string {
  if (!docs) {
    return ''
  }
  const links = [
    docs.overview && `Docs: ${docs.overview}`,
    `Configuration reference: ${docs.reference}`,
  ].filter(Boolean).join('\n')
  return `\n${links}\nRead the docs with your own fetch tool: do not navigate this tab, or the form and its unsaved changes are lost. The docs describe the latest Gateway version: where they disagree with get_schema, get_schema wins.`
}

function indexPastEnd(array: unknown[], segments: string[], i: number): ToolError {
  return {
    code: 'INVALID_PATH',
    message: `index ${segments[i]} is past the end of the array (length ${array.length}): append at index ${array.length}`,
    path: formatDataPath(segments.slice(0, i + 1)),
  }
}

/**
 * Sets `value` at the path in `data`, creating the records and arrays on the
 * way as the schema has them.
 *
 * @returns An error when an array index on the path is past the end of its
 * array, which would leave holes in it
 */
function setAtPath(data: Record<string, any>, segments: string[], value: unknown, schema: LuaFormSchema): ToolError | undefined {
  let current: any = data
  for (let i = 0; i < segments.length - 1; i++) {
    const segment = segments[i]
    if (Array.isArray(current) && Number(segment) > current.length) {
      return indexPastEnd(current, segments, i)
    }
    if (current[segment] == null) {
      const field = findFieldAtPath(schema, segments.slice(0, i + 1))?.field
      current[segment] = field?.type === 'array' || field?.type === 'set' ? [] : {}
    }
    current = current[segment]
  }

  const last = segments.length - 1
  if (Array.isArray(current) && Number(segments[last]) > current.length) {
    return indexPastEnd(current, segments, last)
  }
  current[segments[last]] = value
  return undefined
}

/**
 * The tools that let an agent read and fill a plugin form.
 */
export function createPluginFormAgentTools(options: PluginFormAgentToolsOptions): AgentTool[] {
  const { pluginName, schema, docs } = options
  const docsText = describeDocs(docs)

  // Compiling a field is cheap, but an agent may write the same field many times
  const compiledFields = new WeakMap<FieldAtPath['field'], CompiledLuaSchema>()
  const compiledElements = new WeakMap<FieldAtPath['field'], CompiledLuaSchema>()
  function compileField({ field, label, element }: FieldAtPath): CompiledLuaSchema {
    const cache = element ? compiledElements : compiledFields
    let compiled = cache.get(field)
    if (!compiled) {
      compiled = compileLuaField(field, label, { element })
      cache.set(field, compiled)
    }
    return compiled
  }

  const getSchema: AgentTool<{ path?: string, depth?: number }, ToolResult> = {
    name: `${TOOL_NAMESPACE}.get_schema`,
    title: 'Get plugin form schema',
    description: `Returns the JSON Schema of the "${pluginName}" plugin form, or of the field at a path. Records nested deeper than \`depth\` are not expanded: read them with their own path. ${PATH_FORMAT}${docsText}`,
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'The field to describe. Omit for the whole form.' },
        depth: { type: 'integer', minimum: 0, description: `How many levels of records to expand. Defaults to ${DEFAULT_SCHEMA_DEPTH}.` },
      },
    },
    annotations: { readOnly: true },
    execute: async ({ path = '', depth = DEFAULT_SCHEMA_DEPTH }) => {
      const parsed = parsePath(path)
      if ('error' in parsed) {
        return { ok: false, errors: [parsed.error] }
      }
      if (!parsed.segments.length) {
        return { ok: true, schema: compileLuaSchema({ fields: limitFieldsDepth(schema.fields, depth) }).toJSONSchema() }
      }
      const found = findFieldAtPath(schema, parsed.segments)
      if (!found) {
        return { ok: false, errors: [{ code: 'INVALID_PATH', message: `no field at "${path}"`, path }] }
      }
      const limited = { ...found, field: limitFieldDepth(found.field, depth) }
      // Not cached: `limited` is a new object on every call
      return { ok: true, schema: compileLuaField(limited.field, limited.label, { element: limited.element }).toJSONSchema() }
    },
  }

  const getValue: AgentTool<{ paths?: string[] }, ToolResult> = {
    name: `${TOOL_NAMESPACE}.get_value`,
    title: 'Get plugin form values',
    description: `Returns the current values of the "${pluginName}" plugin form, as the form would save them, including unsaved changes. Fields hidden by the values of others are left out. ${PATH_FORMAT}`,
    inputSchema: {
      type: 'object',
      properties: {
        paths: { type: 'array', items: { type: 'string' }, description: 'The fields to read. Omit for the whole form.' },
      },
    },
    annotations: { readOnly: true, untrustedContent: true },
    execute: async ({ paths }) => {
      const value = options.getValue()
      if (!paths) {
        return { ok: true, value }
      }
      if (!Array.isArray(paths)) {
        return { ok: false, errors: [{ code: 'INVALID_VALUE', message: 'paths must be an array of strings' }] }
      }

      const values: Record<string, unknown> = {}
      const errors: ToolError[] = []
      for (const path of paths) {
        const parsed = parsePath(path)
        if ('error' in parsed) {
          errors.push(parsed.error)
          continue
        }
        values[path] = parsed.segments.length ? get(value, parsed.segments) ?? null : value
      }
      return errors.length ? { ok: false, errors } : { ok: true, values }
    },
  }

  const setFields: AgentTool<{ patches?: Patch[] }, ToolResult> = {
    name: `${TOOL_NAMESPACE}.set_fields`,
    title: 'Set plugin form fields',
    description: `Sets fields of the "${pluginName}" plugin form, as if the user typed the values. Each value is checked against the schema of its field first; when any is invalid, none is set. Nothing is saved: the user reviews and saves the form. ${PATH_FORMAT} Set \`null\` to clear a field that is not required. To add an array item, set the index right past the end.`,
    inputSchema: {
      type: 'object',
      properties: {
        patches: {
          type: 'array',
          minItems: 1,
          items: {
            type: 'object',
            properties: {
              path: { type: 'string', minLength: 1 },
              value: { description: 'The new value of the field, as get_schema describes it.' },
            },
            required: ['path', 'value'],
          },
        },
      },
      required: ['patches'],
    },
    execute: async ({ patches }) => {
      if (!Array.isArray(patches) || !patches.length) {
        return { ok: false, errors: [{ code: 'INVALID_VALUE', message: 'patches must be a non-empty array' }] }
      }

      const errors: ToolError[] = []
      const parsedPatches: Array<{ segments: string[], value: unknown }> = []
      for (const patch of patches) {
        const parsed = parsePath(patch?.path)
        if ('error' in parsed) {
          errors.push(parsed.error)
          continue
        }
        const found = parsed.segments.length ? findFieldAtPath(schema, parsed.segments) : undefined
        if (!found) {
          errors.push({ code: 'INVALID_PATH', message: `no field at "${patch.path}"`, path: patch.path })
          continue
        }
        const result = compileField(found).schema.safeParse(patch.value)
        if (!result.success) {
          for (const issue of result.error.issues) {
            errors.push({
              code: 'INVALID_VALUE',
              message: issue.message,
              path: formatDataPath([...parsed.segments, ...issue.path.map(String)]),
            })
          }
          continue
        }
        parsedPatches.push({ segments: parsed.segments, value: patch.value })
      }

      if (errors.length) {
        return { ok: false, errors }
      }

      const next = cloneDeep(options.getValue())
      for (const { segments, value } of parsedPatches) {
        // The value as given, not as parsed: parsing fills in defaults
        const error = setAtPath(next, segments, cloneDeep(value), schema)
        if (error) {
          errors.push(error)
        }
      }
      if (errors.length) {
        return { ok: false, errors }
      }

      options.setValue(next)
      return { ok: true, applied: parsedPatches.map(({ segments }) => formatDataPath(segments)) }
    },
  }

  const reveal: AgentTool<{ path?: string }, ToolResult> = {
    name: `${TOOL_NAMESPACE}.reveal`,
    title: 'Reveal a plugin form field',
    description: `Scrolls the "${pluginName}" plugin form to a field and highlights it, opening the sections it is in, e.g. to show the user what changed. ${PATH_FORMAT}`,
    inputSchema: {
      type: 'object',
      properties: { path: { type: 'string', minLength: 1 } },
      required: ['path'],
    },
    annotations: { readOnly: true },
    execute: async ({ path }) => {
      const parsed = parsePath(path)
      if ('error' in parsed) {
        return { ok: false, errors: [parsed.error] }
      }
      return { ok: true, revealed: !!(await options.reveal(path!)) }
    },
  }

  const tools: AgentTool[] = [getSchema, getValue, setFields, reveal]

  const { validate } = options
  if (validate) {
    tools.push({
      name: `${TOOL_NAMESPACE}.validate`,
      title: 'Validate plugin form',
      description: `Validates the current values of the "${pluginName}" plugin form with the server, the way saving it would, without saving. Checks set_fields can't make, e.g. rules across fields, run here.`,
      inputSchema: { type: 'object', properties: {} },
      annotations: { readOnly: true },
      execute: async () => ({ ok: true, ...(await validate()) }),
    } satisfies AgentTool<Record<string, never>, ToolResult>)
  }

  return tools
}
