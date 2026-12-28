import { describe, expect, it, vi } from 'vitest'
import { h, ref } from 'vue'
import { renderComponent } from '@test-utils/browser'
import Form from '../Form.vue'
import StringArrayField from './StringArrayField.vue'
import type { FormSchema } from '../../form-schema'
import type { FormConfig } from '../../types'

const FIELD_NAME = 'tags'

function createTagSchema(): FormSchema {
  return {
    type: 'record',
    fields: [{
      [FIELD_NAME]: {
        type: 'set',
        elements: { type: 'string' },
        len_min: 1,
      },
    }],
  } as FormSchema
}

async function renderTagForm(options: {
  data?: Record<string, unknown>
  config?: FormConfig
  /** Render the field with a consumer-provided label slot, `<span data-testid="custom-label">Custom: {{ label }}</span>` */
  customLabel?: boolean
}) {
  const onChange = vi.fn()
  const screen = await renderComponent(Form, {
    props: {
      schema: createTagSchema(),
      data: options.data,
      config: options.config,
      onChange,
    },
    ...(options.customLabel
      ? {
        slots: {
          default: () => h(StringArrayField, { name: FIELD_NAME }, {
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

describe('StringArrayField', () => {
  it('should emit null when clearing a tag field constrained to a minimum length (default behavior)', async () => {
    const { screen, onChange } = await renderTagForm({
      data: { [FIELD_NAME]: ['a', 'b'] },
    })

    await screen.getByTestId(`ff-${FIELD_NAME}`).clear()

    await assertLastChange(onChange, { [FIELD_NAME]: null })
  })

  describe('emptyFieldValue config', () => {
    it('should emit undefined when clearing a tag field constrained to a minimum length with emptyFieldValue: undefined', async () => {
      const { screen, onChange } = await renderTagForm({
        data: { [FIELD_NAME]: ['a', 'b'] },
        config: { emptyFieldValue: 'undefined' },
      })

      await screen.getByTestId(`ff-${FIELD_NAME}`).clear()

      await assertLastChange(onChange, { [FIELD_NAME]: undefined })
    })
  })

  it('sanitizes updated label info and removes the previous description', async () => {
    const info = ref('<strong>Original</strong>')
    const screen = await renderComponent(() => h(Form, {
      schema: createTagSchema(),
    }, {
      default: () => h(StringArrayField, {
        name: FIELD_NAME,
        labelAttributes: { info: info.value },
      }),
    }))

    const description = screen.getByCss('.ff-label-tooltip-info')
    await expect.element(description).toHaveTextContent('Original')

    info.value = '<code onclick="">Updated</code>'
    await expect.element(description.getByCss('code')).toHaveTextContent('Updated')
    await expect.element(description.getByCss('code')).not.toHaveAttribute('onclick')
    await expect.element(description).not.toHaveTextContent('Original')
  })

  describe('label slot', () => {
    it('should render consumer-provided label slot content with the label scoped prop', async () => {
      const { screen } = await renderTagForm({
        data: { [FIELD_NAME]: ['a', 'b'] },
        customLabel: true,
      })

      await expect.element(screen.getByTestId(`ff-label-${FIELD_NAME}`).getByTestId('custom-label'))
        .toHaveTextContent(/^Custom: Tags$/)
    })
  })

  describe('fallthrough attrs', () => {
    it('should keep the error state in sync with the attrs', async () => {
      const error = ref(false)

      const screen = await renderComponent(Form, {
        props: { schema: createTagSchema() },
        slots: {
          default: () => h(StringArrayField, { name: FIELD_NAME, error: error.value, errorMessage: 'Invalid tags' }),
        },
      })

      await expect.element(screen.getByText('Invalid tags')).not.toBeInTheDocument()
      error.value = true
      await expect.element(screen.getByText('Invalid tags')).toBeVisible()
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
                type: 'set',
                elements: { type: 'string' },
                min_ai_gateway_version: '2.1',
              },
            }],
          } as FormSchema,
          data: { [FIELD_NAME]: ['a', 'b'] },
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
})
