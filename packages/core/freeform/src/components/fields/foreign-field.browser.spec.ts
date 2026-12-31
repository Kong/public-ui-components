import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { renderComponent } from '@test-utils/browser'
import Form from '../Form.vue'
import ForeignField from './ForeignField.vue'
import type { FormSchema } from '../../form-schema'
import type { FormConfig } from '../../types'

const FIELD_NAME = 'service'

function createForeignSchema(options: {
  required?: boolean
} = {}): FormSchema {
  return {
    type: 'record',
    fields: [{
      [FIELD_NAME]: {
        type: 'foreign',
        reference: 'services',
        ...(options.required ? { required: true } : {}),
      },
    }],
  } as FormSchema
}

async function renderForeignForm(options: {
  schema?: FormSchema
  data?: Record<string, unknown>
  config?: FormConfig
  /** Render the field with a consumer-provided label slot, `<span data-testid="custom-label">Custom: {{ label }}</span>` */
  customLabel?: boolean
}) {
  const onChange = vi.fn()
  const screen = await renderComponent(Form, {
    props: {
      schema: options.schema ?? createForeignSchema(),
      data: options.data,
      config: options.config,
      onChange,
    },
    ...(options.customLabel
      ? {
        slots: {
          default: () => h(ForeignField, { name: FIELD_NAME }, {
            label: ({ label }: { label: string }) => h('span', { 'data-testid': 'custom-label' }, `Custom: ${label}`),
          }),
        },
      }
      : {}),
  })
  return { screen, onChange }
}

async function assertLastChange(onChange: ReturnType<typeof vi.fn>, expected: Record<string, unknown>) {
  await expect.poll(() => onChange.mock.lastCall?.[0]).toStrictEqual(expected)
}

describe('ForeignField', () => {
  it('should emit null when clearing an optional reference (default behavior)', async () => {
    const { screen, onChange } = await renderForeignForm({
      data: { [FIELD_NAME]: { id: 'svc-1' } },
    })

    await screen.getByTestId(`ff-${FIELD_NAME}`).clear()

    await assertLastChange(onChange, { [FIELD_NAME]: null })
  })

  describe('emptyFieldValue config', () => {
    it('should emit null when clearing an optional reference with emptyFieldValue: null', async () => {
      const { screen, onChange } = await renderForeignForm({
        data: { [FIELD_NAME]: { id: 'svc-1' } },
        config: { emptyFieldValue: 'null' },
      })

      await screen.getByTestId(`ff-${FIELD_NAME}`).clear()

      await assertLastChange(onChange, { [FIELD_NAME]: null })
    })

    it('should emit undefined when clearing an optional reference with emptyFieldValue: undefined', async () => {
      const { screen, onChange } = await renderForeignForm({
        data: { [FIELD_NAME]: { id: 'svc-1' } },
        config: { emptyFieldValue: 'undefined' },
      })

      await screen.getByTestId(`ff-${FIELD_NAME}`).clear()

      await assertLastChange(onChange, { [FIELD_NAME]: undefined })
    })
  })

  describe('label slot', () => {
    it('should render consumer-provided label slot content with the label scoped prop', async () => {
      const { screen } = await renderForeignForm({
        data: { [FIELD_NAME]: { id: 'svc-1' } },
        customLabel: true,
      })

      await expect.element(screen.getByTestId(`ff-label-${FIELD_NAME}`).getByTestId('custom-label'))
        .toHaveTextContent(/^Custom: Service$/)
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
                type: 'foreign',
                reference: 'services',
                min_ai_gateway_version: '2.1',
              },
            }],
          } as FormSchema,
          data: { [FIELD_NAME]: { id: 'svc-1' } },
          config: options.config,
        },
      })
    }

    it('disables the field and shows a version tooltip when minRuntimeVersion is below the requirement', async () => {
      const screen = await renderVersionCompatibilityForm({ config: { minRuntimeVersion: '2.0' } })

      await expect.element(screen.getByTestId(`ff-${FIELD_NAME}`)).toBeDisabled()
      await expect.element(screen.getByTestId(`ff-label-${FIELD_NAME}`))
        .toHaveTextContent('The minimum runtime version required to use this feature is 2.1')
    })

    it('does not disable the field when minRuntimeVersion satisfies the requirement', async () => {
      const screen = await renderVersionCompatibilityForm({ config: { minRuntimeVersion: '2.1' } })

      await expect.element(screen.getByTestId(`ff-${FIELD_NAME}`)).toBeEnabled()
    })

    it('fails open (not disabled) when minRuntimeVersion is not provided', async () => {
      const screen = await renderVersionCompatibilityForm()

      await expect.element(screen.getByTestId(`ff-${FIELD_NAME}`)).toBeEnabled()
    })
  })

  it('should disable the input when the disabled prop is set', async () => {
    const screen = await renderComponent(() => h(Form, {
      schema: createForeignSchema(),
      onChange: vi.fn(),
    }, {
      default: () => h(ForeignField as any, { name: FIELD_NAME, disabled: true }),
    }))

    await expect.element(screen.getByTestId(`ff-${FIELD_NAME}`)).toBeDisabled()
  })

  it('should follow the form data when it is replaced with setValue', async () => {
    let form: { setValue: (data: Record<string, unknown>) => void } | undefined
    const screen = await renderComponent(() => h(Form, {
      ref: (instance: unknown) => (form = instance as typeof form),
      schema: createForeignSchema(),
      data: { [FIELD_NAME]: { id: 'svc-1' } },
      onChange: vi.fn(),
    }))

    await expect.element(screen.getByTestId(`ff-${FIELD_NAME}`)).toHaveValue('svc-1')

    form!.setValue({ [FIELD_NAME]: { id: 'svc-2' } })
    await expect.element(screen.getByTestId(`ff-${FIELD_NAME}`)).toHaveValue('svc-2')

    form!.setValue({ [FIELD_NAME]: null })
    await expect.element(screen.getByTestId(`ff-${FIELD_NAME}`)).toHaveValue('')
  })

  it('should render an alert instead of crashing when the schema is missing', async () => {
    const screen = await renderComponent(() => h(Form, {
      schema: createForeignSchema(),
      onChange: vi.fn(),
    }, {
      default: () => h(ForeignField as any, { name: 'not_in_schema' }),
    }))

    await expect.element(screen.getByCss('.k-alert')).toBeInTheDocument()
  })

  it('should emit the empty value when the input is whitespace only', async () => {
    const { screen, onChange } = await renderForeignForm({
      data: { [FIELD_NAME]: { id: 'svc-1' } },
    })

    await screen.getByTestId(`ff-${FIELD_NAME}`).fill('   ')

    await assertLastChange(onChange, { [FIELD_NAME]: null })
  })

  it('should emit the empty value when clearing a field that loaded with an empty id', async () => {
    const { screen, onChange } = await renderForeignForm({
      data: { [FIELD_NAME]: { id: '' } },
    })

    await screen.getByTestId(`ff-${FIELD_NAME}`).fill('abc')
    await screen.getByTestId(`ff-${FIELD_NAME}`).fill('   ')

    await assertLastChange(onChange, { [FIELD_NAME]: null })
  })
})
