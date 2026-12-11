import type { LuaField, LuaFormSchema, LuaNamedField } from '../../../utils/lua-schema-to-zod'

export interface FieldAtPath {
  field: LuaField
  /** The field's name, or its parent's for an element: for messages */
  label: string
  /** An array element, a map value: always present, so `required` doesn't apply */
  element: boolean
}

function findNamedField(fields: LuaNamedField[] | undefined, name: string): LuaField | undefined {
  for (const namedField of fields ?? []) {
    if (Object.prototype.hasOwnProperty.call(namedField, name)) {
      return namedField[name]
    }
  }
  return undefined
}

const INDEX_PATTERN = /^(0|[1-9]\d*)$/

/**
 * The schema field at a data path, e.g. `['config', 'limits', '0']` is the
 * element field of `config.limits`.
 *
 * @returns `undefined` when no field is at the path, e.g. an unknown name or a
 * non-numeric array index
 */
export function findFieldAtPath(schema: LuaFormSchema, segments: readonly string[]): FieldAtPath | undefined {
  let found: FieldAtPath | undefined
  let fields: LuaNamedField[] | undefined = schema.fields

  for (const segment of segments) {
    const parent = found?.field
    if (!parent) {
      // The root record
      const field = findNamedField(fields, segment)
      if (!field) return undefined
      found = { field, label: segment, element: false }
    } else if (parent.type === 'record') {
      const field = findNamedField(parent.fields, segment)
      if (!field) return undefined
      found = { field, label: segment, element: false }
    } else if (parent.type === 'array' || parent.type === 'set') {
      if (!INDEX_PATTERN.test(segment) || !parent.elements) return undefined
      found = { field: parent.elements, label: found!.label, element: true }
    } else if (parent.type === 'map') {
      if (!parent.values) return undefined
      found = { field: parent.values, label: found!.label, element: true }
    } else {
      // A scalar, or a type without a known structure (e.g. `json`)
      return undefined
    }
    fields = undefined
  }

  return found
}

const NOT_EXPANDED = 'Not expanded here: call get_schema with the path of this field to read its fields.'

/**
 * A copy of the field whose records below `depth` levels have no fields, so a
 * large schema can be read a part at a time.
 */
export function limitFieldDepth(field: LuaField, depth: number): LuaField {
  switch (field.type) {
    case 'record': {
      if (depth <= 0) {
        return {
          ...field,
          fields: [],
          description: [field.description, NOT_EXPANDED].filter(Boolean).join(' '),
        }
      }
      return { ...field, fields: limitFieldsDepth(field.fields ?? [], depth - 1) }
    }
    case 'array':
    case 'set':
      return field.elements ? { ...field, elements: limitFieldDepth(field.elements, depth) } : field
    case 'map':
      return field.values ? { ...field, values: limitFieldDepth(field.values, depth) } : field
    default:
      return field
  }
}

export function limitFieldsDepth(fields: LuaNamedField[], depth: number): LuaNamedField[] {
  return fields.map((namedField) => {
    const [name, field] = Object.entries(namedField)[0]
    return field ? { [name]: limitFieldDepth(field, depth) } : namedField
  })
}
