import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { h, ref } from 'vue'
import type { Ref, VNodeChild } from 'vue'
import { isEqual } from 'lodash-es'
import { renderComponent } from '@test-utils/browser'
import Form from '../Form.vue'
import MapField from './MapField.vue'
import StringArrayField from './StringArrayField.vue'
import type { FormSchema, UnionFieldSchema } from '../../form-schema'
import type { FormConfig } from '../../types'

const FIELD_NAME = 'kv'

function createMapSchema(options: {
  required?: boolean
  defaultValue?: Record<string, unknown>
  keys?: UnionFieldSchema
  values?: UnionFieldSchema
  appearance?: {
    string?: {
      multiline?: boolean
    }
  }
} = {}): FormSchema {
  return {
    type: 'record',
    fields: [{
      [FIELD_NAME]: {
        type: 'map',
        keys: options.keys ?? { type: 'string' },
        values: options.values ?? { type: 'string' },
        ...(options.required ? { required: true } : {}),
        ...(options.defaultValue !== undefined ? { default: options.defaultValue } : {}),
        ...(options.appearance ? { appearance: options.appearance } : {}),
      },
    }],
  } as FormSchema
}

async function renderMapForm(options: {
  schema?: FormSchema
  data?: Record<string, unknown> | null | Ref<Record<string, unknown>>
  multiline?: boolean
  oneLine?: boolean
  /** The `MapField` default slot, given its `keyId` */
  defaultSlot?: (props: { keyId: string }) => VNodeChild
  /** The `MapField` label slot, given its `label` */
  labelSlot?: (props: { label: string }) => VNodeChild
  config?: FormConfig
}) {
  const useCustomMapField = options.multiline || options.oneLine || options.defaultSlot || options.labelSlot

  const mapFieldProps = {
    name: FIELD_NAME,
    ...(options.oneLine ? { oneLine: true } : {}),
    ...(options.multiline ? { appearance: { string: { multiline: true } } } : {}),
  }

  const mapFieldSlots = {
    ...(options.defaultSlot ? { default: options.defaultSlot } : {}),
    ...(options.labelSlot ? { label: options.labelSlot } : {}),
  }

  const onChange = vi.fn()

  const screen = await renderComponent(Form, {
    props: {
      schema: options.schema ?? createMapSchema(),
      data: options.data,
      config: options.config,
      onChange,
    },
    ...(useCustomMapField
      ? {
        slots: {
          default: () => h(MapField, mapFieldProps, mapFieldSlots),
        },
      }
      : {}),
  })

  return { screen, onChange }
}

type Screen = Awaited<ReturnType<typeof renderMapForm>>['screen']

function getMapRows(screen: Screen) {
  return screen.getByTestId(`ff-map-${FIELD_NAME}`).getByCss(`[data-testid^="ff-map-container-${FIELD_NAME}."]`)
}

function getMapRow(screen: Screen, index: number) {
  return screen.getByTestId(`ff-map-container-${FIELD_NAME}.${index}`)
}

function getKeyInput(screen: Screen, index: number) {
  return screen.getByTestId(`ff-map-key-${FIELD_NAME}.${index}`)
}

function getValueControl(screen: Screen, index: number) {
  return getMapRow(screen, index).getByCss(`[data-testid^="ff-${FIELD_NAME}."]`).first()
}

async function assertLastChange(onChange: ReturnType<typeof vi.fn>, expected: Record<string, unknown>) {
  // Strict, as Chai's deep equal: `{ kv: undefined }` is not `{}`
  await expect.poll(() => onChange.mock.lastCall?.[0]).toStrictEqual(expected)
}

async function assertChangeCalledWith(onChange: ReturnType<typeof vi.fn>, expected: Record<string, unknown>) {
  await expect.poll(() => onChange.mock.calls.some(([value]) => isEqual(value, expected))).toBe(true)
}

describe('MapField', () => {
  describe('Initialization', () => {
    it('should initialize with default value', async () => {
      const { onChange } = await renderMapForm({
        schema: createMapSchema({
          defaultValue: { key1: 'value1' },
        }),
      })

      await expect.poll(() => onChange).toHaveBeenCalledOnce()
      await expect.poll(() => onChange).toHaveBeenCalledWith({ kv: { key1: 'value1' } })
    })

    it('should initialize to null when no default and not required', async () => {
      const { onChange } = await renderMapForm({
        schema: createMapSchema(),
      })

      await expect.poll(() => onChange).toHaveBeenCalledOnce()
      await expect.poll(() => onChange).toHaveBeenCalledWith({ kv: null })
    })

    it('should initialize with initial value from data prop', async () => {
      const initialData = { kv: { foo: 'bar', baz: 'qux' } }

      const { screen, onChange } = await renderMapForm({
        data: initialData,
      })

      await expect.poll(() => onChange).toHaveBeenCalledOnce()
      await expect.poll(() => onChange).toHaveBeenCalledWith(initialData)

      await expect.poll(() => getMapRows(screen).elements()).toHaveLength(2)
      await expect.element(getKeyInput(screen, 0)).toHaveValue('foo')
      await expect.element(getValueControl(screen, 0)).toHaveValue('bar')
      await expect.element(getKeyInput(screen, 1)).toHaveValue('baz')
      await expect.element(getValueControl(screen, 1)).toHaveValue('qux')
    })
  })

  describe('Empty value', () => {
    it('should initialize to {} when required and no default', async () => {
      const { onChange } = await renderMapForm({
        schema: createMapSchema({ required: true }),
      })

      await expect.poll(() => onChange).toHaveBeenCalledOnce()
      await expect.poll(() => onChange).toHaveBeenCalledWith({ kv: {} })
    })

    it('should initialize to null when not required and no default', async () => {
      const { onChange } = await renderMapForm({
        schema: createMapSchema(),
      })

      await expect.poll(() => onChange).toHaveBeenCalledOnce()
      await expect.poll(() => onChange).toHaveBeenCalledWith({ kv: null })
    })
  })

  describe('Active update by user operation', () => {
    it('focuses the first empty key on Add and advances from a value on Enter', async () => {
      const { screen } = await renderMapForm({ data: { kv: { '': 'one' } } })
      await screen.getByTestId('ff-map-add-btn-kv').click()
      await expect.element(getKeyInput(screen, 0)).toHaveFocus()

      await userEvent.type(getValueControl(screen, 0), '{Enter}')
      await expect.element(getKeyInput(screen, 1)).toHaveFocus()
      expect(getMapRows(screen).elements()).toHaveLength(2)

      await userEvent.type(getValueControl(screen, 1), '{Enter}')
      await expect.element(getKeyInput(screen, 2)).toHaveFocus()
    })

    it('commits keys on change and omits blank keys from legacy output', async () => {
      const onLegacyValueChange = vi.fn()
      const screen = await renderComponent(Form, {
        props: { schema: createMapSchema(), config: { updateOnChange: true }, data: { kv: { foo: 'one' } } },
        slots: { default: () => h(MapField, { name: FIELD_NAME, onLegacyValueChange }) },
      })

      await getKeyInput(screen, 0).fill('bar')
      expect(onLegacyValueChange).not.toHaveBeenCalled()
      await getValueControl(screen, 0).click()
      await expect.poll(() => onLegacyValueChange).toHaveBeenCalledWith({ bar: 'one' })

      await getKeyInput(screen, 0).clear()
      await getValueControl(screen, 0).click()
      await expect.poll(() => onLegacyValueChange).toHaveBeenLastCalledWith({})
    })

    it('should add a new entry', async () => {
      const { screen, onChange } = await renderMapForm({
        schema: createMapSchema({ required: true }),
      })

      await screen.getByTestId(`ff-map-add-btn-${FIELD_NAME}`).click()

      await expect.poll(() => getMapRows(screen).elements()).toHaveLength(1)
      await expect.element(getKeyInput(screen, 0)).toHaveValue('')
      await expect.element(getValueControl(screen, 0)).toHaveValue('')
      await assertLastChange(onChange, { kv: { '': null } })
    })

    it('should remove an entry', async () => {
      const { screen, onChange } = await renderMapForm({
        data: { kv: { foo: 'bar' } },
      })

      await screen.getByTestId(`ff-map-remove-btn-${FIELD_NAME}.0`).click()

      await expect.poll(() => getMapRows(screen).elements()).toHaveLength(0)
      await assertLastChange(onChange, { kv: null })
    })

    it('should edit a key', async () => {
      const { screen, onChange } = await renderMapForm({
        data: { kv: { foo: 'bar' } },
      })

      await getKeyInput(screen, 0).fill('newkey')

      await assertLastChange(onChange, { kv: { newkey: 'bar' } })
    })

    it('should edit a value', async () => {
      const { screen, onChange } = await renderMapForm({
        data: { kv: { foo: 'bar' } },
      })

      await getValueControl(screen, 0).fill('newvalue')

      await assertLastChange(onChange, { kv: { foo: 'newvalue' } })
    })
  })

  describe('Enum keys', () => {
    const enumKeys: UnionFieldSchema = { type: 'string', one_of: ['user', 'assistant', 'system'] }

    it('should render a select for the key and emit the selected key', async () => {
      const { screen, onChange } = await renderMapForm({
        schema: createMapSchema({ required: true, keys: enumKeys }),
      })

      await screen.getByTestId(`ff-map-add-btn-${FIELD_NAME}`).click()
      await getKeyInput(screen, 0).click()
      await expect.element(screen.getByTestId(`ff-map-key-${FIELD_NAME}.0-items`)).toBeVisible()
      await screen.getByTestId('select-item-assistant').click()
      await getValueControl(screen, 0).fill('foo')

      await assertLastChange(onChange, { kv: { assistant: 'foo' } })
    })

    it('should show the initial keys as selected', async () => {
      const { screen } = await renderMapForm({
        schema: createMapSchema({ keys: enumKeys }),
        data: { kv: { user: 'a', system: 'b' } },
      })

      await expect.poll(() => getMapRows(screen).elements()).toHaveLength(2)
      await expect.element(getKeyInput(screen, 0)).toHaveValue('user')
      await expect.element(getKeyInput(screen, 1)).toHaveValue('system')
    })

    it('should hide the keys that other entries already use', async () => {
      const { screen } = await renderMapForm({
        schema: createMapSchema({ keys: enumKeys }),
        data: { kv: { user: 'a', system: 'b' } },
      })

      await getKeyInput(screen, 0).click()
      const items = screen.getByTestId(`ff-map-key-${FIELD_NAME}.0-items`)
      await expect.element(items.getByTestId('select-item-user')).toBeInTheDocument()
      await expect.element(items.getByTestId('select-item-assistant')).toBeInTheDocument()
      await expect.element(items.getByTestId('select-item-system')).not.toBeInTheDocument()

      await items.getByTestId('select-item-assistant').click()
      await getKeyInput(screen, 1).click()
      const otherItems = screen.getByTestId(`ff-map-key-${FIELD_NAME}.1-items`)
      await expect.element(otherItems.getByTestId('select-item-user')).toBeInTheDocument()
      await expect.element(otherItems.getByTestId('select-item-assistant')).not.toBeInTheDocument()
    })

    it('should disable the add button when all keys are used', async () => {
      const { screen } = await renderMapForm({
        schema: createMapSchema({ keys: enumKeys }),
        data: { kv: { user: 'a', system: 'b' } },
      })

      const addButton = screen.getByTestId(`ff-map-add-btn-${FIELD_NAME}`)
      await expect.element(addButton).toBeEnabled()
      await addButton.click()
      await expect.element(addButton).toBeDisabled()

      await screen.getByTestId(`ff-map-remove-btn-${FIELD_NAME}.0`).click()
      await expect.element(addButton).toBeEnabled()
    })

    it('reserves a choice for a blank entry but not for a stored key outside the schema', async () => {
      const { screen } = await renderMapForm({
        schema: createMapSchema({ keys: enumKeys }),
        data: { kv: { user: 'a', assistant: 'b', legacy: 'c' } },
      })

      const addButton = screen.getByTestId(`ff-map-add-btn-${FIELD_NAME}`)
      await expect.element(getKeyInput(screen, 2)).toHaveValue('legacy')
      await expect.element(addButton).toBeEnabled()
      await addButton.click()
      await expect.element(addButton).toBeDisabled()
      await getKeyInput(screen, 3).click()
      const items = screen.getByTestId(`ff-map-key-${FIELD_NAME}.3-items`)
      await expect.element(items.getByTestId('select-item-system')).toBeInTheDocument()
      await expect.element(items.getByTestId('select-item-legacy')).not.toBeInTheDocument()
    })
  })

  describe('Passive update by external data prop change', () => {
    it('should update when data prop changes', async () => {
      const data = ref<{ kv: Record<string, string> }>({ kv: { foo: 'bar' } })
      const newData = { kv: { hello: 'world' } }

      const { screen, onChange } = await renderMapForm({ data })

      await expect.element(getKeyInput(screen, 0)).toHaveValue('foo')
      await expect.element(getValueControl(screen, 0)).toHaveValue('bar')
      await assertChangeCalledWith(onChange, data.value)

      data.value = newData

      await expect.poll(() => getMapRows(screen).elements()).toHaveLength(1)
      await expect.element(getKeyInput(screen, 0)).toHaveValue('hello')
      await expect.element(getValueControl(screen, 0)).toHaveValue('world')
      await assertChangeCalledWith(onChange, newData)
    })
  })

  describe('Complex map', () => {
    it('should render and handle complex map with record values', async () => {
      const { screen, onChange } = await renderMapForm({
        schema: createMapSchema({
          values: {
            type: 'record',
            required: true,
            fields: [
              {
                name: {
                  type: 'string',
                },
              },
            ],
          },
        }),
        data: { kv: { foo: { name: 'Alice' } } },
      })

      await expect.element(getMapRow(screen, 0)).toHaveClass('ff-map-field-item-complex')
      const nameInput = getMapRow(screen, 0).getByCss('input[data-testid^="ff-kv."]')
      await expect.element(nameInput).toHaveValue('Alice')

      await nameInput.fill('Bob')

      await assertLastChange(onChange, { kv: { foo: { name: 'Bob' } } })
    })

    it('should label the record value as "Value"', async () => {
      const { screen } = await renderMapForm({
        schema: createMapSchema({
          values: {
            type: 'record',
            fields: [{ name: { type: 'string' } }],
          },
        }),
        data: { kv: { foo: { name: 'Alice' } } },
      })

      await expect.element(getMapRow(screen, 0).getByCss('[data-testid^="ff-object-header-kv."] .ff-object-field-label'))
        .toHaveTextContent(/^Value$/)
    })
  })

  describe('Empty value on remove all entries', () => {
    it('should emit {} when removing all entries from required map', async () => {
      const { screen, onChange } = await renderMapForm({
        schema: createMapSchema({ required: true }),
        data: { kv: { foo: 'bar' } },
      })

      await screen.getByTestId(`ff-map-remove-btn-${FIELD_NAME}.0`).click()

      await assertLastChange(onChange, { kv: {} })
    })

    it('should emit null when removing all entries from optional map', async () => {
      const { screen, onChange } = await renderMapForm({
        schema: createMapSchema(),
        data: { kv: { foo: 'bar' } },
      })

      await screen.getByTestId(`ff-map-remove-btn-${FIELD_NAME}.0`).click()

      await assertLastChange(onChange, { kv: null })
    })

    it('should emit {} instead of the default when removing all entries from required map with a default', async () => {
      const { screen, onChange } = await renderMapForm({
        schema: createMapSchema({ required: true, defaultValue: { preset: 'value' } }),
        data: { kv: { foo: 'bar' } },
      })

      await screen.getByTestId(`ff-map-remove-btn-${FIELD_NAME}.0`).click()

      await assertLastChange(onChange, { kv: {} })
    })

    it('should emit null instead of the default when removing all entries from optional map with a default', async () => {
      const { screen, onChange } = await renderMapForm({
        schema: createMapSchema({ defaultValue: { preset: 'value' } }),
        data: { kv: { foo: 'bar' } },
      })

      await screen.getByTestId(`ff-map-remove-btn-${FIELD_NAME}.0`).click()

      await assertLastChange(onChange, { kv: null })
    })
  })

  describe('emptyFieldValue config', () => {
    it('should emit undefined when removing all entries from optional map with emptyFieldValue: undefined', async () => {
      const { screen, onChange } = await renderMapForm({
        schema: createMapSchema(),
        data: { kv: { foo: 'bar' } },
        config: { emptyFieldValue: 'undefined' },
      })

      await screen.getByTestId(`ff-map-remove-btn-${FIELD_NAME}.0`).click()

      await assertLastChange(onChange, { kv: undefined })
    })

    it('should still emit {} when removing all entries from required map with emptyFieldValue: undefined', async () => {
      const { screen, onChange } = await renderMapForm({
        schema: createMapSchema({ required: true }),
        data: { kv: { foo: 'bar' } },
        config: { emptyFieldValue: 'undefined' },
      })

      await screen.getByTestId(`ff-map-remove-btn-${FIELD_NAME}.0`).click()

      await assertLastChange(onChange, { kv: {} })
    })
  })

  describe('isSimpleMap rendering logic', () => {
    it('should render simple layout for string value maps', async () => {
      const { screen } = await renderMapForm({
        data: { kv: { foo: 'bar' } },
      })

      await expect.element(getMapRow(screen, 0)).toHaveClass('ff-map-field-item-simple')
    })

    it('should render complex layout for record value maps', async () => {
      const { screen } = await renderMapForm({
        schema: createMapSchema({
          values: {
            type: 'record',
            required: true,
            fields: [
              {
                name: {
                  type: 'string',
                },
              },
            ],
          },
        }),
        data: { kv: { foo: { name: 'bar' } } },
      })

      await expect.element(getMapRow(screen, 0)).toHaveClass('ff-map-field-item-complex')
    })
  })

  describe('Appearance props', () => {
    it('should render multiline textarea when appearance.string.multiline is true', async () => {
      const { screen } = await renderMapForm({
        schema: createMapSchema(),
        data: { kv: { foo: 'line 1' } },
        multiline: true,
      })

      await expect.element(getMapRow(screen, 0)).toHaveClass('ff-map-field-item-complex')
      await expect.element(getMapRow(screen, 0).getByCss('textarea[data-testid^="ff-kv."]')).toHaveValue('line 1')
    })

    it('should not trigger add on Enter in multiline mode', async () => {
      const { screen } = await renderMapForm({
        schema: createMapSchema({ required: true }),
        data: { kv: { foo: 'line 1' } },
        multiline: true,
      })

      await expect.poll(() => getMapRows(screen).elements()).toHaveLength(1)
      await userEvent.type(getMapRow(screen, 0).getByCss('textarea[data-testid^="ff-kv."]'), '{Enter}line 2')
      await expect.poll(() => getMapRows(screen).elements()).toHaveLength(1)
    })
  })

  describe('Edge cases', () => {
    it('should handle duplicate key names (last-write-wins in output)', async () => {
      const { screen, onChange } = await renderMapForm({
        schema: createMapSchema({ required: true }),
      })

      await screen.getByTestId(`ff-map-add-btn-${FIELD_NAME}`).click()
      await getKeyInput(screen, 0).fill('dup')
      await getValueControl(screen, 0).fill('one')

      await screen.getByTestId(`ff-map-add-btn-${FIELD_NAME}`).click()
      await getKeyInput(screen, 1).fill('dup')
      await getValueControl(screen, 1).fill('two')

      await expect.poll(() => getMapRows(screen).elements()).toHaveLength(2)
      await assertLastChange(onChange, { kv: { dup: 'two' } })
    })

    it('should handle empty key names', async () => {
      const { screen, onChange } = await renderMapForm({
        schema: createMapSchema({ required: true }),
      })

      await screen.getByTestId(`ff-map-add-btn-${FIELD_NAME}`).click()
      await getValueControl(screen, 0).fill('value')

      await assertLastChange(onChange, { kv: { '': 'value' } })
    })
  })

  describe('oneLine prop', () => {
    it('should force simple layout even when value schema is non-simple (array)', async () => {
      const { screen } = await renderMapForm({
        schema: createMapSchema({
          values: {
            type: 'array',
            elements: { type: 'string' },
          },
        }),
        data: { kv: { foo: ['a', 'b'] } },
        oneLine: true,
      })

      await expect.element(getMapRow(screen, 0)).toHaveClass('ff-map-field-item-simple')
      await expect.element(getMapRow(screen, 0)).not.toHaveClass('ff-map-field-item-complex')
    })

    it('should render complex layout by default (without oneLine) for non-simple value schema', async () => {
      const { screen } = await renderMapForm({
        schema: createMapSchema({
          values: {
            type: 'array',
            elements: { type: 'string' },
          },
        }),
        data: { kv: { foo: ['a', 'b'] } },
      })

      await expect.element(getMapRow(screen, 0)).toHaveClass('ff-map-field-item-complex')
      await expect.element(getMapRow(screen, 0)).not.toHaveClass('ff-map-field-item-simple')
    })
  })

  describe('Default slot override', () => {
    it('should render consumer-provided default slot instead of built-in controls and wire keyId as the name', async () => {
      const { screen, onChange } = await renderMapForm({
        schema: createMapSchema({
          values: {
            type: 'array',
            elements: { type: 'string' },
          },
        }),
        data: { kv: { foo: ['a', 'b'] } },
        oneLine: true,
        defaultSlot: ({ keyId }) => h(StringArrayField, { name: keyId }),
      })

      // The consumer-provided StringArrayField renders (its wrapper has ff-tag-<path> testid).
      await expect.element(getMapRow(screen, 0).getByCss('[data-testid^="ff-tag-kv.kid:"]')).toBeInTheDocument()

      // The built-in StringField fallback is NOT rendered (no .ff-string-field class inside the row).
      await expect.element(getMapRow(screen, 0).getByCss('.ff-string-field')).not.toBeInTheDocument()

      // The slot input is wired to the correct field (name=keyId): existing data flows in
      // at the kv.<keyId> path, and edits propagate back to the original logical key "foo".
      const slotInput = getMapRow(screen, 0).getByCss('input[data-testid^="ff-kv.kid:"]')
      await expect.element(slotInput).toHaveValue('a, b')
      await slotInput.fill('x, y, z')

      await assertLastChange(onChange, { kv: { foo: ['x', 'y', 'z'] } })
    })

    it('should expose keyId via scoped slot and suppress built-in fallback', async () => {
      const { screen } = await renderMapForm({
        data: { kv: { foo: 'bar' } },
        defaultSlot: ({ keyId }) => h('div', { 'data-testid': 'custom-slot', 'data-key-id': keyId }, keyId),
      })

      // Custom slot is rendered.
      const customSlot = getMapRow(screen, 0).getByCss('[data-testid="custom-slot"]')
      await expect.element(customSlot).toBeInTheDocument()

      // Slot prop keyId matches the kid:<n> format used elsewhere. The remove
      // button testid is indexed by field path and row index, e.g. `ff-map-remove-btn-kv.0`.
      await expect.poll(() => customSlot.element().getAttribute('data-key-id')).toMatch(/^kid:\d+$/)

      // Built-in StringField/Field fallbacks are NOT rendered.
      await expect.element(getMapRow(screen, 0).getByCss('.ff-string-field')).not.toBeInTheDocument()
      await expect.element(getMapRow(screen, 0).getByCss('input[data-testid^="ff-kv."]')).not.toBeInTheDocument()
    })
  })

  describe('label slot', () => {
    it('should render consumer-provided label slot content with the label scoped prop', async () => {
      const { screen } = await renderMapForm({
        data: { kv: { foo: 'bar' } },
        labelSlot: ({ label }) => h('span', { 'data-testid': 'custom-label' }, `Custom: ${label}`),
      })

      await expect.element(screen.getByTestId(`ff-label-${FIELD_NAME}`).getByTestId('custom-label'))
        .toHaveTextContent(/^Custom: Kv$/)
    })
  })

  describe('version compatibility', () => {
    async function renderVersionCompatibilityForm(options: { config?: FormConfig } = {}) {
      return renderComponent(Form, {
        props: {
          schema: {
            type: 'record',
            fields: [{
              [FIELD_NAME]: {
                type: 'map',
                description: 'Custom request headers.',
                min_ai_gateway_version: '2.1',
                keys: { type: 'string' },
                values: { type: 'string' },
              },
            }],
          } as FormSchema,
          data: { [FIELD_NAME]: { foo: 'bar' } },
          config: options.config,
        },
      })
    }

    it('disables the key input, value control and add/remove buttons when locked', async () => {
      const screen = await renderVersionCompatibilityForm({ config: { minRuntimeVersion: '2.0' } })

      await expect.element(getKeyInput(screen, 0)).toBeDisabled()
      await expect.element(getValueControl(screen, 0)).toBeDisabled()
      await expect.element(screen.getByTestId(`ff-map-remove-btn-${FIELD_NAME}.0`)).toBeDisabled()
      await expect.element(screen.getByTestId(`ff-map-add-btn-${FIELD_NAME}`)).toBeDisabled()
      await expect.element(screen.getByTestId(`ff-label-${FIELD_NAME}`))
        .toHaveTextContent('The minimum runtime version required to use this feature is 2.1')
    })

    it('leaves everything usable when minRuntimeVersion satisfies the requirement', async () => {
      const screen = await renderVersionCompatibilityForm({ config: { minRuntimeVersion: '2.1' } })

      await expect.element(getKeyInput(screen, 0)).toBeEnabled()
      await expect.element(getValueControl(screen, 0)).toBeEnabled()
      await expect.element(screen.getByTestId(`ff-map-remove-btn-${FIELD_NAME}.0`)).toBeEnabled()
      await expect.element(screen.getByTestId(`ff-map-add-btn-${FIELD_NAME}`)).toBeEnabled()
    })

    it('fails open when minRuntimeVersion is not provided', async () => {
      const screen = await renderVersionCompatibilityForm()

      await expect.element(getKeyInput(screen, 0)).toBeEnabled()
      await expect.element(screen.getByTestId(`ff-map-add-btn-${FIELD_NAME}`)).toBeEnabled()
    })
  })
})
