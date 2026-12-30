import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { renderComponent } from '@test-utils/browser'
import { VAULT_SECRET_PICKER_SLOT } from '../../vault-secret-picker'
import Form from '../Form.vue'
import StringField from './StringField.vue'
import type { FormSchema, StringFieldSchema } from '../../form-schema'
import type { FormConfig } from '../../types'

const FIELD_NAME = 'name'

function createStringSchema(options: {
  required?: boolean
  defaultValue?: string
} = {}): FormSchema {
  return {
    type: 'record',
    fields: [{
      [FIELD_NAME]: {
        type: 'string',
        ...(options.required ? { required: true } : {}),
        ...(options.defaultValue !== undefined ? { default: options.defaultValue } : {}),
      },
    }],
  }
}

async function renderStringForm(options: {
  schema?: FormSchema
  data?: Record<string, unknown>
  config?: FormConfig
  /** Render the field with a consumer-provided label slot, `<span data-testid="custom-label">Custom: {{ label }}</span>` */
  customLabel?: boolean
}) {
  const onChange = vi.fn()
  const screen = await renderComponent(Form, {
    props: {
      schema: options.schema ?? createStringSchema(),
      data: options.data,
      config: options.config,
      onChange,
    },
    ...(options.customLabel
      ? {
        slots: {
          default: () => h(StringField, { name: FIELD_NAME }, {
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

describe('StringField', () => {
  it('should emit null when clearing an optional field (default behavior)', async () => {
    const { screen, onChange } = await renderStringForm({
      data: { [FIELD_NAME]: 'alpha' },
    })

    await screen.getByTestId(`ff-${FIELD_NAME}`).clear()

    await assertLastChange(onChange, { [FIELD_NAME]: null })
  })

  describe('emptyFieldValue config', () => {
    it('should emit null when clearing an optional field with emptyFieldValue: null', async () => {
      const { screen, onChange } = await renderStringForm({
        data: { [FIELD_NAME]: 'alpha' },
        config: { emptyFieldValue: 'null' },
      })

      await screen.getByTestId(`ff-${FIELD_NAME}`).clear()

      await assertLastChange(onChange, { [FIELD_NAME]: null })
    })

    it('should emit undefined when clearing an optional field with emptyFieldValue: undefined', async () => {
      const { screen, onChange } = await renderStringForm({
        data: { [FIELD_NAME]: 'alpha' },
        config: { emptyFieldValue: 'undefined' },
      })

      await screen.getByTestId(`ff-${FIELD_NAME}`).clear()

      await assertLastChange(onChange, { [FIELD_NAME]: undefined })
    })

    it('should emit undefined when clearing a required field with emptyFieldValue: undefined', async () => {
      const { screen, onChange } = await renderStringForm({
        schema: createStringSchema({ required: true }),
        data: { [FIELD_NAME]: 'alpha' },
        config: { emptyFieldValue: 'undefined' },
      })

      await screen.getByTestId(`ff-${FIELD_NAME}`).clear()

      // Required-but-empty scalars still resolve through the same configurable
      // sentinel as optional fields — required-ness only forces structural
      // defaults (record/array/map), not scalars.
      await assertLastChange(onChange, { [FIELD_NAME]: undefined })
    })
  })

  it('should emit null instead of the default when clearing a required field with a default (never re-snaps to the default)', async () => {
    const { screen, onChange } = await renderStringForm({
      schema: createStringSchema({ required: true, defaultValue: 'preset' }),
      data: { [FIELD_NAME]: 'alpha' },
    })

    await screen.getByTestId(`ff-${FIELD_NAME}`).clear()

    await assertLastChange(onChange, { [FIELD_NAME]: null })
  })

  describe('version compatibility', () => {
    function renderVersionCompatibilityForm(options: {
      config?: FormConfig
      fieldOverrides?: Partial<StringFieldSchema>
    } = {}) {
      return renderComponent(Form, {
        props: {
          schema: {
            type: 'record',
            fields: [{
              [FIELD_NAME]: {
                type: 'string',
                min_ai_gateway_version: '2.1',
                ...options.fieldOverrides,
              },
            }],
          },
          data: { [FIELD_NAME]: 'alpha' },
          config: options.config,
        },
      })
    }

    it('disables the field and shows a version tooltip when minRuntimeVersion is below the requirement', async () => {
      const screen = await renderVersionCompatibilityForm({ config: { minRuntimeVersion: '2.0' } })

      await expect.element(screen.getByTestId(`ff-${FIELD_NAME}`)).toBeDisabled()
      await expect.element(screen.getByTestId(`ff-label-${FIELD_NAME}`).getByTestId('kui-icon-wrapper-info-icon')).toBeInTheDocument()
      await expect.element(screen.getByTestId(`ff-label-${FIELD_NAME}`))
        .toHaveTextContent('The minimum runtime version required to use this feature is 2.1')
    })

    it('does not disable the field, and shows no version tooltip, when minRuntimeVersion satisfies the requirement', async () => {
      const screen = await renderVersionCompatibilityForm({ config: { minRuntimeVersion: '2.1' } })

      await expect.element(screen.getByTestId(`ff-${FIELD_NAME}`)).toBeEnabled()
      await expect.element(screen.getByTestId(`ff-label-${FIELD_NAME}`).getByTestId('kui-icon-wrapper-info-icon')).not.toBeInTheDocument()
    })

    it('fails open (not disabled) when minRuntimeVersion is not provided', async () => {
      const screen = await renderVersionCompatibilityForm()

      await expect.element(screen.getByTestId(`ff-${FIELD_NAME}`)).toBeEnabled()
      await expect.element(screen.getByTestId(`ff-label-${FIELD_NAME}`).getByTestId('kui-icon-wrapper-info-icon')).not.toBeInTheDocument()
    })

    it('shows the version note before the field description, with both merged into the same tooltip', async () => {
      const screen = await renderVersionCompatibilityForm({
        config: { minRuntimeVersion: '2.0' },
        fieldOverrides: { description: 'The display name for this consumer.' },
      })

      const label = screen.getByTestId(`ff-label-${FIELD_NAME}`)
      await expect.element(label.getByCss('.ff-version-compatibility-note'))
        .toHaveTextContent('minimum runtime version')
      await expect.element(label.getByCss('.ff-label-tooltip-info'))
        .toHaveTextContent('The display name for this consumer')
      await expect.element(label.getByCss('.ff-version-compatibility-note, .ff-label-tooltip-info').first())
        .toHaveClass('ff-version-compatibility-note')
    })
  })

  describe('label slot', () => {
    it('should render consumer-provided label slot content with the label scoped prop', async () => {
      const { screen } = await renderStringForm({
        data: { [FIELD_NAME]: 'alpha' },
        customLabel: true,
      })

      await expect.element(screen.getByTestId(`ff-label-${FIELD_NAME}`).getByTestId('custom-label'))
        .toHaveTextContent(/^Custom: Name$/)
    })
  })

  describe('vault picker', () => {
    const fakePicker = (props: any) => h('div', {
      'data-disabled': String(!!props.disabled),
      'data-testid': 'fake-vault-picker',
    }, 'picker')

    function renderWithVaultPicker(options: {
      config?: FormConfig
      fieldOverrides?: Partial<StringFieldSchema>
    } = {}) {
      return renderComponent(Form, {
        props: {
          schema: {
            type: 'record',
            fields: [{
              [FIELD_NAME]: {
                type: 'string',
                referenceable: true,
                ...options.fieldOverrides,
              },
            }],
          },
          data: { [FIELD_NAME]: 'alpha' },
          config: options.config,
        },
        global: {
          provide: {
            [VAULT_SECRET_PICKER_SLOT]: fakePicker,
          },
        },
      })
    }

    it('disables the vault picker when the field is version-locked', async () => {
      const screen = await renderWithVaultPicker({
        config: { minRuntimeVersion: '2.0' },
        fieldOverrides: { min_ai_gateway_version: '2.1' },
      })

      await expect.element(screen.getByTestId('fake-vault-picker')).toHaveAttribute('data-disabled', 'true')
    })

    it('leaves the vault picker enabled when there is no version lock', async () => {
      const screen = await renderWithVaultPicker({ config: { minRuntimeVersion: '2.1' }, fieldOverrides: { min_ai_gateway_version: '2.1' } })

      await expect.element(screen.getByTestId('fake-vault-picker')).toHaveAttribute('data-disabled', 'false')
    })
  })

  it('should honour the type prop', async () => {
    const screen = await renderComponent(() => h(Form, {
      schema: createStringSchema(),
      onChange: vi.fn(),
    }, {
      default: () => h(StringField as any, { name: FIELD_NAME, type: 'number' }),
    }))

    await expect.element(screen.getByTestId(`ff-${FIELD_NAME}`)).toHaveAttribute('type', 'number')
  })
})
