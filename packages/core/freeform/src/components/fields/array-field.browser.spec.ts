import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { renderComponent } from '@test-utils/browser'
import Form from '../Form.vue'
import ArrayField from './ArrayField.vue'
import type { FormSchema } from '../../form-schema'
import type { FormConfig } from '../../types'

const FIELD_NAME = 'list'

function createArraySchema(options: {
  required?: boolean
  defaultValue?: string[]
} = {}): FormSchema {
  return {
    type: 'record',
    fields: [{
      [FIELD_NAME]: {
        type: 'array',
        elements: { type: 'string' },
        ...(options.required ? { required: true } : {}),
        ...(options.defaultValue !== undefined ? { default: options.defaultValue } : {}),
      },
    }],
  }
}

async function renderArrayForm(options: {
  schema?: FormSchema
  data?: Record<string, unknown>
  requiredOverride?: boolean
  config?: FormConfig
}) {
  const onChange = vi.fn()
  const props = {
    schema: options.schema ?? createArraySchema(),
    data: options.data,
    config: options.config,
    onChange,
  }

  if (options.requiredOverride) {
    const screen = await renderComponent(() => h(Form, props, {
      default: () => h(ArrayField as any, { name: FIELD_NAME, required: true }),
    }))

    return { screen, onChange }
  }

  const screen = await renderComponent(Form, {
    props,
  })
  return { screen, onChange }
}

async function assertLastChange(onChange: ReturnType<typeof vi.fn>, expected: Record<string, unknown>) {
  await expect.poll(() => onChange.mock.lastCall?.[0]).toStrictEqual(expected)
}

describe('ArrayField', () => {
  it('should emit [] when removing last item from required array', async () => {
    const { screen, onChange } = await renderArrayForm({
      schema: createArraySchema({ required: true }),
      data: { [FIELD_NAME]: ['alpha'] },
    })

    await screen.getByTestId(`ff-array-remove-item-btn-${FIELD_NAME}.0`).click()

    await assertLastChange(onChange, { [FIELD_NAME]: [] })
  })

  it('should emit null when removing last item from optional array', async () => {
    const { screen, onChange } = await renderArrayForm({
      data: { [FIELD_NAME]: ['alpha'] },
    })

    await screen.getByTestId(`ff-array-remove-item-btn-${FIELD_NAME}.0`).click()

    await assertLastChange(onChange, { [FIELD_NAME]: null })
  })

  it('should emit null instead of the default when removing last item from optional array with default', async () => {
    const { screen, onChange } = await renderArrayForm({
      schema: createArraySchema({ defaultValue: ['alpha'] }),
    })

    await screen.getByTestId(`ff-array-remove-item-btn-${FIELD_NAME}.0`).click()

    await assertLastChange(onChange, { [FIELD_NAME]: null })
  })

  it('should emit [] instead of the default when removing last item from required array with default', async () => {
    const { screen, onChange } = await renderArrayForm({
      schema: createArraySchema({ required: true, defaultValue: ['alpha'] }),
    })

    await screen.getByTestId(`ff-array-remove-item-btn-${FIELD_NAME}.0`).click()

    await assertLastChange(onChange, { [FIELD_NAME]: [] })
  })

  it('should emit the remaining items when removing one of two entries', async () => {
    const { screen, onChange } = await renderArrayForm({
      data: { [FIELD_NAME]: ['alpha', 'beta'] },
    })

    await screen.getByTestId(`ff-array-remove-item-btn-${FIELD_NAME}.1`).click()

    await assertLastChange(onChange, { [FIELD_NAME]: ['alpha'] })
  })

  it('should emit [] when removing the last item from an array marked required via prop override', async () => {
    const { screen, onChange } = await renderArrayForm({
      data: { [FIELD_NAME]: ['alpha'] },
      requiredOverride: true,
    })

    await screen.getByTestId(`ff-array-remove-item-btn-${FIELD_NAME}.0`).click()

    await assertLastChange(onChange, { [FIELD_NAME]: [] })
  })

  describe('emptyFieldValue config', () => {
    it('should emit undefined when removing last item from optional array with emptyFieldValue: undefined', async () => {
      const { screen, onChange } = await renderArrayForm({
        data: { [FIELD_NAME]: ['alpha'] },
        config: { emptyFieldValue: 'undefined' },
      })

      await screen.getByTestId(`ff-array-remove-item-btn-${FIELD_NAME}.0`).click()

      await assertLastChange(onChange, { [FIELD_NAME]: undefined })
    })

    it('should still emit [] when removing last item from required array with emptyFieldValue: undefined', async () => {
      const { screen, onChange } = await renderArrayForm({
        schema: createArraySchema({ required: true }),
        data: { [FIELD_NAME]: ['alpha'] },
        config: { emptyFieldValue: 'undefined' },
      })

      await screen.getByTestId(`ff-array-remove-item-btn-${FIELD_NAME}.0`).click()

      await assertLastChange(onChange, { [FIELD_NAME]: [] })
    })
  })

  describe('version compatibility', () => {
    function renderVersionCompatibilityForm(options: { config?: FormConfig } = {}) {
      return renderComponent(Form, {
        props: {
          schema: {
            type: 'record',
            fields: [{
              [FIELD_NAME]: {
                type: 'array',
                description: 'Custom upstream hosts.',
                min_ai_gateway_version: '2.1',
                elements: { type: 'string' },
              },
            }],
          } as FormSchema,
          data: { [FIELD_NAME]: ['alpha'] },
          config: options.config,
        },
      })
    }

    it('disables add/remove buttons and cascades disabling down to existing items when locked', async () => {
      const screen = await renderVersionCompatibilityForm({ config: { minRuntimeVersion: '2.0' } })

      await expect.element(screen.getByTestId(`ff-add-item-btn-${FIELD_NAME}`)).toBeDisabled()
      await expect.element(screen.getByTestId(`ff-array-remove-item-btn-${FIELD_NAME}.0`)).toBeDisabled()
      // The item's own field has no `min_ai_gateway_version` of its own — it
      // inherits the lock from its array ancestor.
      await expect.element(screen.getByTestId(`ff-${FIELD_NAME}.0`)).toBeDisabled()
      await expect.element(screen.getByTestId(`ff-label-${FIELD_NAME}`))
        .toHaveTextContent('The minimum runtime version required to use this feature is 2.1')
    })

    it('leaves add/remove buttons and items usable when minRuntimeVersion satisfies the requirement', async () => {
      const screen = await renderVersionCompatibilityForm({ config: { minRuntimeVersion: '2.1' } })

      await expect.element(screen.getByTestId(`ff-add-item-btn-${FIELD_NAME}`)).toBeEnabled()
      await expect.element(screen.getByTestId(`ff-array-remove-item-btn-${FIELD_NAME}.0`)).toBeEnabled()
      await expect.element(screen.getByTestId(`ff-${FIELD_NAME}.0`)).toBeEnabled()
    })

    it('fails open when minRuntimeVersion is not provided', async () => {
      const screen = await renderVersionCompatibilityForm()

      await expect.element(screen.getByTestId(`ff-add-item-btn-${FIELD_NAME}`)).toBeEnabled()
      await expect.element(screen.getByTestId(`ff-${FIELD_NAME}.0`)).toBeEnabled()
    })
  })

  describe('label slot', () => {
    it('should render consumer-provided label slot content with the label scoped prop', async () => {
      const screen = await renderComponent(() => h(Form, {
        schema: createArraySchema(),
        onChange: vi.fn(),
      }, {
        default: () => h(ArrayField as any, { name: FIELD_NAME }, {
          label: (slotProps: { label: string }) => h('span', { 'data-testid': 'custom-label' }, `Custom: ${slotProps.label}`),
        }),
      }))

      await expect.element(screen.getByTestId(`ff-label-${FIELD_NAME}`).getByTestId('custom-label'))
        .toHaveTextContent(/^Custom: List$/)
    })
  })

  describe('tabs appearance without a label', () => {
    function renderTabsForm(options: { data?: Record<string, unknown> } = {}) {
      const onChange = vi.fn()
      return renderComponent(() => h(Form, {
        schema: createArraySchema(),
        data: options.data,
        onChange,
      }, {
        default: () => h(ArrayField as any, { name: FIELD_NAME, appearance: 'tabs', hideLabel: true }),
      })).then(screen => ({ screen, onChange }))
    }

    it('should let the user add the first item when the label is hidden', async () => {
      const { screen, onChange } = await renderTabsForm()

      await screen.getByTestId(`ff-add-item-btn-${FIELD_NAME}`).click()

      await expect.element(screen.getByTestId(`ff-array-tabs-${FIELD_NAME}`)).toBeInTheDocument()
      await expect.poll(() => (onChange.mock.lastCall?.[0] as any)?.[FIELD_NAME]?.length).toBe(1)
    })

    it('should keep the add button next to existing items when the label is hidden', async () => {
      const { screen, onChange } = await renderTabsForm({ data: { [FIELD_NAME]: ['alpha'] } })

      await screen.getByTestId(`ff-add-item-btn-${FIELD_NAME}`).click()

      await expect.poll(() => (onChange.mock.lastCall?.[0] as any)?.[FIELD_NAME]?.length).toBe(2)
    })
  })
})
