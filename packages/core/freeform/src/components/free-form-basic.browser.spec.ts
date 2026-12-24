import { describe, expect, it, vi } from 'vitest'
import { renderComponent } from '@test-utils/browser'
import { assertFormRendering } from './test-utils'
import { buildMockingSchema } from './free-form-mocking'
import Form from './Form.vue'
import type { FormSchema } from '../form-schema'
import StringField from './fields/StringField.vue'
import FieldRenderer from './fields/FieldRenderer.vue'
import { FIELD_RENDERERS } from '../composables'
import { nextTick, ref, h } from 'vue'

describe('Free Form', () => {
  it('Auto render', async () => {
    const schema = buildMockingSchema()

    await renderComponent(() => h('div', { style: 'padding: 20px' }, h(Form, { schema })))

    await assertFormRendering(schema)
  })

  describe('Rendering overrides', () => {
    it('should override a field by named slot', async () => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            custom_field: {
              type: 'string',
            },
          },
        ],
      }

      const screen = await renderComponent(Form, {
        props: {
          schema,
        },
        slots: {
          'custom_field': '<div class="custom-field" data-testid="my-custom-field">Custom Field</div>',
        },
      })

      await expect.element(screen.getByTestId('ff-field-custom_field')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('my-custom-field')).toBeInTheDocument()
    })

    it('should override a field by field name in default slot', async () => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            custom_field: {
              type: 'string',
            },
          },
        ],
      }

      const screen = await renderComponent(Form, {
        props: {
          schema,
        },
        slots: {
          'default': '<StringField name="custom_field" label="My Field" />',
        },
        global: {
          components: {
            StringField,
          },
        },
      })

      await expect.element(screen.getByTestId('ff-label-custom_field')).toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-label-custom_field')).toHaveTextContent('My Field')
    })

    it('should override fields by matching', async () => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            a_by_lua: {
              type: 'string',
            },
          },
          {
            b_by_lua: {
              type: 'string',
            },
          },
          {
            c: {
              type: 'string',
            },
          },
        ],
      }

      const screen = await renderComponent(Form, {
        props: {
          schema,
        },
        slots: {
          [FIELD_RENDERERS]: `
            <FieldRenderer
              v-slot="props"
              :match="({ path }) => path.endsWith('by_lua')"
            >
              <StringField
                v-bind="props"
                autosize
                multiline
              />
            </FieldRenderer>`,
        },
        global: {
          components: {
            StringField,
            FieldRenderer,
          },
        },
      })

      await expect.element(screen.getByCss('textarea[data-testid="ff-a_by_lua"]')).toBeInTheDocument()
      await expect.element(screen.getByCss('textarea[data-testid="ff-b_by_lua"]')).toBeInTheDocument()
      await expect.element(screen.getByCss('input[data-testid="ff-c"]')).toBeInTheDocument()
    })
  })

  describe('Reactivity', () => {
    function getSchema(defaultName?: string) : FormSchema {
      return {
        type: 'record',
        fields: [
          {
            name: {
              type: 'string',
              default: defaultName,
            },
          },
        ],
      }
    }

    it('should call onChange with default value when initialized', async () => {
      const onChangeSpy = vi.fn()

      await renderComponent(Form, {
        props: {
          schema: getSchema('Default Name'),
          onChange: onChangeSpy,
        },
      })
      await expect.poll(() => onChangeSpy).toHaveBeenCalledOnce()
      expect(onChangeSpy).toHaveBeenCalledWith({ name: 'Default Name' })
    })

    it('should call onChange with initial value when initialized', async () => {
      const onChangeSpy = vi.fn()
      const initialData = { name: 'Initial Name' }

      await renderComponent(Form, {
        props: {
          schema: getSchema(),
          onChange: onChangeSpy,
          data: initialData,
        },
      })
      await expect.poll(() => onChangeSpy).toHaveBeenCalledOnce()
      expect(onChangeSpy).toHaveBeenCalledWith(initialData)
    })

    it('should call onChange when data changes', async () => {
      const onChangeSpy = vi.fn()

      const screen = await renderComponent(Form, {
        props: {
          schema: getSchema(),
          onChange: onChangeSpy,
        },
      })

      await expect.poll(() => onChangeSpy).toHaveBeenCalledOnce()
      expect(onChangeSpy).toHaveBeenCalledWith({ name: null })

      await screen.getByTestId('ff-name').fill('n')
      await expect.poll(() => onChangeSpy).toHaveBeenCalledTimes(2)
      expect(onChangeSpy).toHaveBeenCalledWith({ name: 'n' })
    })

    it('should update form when data prop changes', async () => {
      const onChangeSpy = vi.fn()

      const data = ref({ name: 'Initial Name' })
      const newData = { name: 'New Name' }

      const screen = await renderComponent(Form, {
        props: {
          schema: getSchema(),
          data,
          onChange: onChangeSpy,
        },
      })

      await expect.element(screen.getByTestId('ff-name')).toHaveValue('Initial Name')
      await expect.poll(() => onChangeSpy).toHaveBeenCalledOnce()
      expect(onChangeSpy).toHaveBeenCalledWith(data.value)

      await nextTick() // wait for next tick
      data.value = newData
      await expect.element(screen.getByTestId('ff-name')).toHaveValue('New Name')
      await expect.poll(() => onChangeSpy).toHaveBeenCalledTimes(2)
      expect(onChangeSpy).toHaveBeenCalledWith(newData)
    })

    it('should call `prepareFormData` on initial data', async () => {
      const prepareFormData = vi.fn(() => {
        return {
          name: 'New Name from prepareFormData',
        }
      })

      const screen = await renderComponent(Form, {
        props: {
          schema: getSchema(),
          config: { prepareFormData },
        },
      })

      await expect.element(screen.getByTestId('ff-name')).toHaveValue('New Name from prepareFormData')
      await expect.poll(() => prepareFormData).toHaveBeenCalledOnce()
    })

    it('should call `hasValue` on initial changes', async () => {
      const hasValue = vi.fn(() => false)

      await renderComponent(Form, {
        props: {
          schema: getSchema(),
          data: { name: 'Some Name' },
          config: { hasValue },
        },
      })

      await expect.poll(() => hasValue).toHaveBeenCalledOnce()
      expect(hasValue).toHaveBeenCalledWith({ name: 'Some Name' })
    })

    describe('MapField', () => {
      it('should initialize with null value', async () => {
        const onChangeSpy = vi.fn()

        await renderComponent(Form, {
          props: {
            schema: {
              type: 'record',
              fields: [{
                kv: { type: 'map', keys: { type: 'string' }, values: { type: 'string' } },
              }],
            } as FormSchema,
            onChange: onChangeSpy,
          },
        })

        await expect.poll(() => onChangeSpy).toHaveBeenCalledOnce()
        expect(onChangeSpy).toHaveBeenCalledWith({ kv: null })
      })

      it('should initialize with {} when required is true', async () => {
        const onChangeSpy = vi.fn()

        await renderComponent(Form, {
          props: {
            schema: {
              type: 'record',
              fields: [{
                kv: { type: 'map', keys: { type: 'string' }, values: { type: 'string' }, required: true },
              }],
            } as FormSchema,
            onChange: onChangeSpy,
          },
        })

        await expect.poll(() => onChangeSpy).toHaveBeenCalledOnce()
        expect(onChangeSpy).toHaveBeenCalledWith({ kv: {} })
      })

      it('should initialize with default value', async () => {
        const onChangeSpy = vi.fn()

        await renderComponent(Form, {
          props: {
            schema: {
              type: 'record',
              fields: [{
                kv: { type: 'map', keys: { type: 'string' }, values: { type: 'string' }, default: { key1: 'value1' } },
              }],
            } as FormSchema,
            onChange: onChangeSpy,
          },
        })

        await expect.poll(() => onChangeSpy).toHaveBeenCalledOnce()
        expect(onChangeSpy).toHaveBeenCalledWith({ kv: { key1: 'value1' } })
      })

      it('should initialize with {} when default value is {}', async () => {
        const onChangeSpy = vi.fn()

        await renderComponent(Form, {
          props: {
            schema: {
              type: 'record',
              fields: [{
                kv: { type: 'map', keys: { type: 'string' }, values: { type: 'string' }, default: {} },
              }],
            } as FormSchema,
            onChange: onChangeSpy,
          },
        })

        await expect.poll(() => onChangeSpy).toHaveBeenCalledOnce()
        expect(onChangeSpy).toHaveBeenCalledWith({ kv: {} })
      })
    })

    /**
     * todo:
     * for every type of field, test that:
     * - initialize with default value
     * - initialize with initial value
     * - empty value
     * - active update by user operation
     * - passive update by external data prop change
     */
  })

})
