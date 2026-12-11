import { z } from 'zod'
import { translateLuaPattern } from './lua-pattern'

import type { LuaField, LuaFormSchema, LuaNamedField } from './types'

/**
 * Compiles a Kong plugin schema (the Admin API's dump of a plugin's Lua schema)
 * into Zod schemas, which validate values and convert to JSON Schema.
 *
 * Compiled: `type`, `required`, `default`, `one_of`/`not_one_of`, `between`,
 * `gt`, `len_min`/`len_max`, `match*`, `starts_with`, `uuid`, `referenceable`.
 *
 * Not compiled, on purpose:
 * - `entity_checks` (mutually_exclusive, conditional, at_least_one_of, ...):
 *   cross-field rules, left to the server.
 * - `custom_entity_check` / `custom_validator` / `shorthand_fields[].func`:
 *   Kong strips Lua functions before it serializes a schema, so the JSON
 *   never holds them.
 * - Unknown types fall back to `z.unknown()`: a new DSL keyword must never
 *   make a form unusable.
 *
 * Checks JSON Schema can't express (byte lengths, Lua patterns, ...) run in
 * `superRefine`, which `z.toJSONSchema` drops, so each one also leaves a hint:
 * a JSON Schema keyword where one fits, or a sentence in the `description`.
 * The server stays the source of truth either way.
 */

/** JSON Schema keywords merged into `z.toJSONSchema`'s output for a schema */
type JsonSchemaHints = Record<string, unknown>

type HintRegistry = ReturnType<typeof z.registry<JsonSchemaHints>>

export interface CompiledLuaSchema<S extends z.ZodTypeAny = z.ZodTypeAny> {
  /** Validates a value */
  schema: S
  /** The JSON Schema of the values `schema` accepts, without the `$schema` key */
  toJSONSchema: () => Record<string, unknown>
}

export interface CompileFieldOptions {
  /**
   * Whether the field is an array element, a map key or a map value: always
   * present and never `null`, so `required` and `default` don't apply
   */
  element?: boolean
}

interface CompileContext {
  hints: HintRegistry
  /** Sentences about checks JSON Schema can't express, for the field being compiled */
  notes: string[]
}

// Kong's `len_min`/`len_max` operate on Lua's `#value`, which is a BYTE
// length, not a JS character count - matters for multi-byte (e.g. CJK) input.
function byteLength(value: string): number {
  return new TextEncoder().encode(value).length
}

const VAULT_REFERENCE_PATTERN = /^\{vault:\/\/[^}]+\}$/

function nonEmptyArray<T>(value: unknown): [T, ...T[]] | undefined {
  return Array.isArray(value) && value.length > 0 ? value as [T, ...T[]] : undefined
}

function addHints(ctx: CompileContext, schema: z.ZodTypeAny, hints: JsonSchemaHints): void {
  ctx.hints.add(schema, { ...ctx.hints.get(schema), ...hints })
}

function withVaultReference(schema: z.ZodTypeAny, ctx: CompileContext): z.ZodTypeAny {
  // `referenceable: true` means the field may also hold a `{vault://...}`
  // reference string instead of a real value of its own type.
  const reference = z.string().regex(VAULT_REFERENCE_PATTERN)
  addHints(ctx, reference, { description: 'A vault reference, e.g. "{vault://env/my-secret}".' })
  return z.union([schema, reference])
}

interface PatternCheck {
  err?: string
  pattern: string
  regex: RegExp | null
}

function collectPatternChecks(field: Record<string, any>): {
  matchAll: PatternCheck[]
  matchNone: PatternCheck[]
  matchAny: { err?: string, patterns: string[], regexes: RegExp[] } | null
} {
  const matchAll: PatternCheck[] = []

  if (typeof field.match === 'string') {
    matchAll.push({ err: field.err, pattern: field.match, regex: translateLuaPattern(field.match) })
  }
  if (Array.isArray(field.match_all)) {
    for (const check of field.match_all) {
      matchAll.push({ err: check.err, pattern: check.pattern, regex: translateLuaPattern(check.pattern) })
    }
  }

  const matchNone: PatternCheck[] = Array.isArray(field.match_none)
    ? field.match_none.map((check: any) => ({ err: check.err, pattern: check.pattern, regex: translateLuaPattern(check.pattern) }))
    : []

  const patterns: string[] = field.match_any?.patterns ?? []
  const translated = patterns.map((pattern) => translateLuaPattern(pattern))
  const matchAny = field.match_any
    ? {
      err: field.match_any.err as string | undefined,
      patterns,
      // Alternatives: one pattern that can't be translated skips the whole check,
      // since the others would reject a value only that one allows. The server
      // remains the source of truth for it
      regexes: translated.every((regex): regex is RegExp => regex !== null) ? translated : [],
    }
    : null

  return { matchAll, matchNone, matchAny }
}

function compileStringField(field: Record<string, any>, ctx: CompileContext): z.ZodTypeAny {
  const values = nonEmptyArray<string>(field.one_of)
  // `z.guid()`, not `z.uuid()`: Kong's `uuid` accepts any 8-4-4-4-12 hex string,
  // not only RFC 9562 versions and variants
  const base: z.ZodTypeAny = values ? z.enum(values) : field.uuid ? z.guid() : z.string()

  const { matchAll, matchNone, matchAny } = collectPatternChecks(field)
  // Kong implicitly requires `len_min = 1` (a non-empty string) unless the
  // schema explicitly sets `len_min` (commonly to 0 to allow empty strings).
  const minLen = typeof field.len_min === 'number' ? field.len_min : 1
  const maxLen = typeof field.len_max === 'number' ? field.len_max : undefined
  const notOneOf = nonEmptyArray<string>(field.not_one_of)

  const schema = base.superRefine((value, refineCtx) => {
    if (typeof value !== 'string') return

    const len = byteLength(value)
    if (len < minLen) {
      refineCtx.addIssue({ code: 'custom', message: `length (in bytes) must be at least ${minLen}` })
    }
    if (maxLen !== undefined && len > maxLen) {
      refineCtx.addIssue({ code: 'custom', message: `length (in bytes) must be at most ${maxLen}` })
    }

    if (typeof field.starts_with === 'string' && !value.startsWith(field.starts_with)) {
      refineCtx.addIssue({ code: 'custom', message: `must start with "${field.starts_with}"` })
    }

    if (notOneOf?.includes(value)) {
      refineCtx.addIssue({ code: 'custom', message: 'this value is not allowed' })
    }

    for (const check of matchAll) {
      if (check.regex && !check.regex.test(value)) {
        refineCtx.addIssue({ code: 'custom', message: check.err ?? 'does not match the required pattern' })
      }
    }
    for (const check of matchNone) {
      if (check.regex?.test(value)) {
        refineCtx.addIssue({ code: 'custom', message: check.err ?? 'matches a forbidden pattern' })
      }
    }
    if (matchAny && matchAny.regexes.length > 0 && !matchAny.regexes.some((regex) => regex.test(value))) {
      refineCtx.addIssue({ code: 'custom', message: matchAny.err ?? 'does not match any of the allowed patterns' })
    }
  })

  // JSON Schema counts characters, Kong counts bytes: the same within ASCII
  const hints: JsonSchemaHints = {}
  // An enum lists every value it takes already
  if (minLen > 0 && !values) hints.minLength = minLen
  if (maxLen !== undefined) hints.maxLength = maxLen
  if (notOneOf) hints.not = { enum: notOneOf }
  // One translatable pattern fits JSON Schema's single `pattern`; anything
  // else is described in words, with the original Lua pattern
  if (matchAll.length === 1 && matchAll[0].regex && !matchNone.length && !matchAny) {
    hints.pattern = matchAll[0].regex.source
  } else {
    for (const check of matchAll) {
      ctx.notes.push(`Must match the Lua pattern \`${check.pattern}\`.`)
    }
  }
  for (const check of matchNone) {
    ctx.notes.push(`Must not match the Lua pattern \`${check.pattern}\`.`)
  }
  if (matchAny) {
    ctx.notes.push(`Must match one of the Lua patterns ${matchAny.patterns.map(pattern => `\`${pattern}\``).join(', ')}.`)
  }
  if (typeof field.starts_with === 'string') {
    ctx.notes.push(`Must start with "${field.starts_with}".`)
  }
  addHints(ctx, schema, hints)

  return schema
}

function compileNumberField(field: Record<string, any>, ctx: CompileContext): z.ZodTypeAny {
  const values = nonEmptyArray<number>(field.one_of)
  if (values) {
    return z.literal(values)
  }

  let schema = field.type === 'integer' ? z.int() : z.number()
  if (Array.isArray(field.between)) {
    const [min, max] = field.between
    schema = schema.gte(min).lte(max)
  }
  if (typeof field.gt === 'number') {
    schema = schema.gt(field.gt)
  }

  const notOneOf = nonEmptyArray<number>(field.not_one_of)
  if (!notOneOf) {
    return schema
  }

  const refined = schema.refine((value) => !notOneOf.includes(value), 'this value is not allowed')
  addHints(ctx, refined, { not: { enum: notOneOf } })
  return refined
}

function compileBooleanField(field: Record<string, any>): z.ZodTypeAny {
  const values = nonEmptyArray<boolean>(field.one_of)
  return values ? z.literal(values) : z.boolean()
}

function compileArrayField(field: Record<string, any>, label: string, ctx: CompileContext): z.ZodTypeAny {
  const element = field.elements
    ? compileFieldWith(field.elements, `${label} item`, ctx.hints, { element: true })
    : z.unknown()
  let schema = z.array(element)
  if (typeof field.len_min === 'number') schema = schema.min(field.len_min)
  if (typeof field.len_max === 'number') schema = schema.max(field.len_max)
  if (field.type === 'set') {
    // Kong drops the duplicates of a set, so they are not an error
    addHints(ctx, schema, { uniqueItems: true })
  }
  return schema
}

function compileMapField(field: Record<string, any>, label: string, ctx: CompileContext): z.ZodTypeAny {
  const keySchema = (field.keys
    ? compileFieldWith(field.keys, `${label} key`, ctx.hints, { element: true })
    : z.string()) as z.ZodString
  const valueSchema = field.values
    ? compileFieldWith(field.values, `${label} value`, ctx.hints, { element: true })
    : z.unknown()
  const schema = z.record(keySchema, valueSchema)

  if (typeof field.len_min !== 'number' && typeof field.len_max !== 'number') {
    return schema
  }

  const refined = schema.superRefine((value, refineCtx) => {
    const count = Object.keys(value as object).length
    if (typeof field.len_min === 'number' && count < field.len_min) {
      refineCtx.addIssue({ code: 'custom', message: `must have at least ${field.len_min} entries` })
    }
    if (typeof field.len_max === 'number' && count > field.len_max) {
      refineCtx.addIssue({ code: 'custom', message: `must have at most ${field.len_max} entries` })
    }
  })
  addHints(ctx, refined, {
    ...(typeof field.len_min === 'number' ? { minProperties: field.len_min } : {}),
    ...(typeof field.len_max === 'number' ? { maxProperties: field.len_max } : {}),
  })
  return refined
}

// A foreign field's real "does this entity exist" check requires a DB
// lookup - out of scope client-side. All we can validate is that the value
// is shaped like a primary key reference.
function compileForeignField(): z.ZodTypeAny {
  return z.union([z.string(), z.object({ id: z.string() }).passthrough()])
}

function buildObjectSchema(fields: LuaNamedField[], hints: HintRegistry): z.ZodObject<any> {
  const shape: Record<string, z.ZodTypeAny> = {}
  for (const namedField of fields) {
    const [name, definition] = Object.entries(namedField)[0]
    if (definition) {
      shape[name] = compileFieldWith(definition, name, hints)
    }
  }
  // Not `.strict()`: shorthand fields, subschema-only fields, and anything
  // else this compiler doesn't model yet should not make parsing fail.
  return z.object(shape)
}

function compileFieldWith(field: LuaField, label: string, hints: HintRegistry, options: CompileFieldOptions = {}): z.ZodTypeAny {
  // The notes of this field only, not of the fields it contains
  const ctx: CompileContext = { hints, notes: [] }
  let schema: z.ZodTypeAny

  switch (field.type) {
    case 'string':
      schema = compileStringField(field, ctx)
      break
    case 'number':
    case 'integer':
      schema = compileNumberField(field, ctx)
      break
    case 'boolean':
      schema = compileBooleanField(field)
      break
    case 'array':
    case 'set':
      schema = compileArrayField(field, label, ctx)
      break
    case 'map':
      schema = compileMapField(field, label, ctx)
      break
    case 'record':
      schema = buildObjectSchema(field.fields ?? [], hints)
      break
    case 'foreign':
      schema = compileForeignField()
      break
    case 'function':
      // Holds Lua source as a string in JSON form; the source isn't validated
      schema = z.string()
      break
    default:
      // `json`, and any type this compiler doesn't know
      schema = z.unknown()
  }

  if (field.referenceable) {
    schema = withVaultReference(schema, ctx)
  }

  if (!options.element) {
    // An `auto` field is filled in by Kong when it's missing
    const isRequired = field.required === true && field.auto !== true
    // Kong represents "not set" as an explicit `null` in stored/returned config
    // about as often as by omitting the key entirely, so every non-required
    // field accepts both.
    if (!isRequired) {
      schema = schema.nullable()
    }
    if (field.default !== undefined) {
      schema = schema.default(field.default)
    } else if (!isRequired) {
      schema = schema.optional()
    }
  }

  const description = [field.description, ...ctx.notes].filter(Boolean).join(' ')
  if (description) {
    addHints(ctx, schema, { description })
  }

  return schema
}

function toCompiled<S extends z.ZodTypeAny>(schema: S, hints: HintRegistry): CompiledLuaSchema<S> {
  return {
    schema,
    toJSONSchema: () => {
      // `io: 'input'`: a field with a default may be left out of the input
      const jsonSchema = z.toJSONSchema(schema, {
        metadata: hints,
        io: 'input',
        unrepresentable: 'any',
      }) as Record<string, unknown>
      delete jsonSchema.$schema
      return jsonSchema
    },
  }
}

/**
 * Compiles a full plugin schema (the Admin API's root schema shape) into a Zod
 * object schema.
 */
export function compileLuaSchema(schema: LuaFormSchema): CompiledLuaSchema<z.ZodObject<any>> {
  const hints: HintRegistry = z.registry<JsonSchemaHints>()
  return toCompiled(buildObjectSchema(schema.fields, hints), hints)
}

/**
 * Compiles one field of a plugin schema.
 *
 * @param label The field's name, for messages
 */
export function compileLuaField(field: LuaField, label: string, options?: CompileFieldOptions): CompiledLuaSchema {
  const hints: HintRegistry = z.registry<JsonSchemaHints>()
  return toCompiled(compileFieldWith(field, label, hints, options), hints)
}
