import { assert, expect } from 'vitest'
import { page } from 'vitest/browser'
import type { Locator } from 'vitest/browser'
import { isTagField, resolve, toArray } from '../utils'
import { buildAncestor, buildSchemaMap, defaultLabelFormatter, EXPRESSIONS_FIELD, generalizePath } from '../composables'

import type {
  BooleanFieldSchema,
  NamedFieldSchema,
  RecordFieldSchema,
  StringFieldSchema,
  NumberLikeFieldSchema,
  UnionFieldSchema,
  MapFieldSchema,
  FormSchema,
  ArrayFieldSchema,
  SetFieldSchema,
  ForeignFieldSchema,
} from '../form-schema'

type AssertFieldOption<T extends UnionFieldSchema = UnionFieldSchema> = {
  fieldSchema: T
  fieldKey: string
  labelOption?: AssertLabelOption
}

type AssertFieldFn<T extends UnionFieldSchema = UnionFieldSchema> = (option: AssertFieldOption<T>) => Promise<void>

type AssertLabelOption = {
  hide?: boolean
  noAsterisk?: boolean
  text?: string
}

const testId = (id: string): Locator => page.getByTestId(id)

/** The ancestors of the `data-testid="id"` element that match `css` */
const parentsOf = (id: string, css: string): Locator => page.getByCss(`${css}:has([data-testid="${id}"])`)

/** Click a visually hidden checkbox only when its state has to change, like `.check({ force: true })` / `.uncheck({ force: true })` */
const setChecked = async (locator: Locator, checked: boolean) => {
  await expect.element(locator).toBeInTheDocument()
  const input = locator.element() as HTMLInputElement
  if (input.checked !== checked) {
    input.click()
  }
}

/**
 * The number of elements `locator` finds once there is at least one, like `.find(css).its('length')`.
 * Waits for it to go past `previousCount` first, so it reads the count after the item just added.
 */
const countAfterAdding = async (locator: Locator, previousCount: number): Promise<number> => {
  await expect.poll(() => locator.elements().length).toBeGreaterThan(previousCount)
  return locator.elements().length
}

export async function assertFormRendering(schema: FormSchema, options?: {
  vaultPickerAvailable?: boolean
}) {
  assert(schema, 'Schema should be defined')
  assert(schema.type === 'record', 'Schema type should be "record"')
  assert(schema.fields && Array.isArray(schema.fields), 'Schema should have a "fields" array')

  const schemaMap = buildSchemaMap(schema)

  async function assertFields(fields: NamedFieldSchema[], prefix?: string) {
    for (const field of fields) {
      const fieldName = Object.keys(field)[0]

      // Mirrors `Form.vue`: the root `expressions` record is a companion to its
      // sibling record rather than a field, and is rendered inline by each
      // expressible field it overrides — never as a record of its own.
      if (!prefix && fieldName === EXPRESSIONS_FIELD) {
        continue
      }

      const fieldKey = prefix ? resolve(prefix, fieldName) : fieldName
      const path = generalizePath(fieldKey, schemaMap)
      const fieldSchema = schemaMap[path]

      assert(fieldSchema, `Field schema for "${fieldKey}" should exist in the schema map`)

      await assertField({ fieldSchema, fieldKey })
    }
  }

  const assertField: AssertFieldFn = async ({
    fieldSchema,
    fieldKey,
    labelOption,
  }) => {
    if (fieldSchema.type === 'string') {
      if (fieldSchema.one_of) {
        await assertEnumField({ fieldKey, fieldSchema, labelOption })
      } else {
        await assertStringField({ fieldKey, fieldSchema, labelOption })
      }
    } else if (fieldSchema.type === 'boolean') {
      await assertBooleanField({ fieldKey, fieldSchema, labelOption })
    } else if (fieldSchema.type === 'record') {
      await assertRecordField({ fieldKey, fieldSchema, labelOption })
    } else if (fieldSchema.type === 'integer' || fieldSchema.type === 'number') {
      if (fieldSchema.one_of) {
        await assertEnumField({ fieldKey, fieldSchema, labelOption })
      } else {
        await assertNumberLikeField({ fieldKey, fieldSchema, labelOption })
      }
    } else if (fieldSchema.type === 'map') {
      await assertMapField({ fieldKey, fieldSchema, labelOption })
    } else if (fieldSchema.type === 'array') {
      await assertArrayField({ fieldKey, fieldSchema, labelOption })
    } else if (fieldSchema.type === 'set') {
      if (isTagField(fieldSchema)) {
        await assertTagField({ fieldKey, fieldSchema, labelOption })
      } else {
        await assertEnumField({ fieldKey, fieldSchema, labelOption })
      }
    } else if (fieldSchema.type === 'foreign') {
      await assertForeignField({ fieldKey, fieldSchema, labelOption })
    } else {
      throw new Error(`Unsupported field type "${fieldSchema.type}" for field "${fieldKey}"`)
    }
  }


  const assertStringField: AssertFieldFn<StringFieldSchema> = async ({
    fieldKey,
    fieldSchema,
    labelOption,
  }) => {
    // Check input element
    await expect.element(testId(`ff-${fieldKey}`)).toBeInTheDocument()

    if (fieldSchema.encrypted) {
      await expect.element(testId(`ff-${fieldKey}`)).toHaveAttribute('type', 'password')
    } else {
      await expect.element(testId(`ff-${fieldKey}`)).toHaveAttribute('type', 'text')
    }

    // Check label
    await assertLabel({ fieldKey, fieldSchema, labelOption })

    // Check referenceable
    if (fieldSchema.referenceable) {
      if (options?.vaultPickerAvailable) {
        // todo
      } else {
        await expect.element(testId(`ff-vault-secret-picker-warning-${fieldKey}`)).toBeInTheDocument()
      }
    }

    // Check default value
    if (fieldSchema.default) {
      await expect.element(testId(`ff-${fieldKey}`)).toHaveValue(fieldSchema.default)
      // the placeholder should be `Default: ${fieldSchema.default}
      await expect.element(testId(`ff-${fieldKey}`)).toHaveAttribute('placeholder', `Default: ${fieldSchema.default}`)
    }
  }

  const assertEnumField: AssertFieldFn<StringFieldSchema | NumberLikeFieldSchema | BooleanFieldSchema | SetFieldSchema> = async ({
    fieldKey,
    fieldSchema,
    labelOption,
  }) => {
    // Check input element
    await expect.element(testId(`ff-${fieldKey}`)).toBeInTheDocument()

    const enumField = parentsOf(`ff-${fieldKey}`, '.ff-enum-field')
    const selectInput = parentsOf(`ff-${fieldKey}`, '.select-input')

    // Check label
    await assertLabelBySelector({
      selector: () => enumField.getByCss(':scope > label'),
      labelText: convertFieldPathToLabel(fieldKey),
      fieldSchema,
      labelOption,
    })

    // Click select input
    await expect.element(selectInput).toBeInTheDocument()
    await selectInput.click()

    // Check options
    if (fieldSchema.one_of && fieldSchema.one_of.length > 0) {
      // `.find('.k-popover')` also finds the label's tooltip popover, so check across all of them
      await expect.element(enumField.getByCss('.k-popover').first()).toBeInTheDocument()
      await expect.poll(() => enumField.getByCss('.k-popover .select-item').elements()).toHaveLength(fieldSchema.one_of.length)

      await selectInput.click() // to close the dropdown
    }
  }

  const assertNumberLikeField: AssertFieldFn<NumberLikeFieldSchema> = async ({
    fieldKey,
    fieldSchema,
    labelOption,
  }) => {
    // Check input element
    await expect.element(testId(`ff-${fieldKey}`)).toBeInTheDocument()

    // Check referenceable
    if (fieldSchema.referenceable) {
      await expect.element(testId(`ff-${fieldKey}`)).toHaveAttribute('type', 'text')
      if (options?.vaultPickerAvailable) {
        // todo
      } else {
        await expect.element(testId(`ff-vault-secret-picker-warning-${fieldKey}`)).toBeInTheDocument()
      }
    } else {
      await expect.element(testId(`ff-${fieldKey}`)).toHaveAttribute('type', 'number')
    }

    // Check max and min attributes
    if (fieldSchema.gt) {
      await expect.element(testId(`ff-${fieldKey}`)).toHaveAttribute('min', String(fieldSchema.gt))
      await expect.element(testId(`ff-${fieldKey}`)).not.toHaveAttribute('max')
    } else if (fieldSchema.between) {
      const [min, max] = fieldSchema.between
      await expect.element(testId(`ff-${fieldKey}`)).toHaveAttribute('min', String(min))
      await expect.element(testId(`ff-${fieldKey}`)).toHaveAttribute('max', String(max))
    }

    // Check label
    await assertLabel({ fieldKey, fieldSchema, labelOption })

    // Check default value
    if (fieldSchema.default) {
      // `have.value` compared the DOM value string with the default
      await expect.poll(() => (testId(`ff-${fieldKey}`).element() as HTMLInputElement).value).toBe(String(fieldSchema.default))
      // the placeholder should be `Default: ${schema.default}
      await expect.element(testId(`ff-${fieldKey}`)).toHaveAttribute('placeholder', `Default: ${fieldSchema.default}`)
    }
  }

  const assertBooleanField: AssertFieldFn<BooleanFieldSchema> = async ({
    fieldKey,
    fieldSchema,
    labelOption,
  }) => {
    // Check input element
    await expect.element(testId(`ff-${fieldKey}`)).toBeInTheDocument()
    await expect.element(testId(`ff-${fieldKey}`)).toHaveAttribute('type', 'checkbox')

    // Check label
    await assertLabel({
      fieldKey,
      fieldSchema,
      labelOption: {
        ...labelOption,
        noAsterisk: true, // Boolean fields do not need asterisk
      },
    })
  }

  const getParentSchema = (fieldKey: string) => {
    const { parent } = buildAncestor(fieldKey)
    const parentPath = parent ? parent.path : ''
    return parentPath ? schemaMap[parentPath] : undefined
  }

  const isArrayItem = (fieldKey: string) => {
    const parentSchema = getParentSchema(fieldKey)
    return parentSchema?.type === 'array'
  }

  const assertRecordField = async ({
    fieldKey,
    fieldSchema,
    labelOption,
  }: AssertFieldOption<RecordFieldSchema>) => {
    const asChild = isArrayItem(fieldKey)

    // Wrapper element should exist
    await expect.element(testId(`ff-object-${fieldKey}`)).toBeInTheDocument()

    // Check label
    await assertLabel({
      fieldKey,
      labelText: labelOption?.text ?? (asChild ? '' : convertFieldPathToLabel(fieldKey)),
      fieldSchema,
      labelOption: {
        ...labelOption,
        noAsterisk: true, // Record fields do not need asterisk
      },
    })

    // Check if the content is initially existing
    if (fieldSchema.required || fieldSchema.default) {
      await expect.element(testId(`ff-object-content-${fieldKey}`)).toBeInTheDocument()
    }

    // Enable the object field if not added
    if (!asChild) {
      if (!fieldSchema.default && !fieldSchema.required) {
        await expect.element(testId(`ff-object-switch-${fieldKey}`)).toBeInTheDocument()
        await setChecked(testId(`ff-object-switch-${fieldKey}`), true)
        await expect.element(testId(`ff-object-content-${fieldKey}`)).toBeInTheDocument()

        // If the field is required, the switch button should not exist
        if (fieldSchema.required) {
          await expect.element(testId(`ff-object-switch-${fieldKey}`)).not.toBeInTheDocument()
        } else {
          await expect.element(testId(`ff-object-switch-${fieldKey}`)).toBeInTheDocument()
        }
      }
    }

    // Check entity checks alert
    if (fieldSchema.entity_checks && fieldSchema.entity_checks.length > 0) {
      await expect.element(testId(`ff-object-${fieldKey}`).getByCss('[data-testid="ff-entity-checks-alert"]').first()).toBeInTheDocument()

      await expect.poll(() => testId(`ff-object-${fieldKey}`).getByCss('[data-testid="ff-entity-check-item"]').elements())
        .toHaveLength(fieldSchema.entity_checks.length)
    } else {
      await expect.element(testId(`ff-object-${fieldKey}`).getByCss('[data-testid="ff-entity-checks-alert"]')).not.toBeInTheDocument()
    }

    // Assert child fields
    if (fieldSchema.fields && fieldSchema.fields.length > 0) {
      await assertFields(fieldSchema.fields, fieldKey)
    }

    // Click the 'fold/unfold' button
    if (!asChild) {
      await expect.element(testId(`ff-object-toggle-btn-${fieldKey}`)).toBeInTheDocument()
      await testId(`ff-object-toggle-btn-${fieldKey}`).click()
      await expect.element(testId(`ff-object-content-${fieldKey}`)).not.toBeInTheDocument()
      await testId(`ff-object-toggle-btn-${fieldKey}`).click()
      await expect.element(testId(`ff-object-content-${fieldKey}`)).toBeInTheDocument()

      // Remove the object field if not required
      if (!fieldSchema.required) {
        await setChecked(testId(`ff-object-switch-${fieldKey}`), false)
        await expect.element(testId(`ff-object-content-${fieldKey}`)).not.toBeInTheDocument()
      }
    }
  }

  const assertMapField: AssertFieldFn<MapFieldSchema> = async ({
    fieldKey,
    fieldSchema,
    labelOption,
  }) => {
    // Check wrapper element
    await expect.element(testId(`ff-map-${fieldKey}`)).toBeInTheDocument()

    // Check label
    await assertLabel({ fieldKey, fieldSchema, labelOption })

    // Check if the content is initially existing
    if (fieldSchema.default && Object.keys(fieldSchema.default).length > 0) {
      await expect.element(testId(`ff-map-container-${fieldKey}.0`)).toBeInTheDocument()

      await assertMapValueField({
        fieldKey,
        fieldSchema,
        index: 0,
      })
    }

    const containers = testId(`ff-map-${fieldKey}`).getByCss('[data-testid^="ff-map-container-"]')
    const previousCount = containers.elements().length

    // Check the 'add' button
    await expect.element(testId(`ff-map-add-btn-${fieldKey}`)).toBeInTheDocument()
    await testId(`ff-map-add-btn-${fieldKey}`).click()

    const itemCount = await countAfterAdding(containers, previousCount)
    const latestIndex = itemCount - 1
    await expect.element(testId(`ff-map-container-${fieldKey}.${latestIndex}`)).toBeInTheDocument()

    await expect.element(testId(`ff-map-key-${fieldKey}.${latestIndex}`)).toBeInTheDocument()

    await assertMapValueField({
      fieldKey,
      fieldSchema,
      index: latestIndex,
    })

    // Check the 'delete' button
    await expect.element(testId(`ff-map-remove-btn-${fieldKey}.${latestIndex}`)).toBeInTheDocument()
    await testId(`ff-map-remove-btn-${fieldKey}.${latestIndex}`).click()

    await expect.element(testId(`ff-map-container-${fieldKey}.${latestIndex}`)).not.toBeInTheDocument()
  }

  const assertMapValueField = async ({
    fieldKey,
    fieldSchema,
    index,
  }: {
    fieldKey: string
    fieldSchema: MapFieldSchema
    index: number
  }) => {
    const childTestIdPrefix = getFieldTestIdPrefix(fieldSchema.values)

    const child = testId(`ff-map-container-${fieldKey}.${index}`)
      .getByCss(`[data-testid^="${childTestIdPrefix}${fieldKey}.kid:"]`)
      .first()
    await expect.element(child).toBeInTheDocument()
    const dataTestId = child.element().getAttribute('data-testid')
    assert(dataTestId, `Map child field should exist for "${fieldKey}"`)

    const childFieldKey = dataTestId.slice(childTestIdPrefix.length)
    await assertField({
      fieldSchema: fieldSchema.values,
      fieldKey: childFieldKey,
      // The key input names the entry: only a record value has a generic label
      labelOption: fieldSchema.values.type === 'record' ? { text: 'Value' } : { hide: true },
    })
  }

  const assertStringArrayOfArrayField = async ({
    fieldKey,
    previousCount,
  }: AssertFieldOption<ArrayFieldSchema> & { previousCount: number }) => {
    const itemCount = await countAfterAdding(
      testId(`ff-array-basic-container-${fieldKey}`).getByCss('.ff-array-field-item'),
      previousCount,
    )
    const latestIndex = itemCount - 1
    // ff-tag-array_of_array.0
    await expect.element(testId(`ff-tag-${fieldKey}.${latestIndex}`)).toBeInTheDocument()

    // Check the 'delete' button
    await expect.element(testId(`ff-array-remove-item-btn-${fieldKey}.${latestIndex}`)).toBeInTheDocument()
    await testId(`ff-array-remove-item-btn-${fieldKey}.${latestIndex}`).click()

    await expect.element(testId(`ff-tag-${fieldKey}.${latestIndex}`)).not.toBeInTheDocument()
  }

  const assertArrayField = async ({
    fieldKey,
    fieldSchema,
    labelOption,
  }: AssertFieldOption<ArrayFieldSchema>) => {
    // Check wrapper element
    await expect.element(testId(`ff-array-${fieldKey}`)).toBeInTheDocument()

    // Check label
    await assertLabel({ fieldKey, fieldSchema, labelOption })

    const items = testId(`ff-array-basic-container-${fieldKey}`).getByCss('.ff-array-field-item')
    const previousCount = items.elements().length

    // Check the 'add' button
    await expect.element(testId(`ff-add-item-btn-${fieldKey}`)).toBeInTheDocument()
    await testId(`ff-add-item-btn-${fieldKey}`).click()
    await expect.element(testId(`ff-array-basic-container-${fieldKey}`)).toBeInTheDocument()

    if (isStringArrayOfArray(fieldSchema)) {
      await assertStringArrayOfArrayField({
        fieldKey,
        fieldSchema,
        labelOption,
        previousCount,
      })
    } else {
      const itemCount = await countAfterAdding(items, previousCount)
      const latestIndex = itemCount - 1
      await expect.element(testId(`ff-array-item-${fieldKey}.${latestIndex}`)).toBeInTheDocument()

      // Assert child fields
      await assertField({
        fieldSchema: fieldSchema.elements,
        fieldKey: `${fieldKey}.${latestIndex}`,
        labelOption: { hide: true }, // Child fields of array do not need labels
      })

      // Check the 'delete' button
      await expect.element(testId(`ff-array-remove-item-btn-${fieldKey}.${latestIndex}`)).toBeInTheDocument()
      await testId(`ff-array-remove-item-btn-${fieldKey}.${latestIndex}`).click()

      await expect.element(testId(`ff-array-item-${fieldKey}.${latestIndex}`)).not.toBeInTheDocument()
    }
  }

  const assertTagField: AssertFieldFn<SetFieldSchema> = async ({
    fieldKey,
    fieldSchema,
    labelOption,
  }) => {
    // Check wrapper element
    await expect.element(testId(`ff-tag-${fieldKey}`)).toBeInTheDocument()

    // Check label
    await assertLabel({ fieldKey, fieldSchema, labelOption })

    // Check default value
    if (fieldSchema.default && fieldSchema.default.length > 0) {
      await expect.element(testId(`ff-${fieldKey}`)).toHaveValue(fieldSchema.default.join(', '))
    }
  }

  async function assertLabel({
    fieldKey,
    fieldSchema,
    labelText,
    labelOption = {},
  }: {
    fieldKey: string
    labelText?: string
    fieldSchema: UnionFieldSchema
    labelOption?: AssertLabelOption
  }) {
    await assertLabelBySelector({
      selector: () => testId(`ff-label-${fieldKey}`),
      labelText: labelText || convertFieldPathToLabel(fieldKey),
      fieldSchema,
      labelOption,
    })
  }

  async function assertLabelBySelector({
    selector,
    labelText,
    fieldSchema,
    labelOption = {},
  }: {
    selector: () => Locator
    labelText: string
    fieldSchema: UnionFieldSchema
    labelOption?: AssertLabelOption
  }) {
    if (labelOption.hide) {
      await expect.element(selector()).not.toBeInTheDocument()
      return
    }

    await expect.element(selector()).toBeInTheDocument()
    // `.contains(text)`: the element or a descendant has the text, case-sensitive
    await expect.element(selector()).toHaveTextContent(new RegExp(escapeRegExp(labelText)))

    if (fieldSchema.required && !labelOption.noAsterisk) {
      await expect.element(selector()).toHaveClass('required')
    } else {
      await expect.element(selector()).not.toHaveClass('required')
    }

    if (fieldSchema.description) {
      await expect.element(selector()).toHaveTextContent(fieldSchema.description)
    }
  }

  const assertForeignField: AssertFieldFn<ForeignFieldSchema> = async ({
    fieldKey,
    fieldSchema,
    labelOption,
  }) => {
    // Check input element
    await expect.element(testId(`ff-${fieldKey}`)).toBeInTheDocument()

    await expect.element(testId(`ff-${fieldKey}`)).toHaveAttribute('type', 'text')

    // Check label
    await assertLabel({ fieldKey, fieldSchema, labelOption })

    // Check default value
    if (fieldSchema.default) {
      await expect.element(testId(`ff-${fieldKey}`)).toHaveValue(fieldSchema.default.id)
      // the placeholder should be `Default: ${fieldSchema.default.id}`
      await expect.element(testId(`ff-${fieldKey}`)).toHaveAttribute('placeholder', `Default: ${fieldSchema.default.id}`)
    }
  }

  await assertFields(schema.fields)
}

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function isStringArrayOfArray(fieldSchema: UnionFieldSchema) {
  return fieldSchema.type === 'array'
    && fieldSchema.elements.type === 'array'
    && fieldSchema.elements.elements.type === 'string'
}

function getFieldTestIdPrefix(fieldSchema: UnionFieldSchema) {
  switch (fieldSchema.type) {
    case 'record':
      return 'ff-object-'
    case 'array':
      return 'ff-array-'
    case 'map':
      return 'ff-map-'
    case 'json':
      return 'ff-json-'
    case 'set':
      return isTagField(fieldSchema) ? 'ff-tag-' : 'ff-'
    default:
      return 'ff-'
  }
}

function convertFieldPathToLabel(fieldPath: string) {
  const parts = toArray(fieldPath)
  const last = parts.pop()!
  return defaultLabelFormatter(last)
}
