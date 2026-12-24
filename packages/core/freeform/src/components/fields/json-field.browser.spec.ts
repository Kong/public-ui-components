import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import type { VNodeChild } from 'vue'
import { renderComponent } from '@test-utils/browser'
import Form from '../Form.vue'
import JsonField from './JsonField.vue'
import type { FormSchema } from '../../form-schema'
import type { FormConfig } from '../../types'

const FIELD_NAME = 'payload'

function createJsonSchema(options: {
  required?: boolean
} = {}): FormSchema {
  return {
    type: 'record',
    fields: [{
      [FIELD_NAME]: {
        type: 'json',
        json_schema: {},
        ...(options.required ? { required: true } : {}),
      },
    }],
  } as FormSchema
}

async function renderJsonForm(options: {
  schema?: FormSchema
  data?: Record<string, unknown>
  config?: FormConfig
  /** The `JsonField` label slot, given its `label` */
  labelSlot?: (props: { label: string }) => VNodeChild
}) {
  const onChange = vi.fn()

  const screen = await renderComponent(Form, {
    props: {
      schema: options.schema ?? createJsonSchema(),
      data: options.data,
      config: options.config,
      onChange,
    },
    ...(options.labelSlot
      ? {
        slots: {
          default: () => h(JsonField, { name: FIELD_NAME }, { label: options.labelSlot }),
        },
      }
      : {}),
  })

  return { screen, onChange }
}

async function assertLastChange(onChange: ReturnType<typeof vi.fn>, expected: Record<string, unknown>) {
  // Strict, as Chai's deep equal: `{ payload: undefined }` is not `{}`
  await expect.poll(() => onChange.mock.lastCall?.[0]).toStrictEqual(expected)
}

describe('JsonField', () => {
  it('should emit null when clearing an optional field (default behavior)', async () => {
    const { screen, onChange } = await renderJsonForm({
      data: { [FIELD_NAME]: 'raw text' },
    })

    await screen.getByTestId(`ff-${FIELD_NAME}`).clear()

    await assertLastChange(onChange, { [FIELD_NAME]: null })
  })

  describe('emptyFieldValue config', () => {
    it('should emit null when clearing an optional field with emptyFieldValue: null', async () => {
      const { screen, onChange } = await renderJsonForm({
        data: { [FIELD_NAME]: 'raw text' },
        config: { emptyFieldValue: 'null' },
      })

      await screen.getByTestId(`ff-${FIELD_NAME}`).clear()

      await assertLastChange(onChange, { [FIELD_NAME]: null })
    })

    it('should emit undefined when clearing an optional field with emptyFieldValue: undefined', async () => {
      const { screen, onChange } = await renderJsonForm({
        data: { [FIELD_NAME]: 'raw text' },
        config: { emptyFieldValue: 'undefined' },
      })

      await screen.getByTestId(`ff-${FIELD_NAME}`).clear()

      await assertLastChange(onChange, { [FIELD_NAME]: undefined })
    })
  })

  describe('label slot', () => {
    it('should render consumer-provided label slot content with the label scoped prop', async () => {
      const { screen } = await renderJsonForm({
        data: { [FIELD_NAME]: 'raw text' },
        labelSlot: ({ label }) => h('span', { 'data-testid': 'custom-label' }, `Custom: ${label}`),
      })

      await expect.element(screen.getByTestId(`ff-label-${FIELD_NAME}`).getByTestId('custom-label'))
        .toHaveTextContent(/^Custom: Payload$/)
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
                type: 'json',
                json_schema: {},
                min_ai_gateway_version: '2.1',
              },
            }],
          } as FormSchema,
          data: { [FIELD_NAME]: 'raw text' },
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
