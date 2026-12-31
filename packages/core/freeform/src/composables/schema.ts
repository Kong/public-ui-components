import { computed, toValue } from 'vue'
import { marked } from 'marked'
import * as utils from '../utils'
import { sanitizeLabelInfo, type ResolvedLabelAttributes } from '../label-info'
import useI18n from './useI18n'
import { isVersionSupported } from '../version'

const SHARED_LABEL_ATTRIBUTES = {
  tooltipAttributes: {
    maxWidth: '300px',
    placement: 'top',
  },
} as const

import type {
  ArrayFieldSchema,
  ArrayLikeFieldSchema,
  FormSchema,
  RecordFieldSchema,
  StringFieldSchema,
  UnionFieldSchema,
  MapFieldSchema,
} from '../form-schema'
import type { SelectItem } from '@kong/kongponents'
import type { MaybeRefOrGetter } from 'vue'
import { resolveEmptyFieldValue } from '../types'
import type { EmptyValue, FormConfig } from '../types'

// Construct a map of all fields in a schema, with their full paths as keys
export function buildSchemaMap(schema: UnionFieldSchema, pathPrefix: string = ''): Record<string, UnionFieldSchema> {
  const schemaMap: Record<string, UnionFieldSchema> = {}
  const recordSchema = (schema as RecordFieldSchema)
  if (Array.isArray(recordSchema.fields)) {
    Object.assign(schemaMap, buildRecordSchemaMap(recordSchema, pathPrefix))
  } else if (schema.type === 'array' && schema.elements) {
    Object.assign(schemaMap, buildArraySchemaMap(schema, pathPrefix))
  } else if (schema.type === 'map' && schema.values) {
    Object.assign(schemaMap, buildMapSchemaMap(schema as MapFieldSchema, pathPrefix))
  }

  return schemaMap
}

export function buildRecordSchemaMap(recordSchema: RecordFieldSchema, pathPrefix: string = ''): Record<string, UnionFieldSchema> {
  const schemaMap: Record<string, UnionFieldSchema> = {}
  if (Array.isArray(recordSchema.fields)) {
    for (const fieldDef of recordSchema.fields) {
      const fieldName = Object.keys(fieldDef)[0]
      const fieldProps = fieldDef[fieldName]
      const fieldPath = pathPrefix ? utils.resolve(pathPrefix, fieldName) : fieldName

      schemaMap[fieldPath] = fieldProps

      if (fieldProps.type === 'record' && Array.isArray(fieldProps.fields)) {
        const subMap = buildRecordSchemaMap(fieldProps, fieldPath)
        Object.assign(schemaMap, subMap)
      } else if (fieldProps.type === 'array' && fieldProps.elements) {
        const subMap = buildArraySchemaMap(fieldProps, fieldPath)
        Object.assign(schemaMap, subMap)
      } else if (fieldProps.type === 'map' && (fieldProps as MapFieldSchema).values) {
        const subMap = buildMapSchemaMap(fieldProps as MapFieldSchema, fieldPath)
        Object.assign(schemaMap, subMap)
      }
    }
  }
  return schemaMap
}

export function buildArraySchemaMap(arraySchema: ArrayFieldSchema, pathPrefix: string = ''): Record<string, UnionFieldSchema> {
  const schemaMap: Record<string, UnionFieldSchema> = {}
  if (arraySchema.elements) {
    let elementProps = arraySchema.elements
    const elementPath = utils.resolve(pathPrefix, utils.arraySymbol)

    // In kong-ee, `encrypted` on an array field (e.g. openid-connect's introspection_headers_values)
    // is expected/by-design and means every element must be encrypted, not just the array itself.
    // The schema puts `encrypted` on the array field rather than nested in `elements`, so propagate
    // it down to string elements here.
    if (arraySchema.encrypted && elementProps.type === 'string') {
      elementProps = { ...elementProps, encrypted: true }
    }

    schemaMap[elementPath] = elementProps

    if (elementProps.type === 'record' && Array.isArray(elementProps.fields)) {
      const subMap = buildRecordSchemaMap(elementProps, elementPath)
      Object.assign(schemaMap, subMap)
    } else if (elementProps.type === 'array' && elementProps.elements) {
      const subMap = buildArraySchemaMap(elementProps, elementPath)
      Object.assign(schemaMap, subMap)
    } else if (elementProps.type === 'map' && (elementProps as MapFieldSchema).values) {
      const subMap = buildMapSchemaMap(elementProps as MapFieldSchema, elementPath)
      Object.assign(schemaMap, subMap)
    }
  }
  return schemaMap
}

export function buildMapSchemaMap(mapSchema: MapFieldSchema, pathPrefix: string = ''): Record<string, UnionFieldSchema> {
  const schemaMap: Record<string, UnionFieldSchema> = {}
  const valuePath = utils.resolve(pathPrefix, utils.mapSymbol)
  schemaMap[valuePath] = mapSchema.values

  // Recurse into value schema if it has children
  if (mapSchema.values.type === 'record' && Array.isArray((mapSchema.values as RecordFieldSchema).fields)) {
    const subMap = buildRecordSchemaMap(mapSchema.values as RecordFieldSchema, valuePath)
    Object.assign(schemaMap, subMap)
  } else if ((mapSchema.values.type === 'array' || mapSchema.values.type === 'set') && (mapSchema.values as ArrayFieldSchema).elements) {
    const subMap = buildArraySchemaMap(mapSchema.values as ArrayFieldSchema, valuePath)
    Object.assign(schemaMap, subMap)
  } else if (mapSchema.values.type === 'map' && (mapSchema.values as MapFieldSchema).values) {
    const subMap = buildMapSchemaMap(mapSchema.values as MapFieldSchema, valuePath)
    Object.assign(schemaMap, subMap)
  }

  return schemaMap
}


/**
 * Generalizes a concrete path to a schema-compatible path.
 *
 * - Numeric segments are replaced with `*` (array index placeholder).
 * - Map key segments are replaced with `#` (map key placeholder)
 *   by walking the path and consulting the schema at each level.
 *
 * @example
 * generalizePath('a.0.b.1.c', schemaMap) // => 'a.*.b.*.c'
 * generalizePath('map.foo.field', schemaMap) // => 'map.#.field'
 */
export function generalizePath(p: string, schemaMap: Record<string, UnionFieldSchema>) {
  const parts = utils.toArray(p)
  const result: string[] = []

  for (let i = 0; i < parts.length; i++) {
    const node = parts[i]

    // Check if the parent path points to a map type in the schema
    const parentPath = result.length > 0 ? utils.resolve(...result) : ''
    const parentSchema = parentPath ? schemaMap[parentPath] : undefined

    if (parentSchema?.type === 'map') {
      result.push(utils.mapSymbol)
    } else if (parentSchema?.type === 'array') {
      result.push(utils.arraySymbol)
    } else {
      result.push(node)
    }
  }

  return utils.resolve(...result)
}

export interface VersionInfo {
  tooltip: string
}

export function useSchemaHelpers(
  schema: MaybeRefOrGetter<FormSchema | UnionFieldSchema>,
  config?: MaybeRefOrGetter<FormConfig<any> | undefined>,
) {
  const schemaValue = toValue(schema)
  const { i18n } = useI18n()

  function buildVersionInfo(minVersion: string): VersionInfo {
    return {
      tooltip: i18n.t('version_compatibility.tooltip', { version: minVersion }),
    }
  }

  /**
   * The sentinel written for an "empty" field (a non-required field with no
   * value, or a required-but-not-yet-created scalar). Configurable via
   * `FormConfig.emptyFieldValue`; defaults to `null`, the framework's
   * long-standing behavior. Not used for `schema.auto` fields (see below) or
   * explicit `schema.default` values, which have their own fixed semantics.
   */
  function resolveEmptyValue(): EmptyValue {
    return resolveEmptyFieldValue(toValue(config)?.emptyFieldValue)
  }

  const schemaMap = computed(() => {
    if (!schemaValue) {
      return {}
    }
    return buildSchemaMap(schemaValue)
  })

  /**
   * Retrieves a schema object by path
   * @param path Optional dot-notation path to a specific schema field
   * @returns The schema for the specified path or the root schema if no path provided
   */
  function getSchema(): FormSchema
  function getSchema<T extends UnionFieldSchema = UnionFieldSchema>(path: string): T | undefined
  function getSchema<T extends UnionFieldSchema = UnionFieldSchema>(path?: string): T | FormSchema | undefined {
    if (path) {
      let generalizedPath = generalizePath(path, schemaMap.value || {})
      if (generalizedPath.startsWith(`${utils.rootSymbol}${utils.separator}`)) {
        // `$.config.field` -> `config.field`
        generalizedPath = generalizedPath.slice(2)
      }
      return schemaMap.value?.[generalizedPath] as T | undefined
    }
    return schemaValue as FormSchema
  }

  /**
   * Creates a default value for a field, respecting its schema definition
   * @param path Path to the field in dot notation (e.g., 'foo.bar')
   * @param force When true, forces creation of structure even for optional fields
   * @returns The default value for the field based on its schema
   */
  function createFieldDefault(path: string, force: boolean = false): any {
    const schema = getSchema(path)
    if (!schema) {
      return resolveEmptyValue()
    }

    // Use explicit default if provided. A version-locked field keeps its
    // default too — the field itself is already disabled/read-only, so
    // there's no separate value to hide.
    if (schema.default !== undefined) {
      return schema.default
    }

    // The backend generates a value for this field when it's absent from the
    // request (Kong schema's `auto = true`). Defaulting it to an explicit
    // null here would submit `null` for an untouched field, which fails
    // schema validation ("required field missing") instead of letting the
    // backend auto-generate it - so omit the key entirely until the user
    // actually provides a value.
    if ((schema as StringFieldSchema).auto) {
      return undefined
    }

    // Create structures when forced or for required fields
    if (force || schema.required) {
      if (schema.type === 'record') {
        return createRecordDefault(schema, path)
      } else if (schema.type === 'array') {
        return []
      } else if (schema.type === 'map') {
        return {}
      } else {
        return resolveEmptyValue()
      }
    }

    // Non-required fields default to the configured empty value
    return resolveEmptyValue()
  }

  /**
   * Creates a default object for a record schema
   * @param schema The record schema definition
   * @param path Current field path
   */
  function createRecordDefault(schema: any, path: string): Record<string, any> {
    const result: Record<string, any> = {}

    if (Array.isArray(schema.fields)) {
      for (const field of schema.fields) {
        const key = Object.keys(field)[0]
        const fieldPath = path ? `${path}.${key}` : key

        const value = createFieldDefault(fieldPath, false)
        if (value !== undefined) {
          result[key] = value
        }
      }
    }
    return result
  }

  /**
   * Gets the default value for a field or the entire form
   * @param path Optional path to a field
   * @returns Default value for the field or entire form
   */
  function getDefault(path?: string): any {
    if (path) {
      // For any specific path access, force creation of that field
      return createFieldDefault(path, true)
    } else {
      // For the entire form, respect required flags without forcing
      return createRecordDefault(getSchema(), '')
    }
  }

  function getLabelAttributes(fieldPath: string): ResolvedLabelAttributes {
    const schema = getSchema(fieldPath)
    const info = schema?.description ? sanitizeLabelInfo(marked.parse(schema.description, { async: false })) : undefined

    return {
      ...SHARED_LABEL_ATTRIBUTES,
      'data-testid': `ff-label-${fieldPath}`,
      info,
    }
  }

  /**
   * Version info for a field whose `min_ai_gateway_version` exceeds
   * `FormConfig.minRuntimeVersion` — `undefined` when neither the field nor
   * any of its ancestors declares a version requirement, or every
   * requirement in the chain is met. A field nested inside a version-locked
   * container (array/map/record) inherits the container's lock, since
   * there's no separate way to disable "everything under this container".
   */
  function getFieldVersionInfo(fieldPath: string): VersionInfo | undefined {
    const runtimeVersion = toValue(config)?.minRuntimeVersion

    let currentPath: string | undefined = fieldPath
    while (currentPath) {
      const minVersion = getSchema(currentPath)?.min_ai_gateway_version
      if (minVersion && !isVersionSupported(runtimeVersion, minVersion)) {
        return buildVersionInfo(minVersion)
      }

      const parts = utils.toArray(currentPath)
      parts.pop()
      currentPath = parts.length ? utils.resolve(...parts) : undefined
    }

    return undefined
  }

  function getSelectItems(fieldPath: string): SelectItem[] {
    const schema = getSchema(fieldPath)
    const oneOf = schema?.one_of || (schema as ArrayLikeFieldSchema).elements?.one_of || []
    const enumMinVersions = (schema as StringFieldSchema)?.enum_min_versions
      || ((schema as ArrayLikeFieldSchema).elements as StringFieldSchema)?.enum_min_versions
    const items = utils.toSelectItems(oneOf)

    if (!enumMinVersions?.length) {
      return items
    }

    const runtimeVersion = toValue(config)?.minRuntimeVersion
    const minVersionByValue = new Map(enumMinVersions.map(entry => [entry.value, entry.min_ai_gateway_version]))

    return items.map((item) => {
      const minVersion = minVersionByValue.get(item.value)
      if (!minVersion || isVersionSupported(runtimeVersion, minVersion)) {
        return item
      }
      return {
        ...item,
        disabled: true,
        versionInfo: buildVersionInfo(minVersion),
      }
    })
  }

  function getPlaceholder(fieldPath: string): string | null {
    const schema = getSchema(fieldPath)
    const defaultValue = schema?.default

    let stringified = null

    if (schema?.type === 'foreign' && !!defaultValue?.id) {
      stringified = defaultValue.id
    } else if (defaultValue == null || defaultValue === '') {
      return null
    } else if (Array.isArray(defaultValue)) {
      // Object elements have no readable text form
      if (defaultValue.length === 0 || defaultValue.some((item: unknown) => item != null && typeof item === 'object')) {
        return null
      }
      stringified = defaultValue.join(', ')
    } else if (typeof defaultValue === 'object') {
      return null
    } else {
      stringified = defaultValue.toString()
    }

    return `Default: ${stringified}`
  }

  function getSchemaMap() {
    return schemaMap.value
  }

  /**
   * Get empty value or default based on whether the field is required
   */
  function getEmptyOrDefault<T = unknown>(path?: string): T | EmptyValue {
    const schema = (getSchema as any)(path)
    const isRequired = schema?.required
    return isRequired ? getDefault(path) : resolveEmptyValue()
  }

  return {
    getSchemaMap,
    getSchema,
    getDefault,
    getSelectItems,
    getLabelAttributes,
    getFieldVersionInfo,
    getPlaceholder,
    getEmptyOrDefault,
    /**
     * The configured empty-field sentinel on its own, with no schema/path
     * lookup and no required/default awareness. Use this (not
     * `getEmptyOrDefault`) whenever the user actively clears a field's value
     * — `getEmptyOrDefault` forces required-field structure and defaults
     * back in, which would make it impossible to clear a required field
     * that has an explicit `schema.default`.
     */
    getEmptyValue: resolveEmptyValue,
  }
}
