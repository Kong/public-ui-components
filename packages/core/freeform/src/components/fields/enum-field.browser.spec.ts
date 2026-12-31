import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { renderComponent } from '@test-utils/browser'
import Form from '../Form.vue'
import EnumField from './EnumField.vue'
import type { FormSchema, StringFieldSchema } from '../../form-schema'
import type { FormConfig } from '../../types'

const FIELD_NAME = 'protocols'

type Screen = Awaited<ReturnType<typeof renderComponent>>

function getMultiEnumSchema(required = false): FormSchema {
  return {
    type: 'record',
    fields: [
      {
        [FIELD_NAME]: {
          type: 'set',
          elements: {
            type: 'string',
            one_of: ['http', 'https', 'grpc'],
          },
          ...(required ? { required: true } : {}),
        },
      },
    ],
  }
}

async function renderEnumForm(options: {
  required?: boolean
  data: Record<string, unknown>
  onUpdate?: (value: string | string[] | null) => void
  config?: FormConfig
}) {
  const onChange = vi.fn()
  const props = {
    schema: getMultiEnumSchema(options.required),
    data: options.data,
    config: options.config,
    onChange,
  }

  if (options.onUpdate) {
    const screen = await renderComponent(() => h(Form, props, {
      default: () => h(EnumField as any, {
        name: FIELD_NAME,
        multiple: true,
        onUpdate: options.onUpdate,
      }),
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

async function removeSelectedValue(screen: Screen, value: string) {
  await screen.getByTestId(`ff-${FIELD_NAME}`)
    .getByCss('.multiselect-selection-badge')
    .filter({ hasText: new RegExp(value, 'i') })
    .first()
    .getByTestId('badge-dismiss-button')
    .click()
}

describe('EnumField', () => {
  it('should emit [] when clearing all selections from required multiselect', async () => {
    const { screen, onChange } = await renderEnumForm({
      required: true,
      data: { [FIELD_NAME]: ['http', 'grpc'] },
    })

    await removeSelectedValue(screen, 'http')
    await removeSelectedValue(screen, 'grpc')

    await assertLastChange(onChange, { [FIELD_NAME]: [] })
  })

  it('should emit null when clearing all selections from optional multiselect', async () => {
    const { screen, onChange } = await renderEnumForm({
      data: { [FIELD_NAME]: ['http', 'grpc'] },
    })

    await removeSelectedValue(screen, 'http')
    await removeSelectedValue(screen, 'grpc')

    await assertLastChange(onChange, { [FIELD_NAME]: null })
  })

  it('should emit the remaining selections after a partial deselect', async () => {
    const { screen, onChange } = await renderEnumForm({
      data: { [FIELD_NAME]: ['http', 'grpc'] },
    })

    await removeSelectedValue(screen, 'grpc')

    await assertLastChange(onChange, { [FIELD_NAME]: ['http'] })
  })

  it('should emit null from @update when clearing all selections from optional multiselect', async () => {
    const onUpdateSpy = vi.fn()

    const { screen } = await renderEnumForm({
      data: { [FIELD_NAME]: ['http', 'grpc'] },
      onUpdate: onUpdateSpy,
    })

    await removeSelectedValue(screen, 'http')
    await removeSelectedValue(screen, 'grpc')

    await expect.poll(() => onUpdateSpy.mock.lastCall?.[0]).toBe(null)
  })

  describe('emptyFieldValue config', () => {
    it('should emit undefined when clearing all selections from optional multiselect with emptyFieldValue: undefined', async () => {
      const { screen, onChange } = await renderEnumForm({
        data: { [FIELD_NAME]: ['http', 'grpc'] },
        config: { emptyFieldValue: 'undefined' },
      })

      await removeSelectedValue(screen, 'http')
      await removeSelectedValue(screen, 'grpc')

      await assertLastChange(onChange, { [FIELD_NAME]: undefined })
    })

    it('should still emit [] when clearing all selections from required multiselect with emptyFieldValue: undefined', async () => {
      const { screen, onChange } = await renderEnumForm({
        required: true,
        data: { [FIELD_NAME]: ['http', 'grpc'] },
        config: { emptyFieldValue: 'undefined' },
      })

      await removeSelectedValue(screen, 'http')
      await removeSelectedValue(screen, 'grpc')

      await assertLastChange(onChange, { [FIELD_NAME]: [] })
    })
  })

  describe('version compatibility', () => {
    const VERSION_FIELD_NAME = 'auth_type'

    function getVersionCompatibilitySchema(fieldOverrides: Partial<StringFieldSchema> = {}): FormSchema {
      return {
        type: 'record',
        fields: [
          {
            [VERSION_FIELD_NAME]: {
              type: 'string',
              one_of: ['consumer', 'credential', 'service'],
              enum_min_versions: [
                { min_ai_gateway_version: '2.1', value: 'credential' },
                { min_ai_gateway_version: '2.1', value: 'service' },
              ],
              ...fieldOverrides,
            },
          },
        ],
      }
    }

    function renderVersionCompatibilityForm(options: {
      config?: FormConfig
      fieldOverrides?: Partial<StringFieldSchema>
    } = {}) {
      return renderComponent(Form, {
        props: {
          schema: getVersionCompatibilitySchema(options.fieldOverrides),
          data: { [VERSION_FIELD_NAME]: 'consumer' },
          config: options.config,
        },
      })
    }

    async function openDropdown(screen: Screen) {
      await screen.getByTestId(`ff-${VERSION_FIELD_NAME}`).click()
    }

    const itemButton = (screen: Screen, value: string) => screen.getByTestId(`select-item-${value}`).getByCss('button')

    it('disables one_of options below minRuntimeVersion and shows a version tooltip on them', async () => {
      const screen = await renderVersionCompatibilityForm({ config: { minRuntimeVersion: '2.0' } })
      await openDropdown(screen)

      await expect.element(itemButton(screen, 'consumer')).toBeEnabled()
      await expect.element(itemButton(screen, 'credential')).toBeDisabled()
      await expect.element(itemButton(screen, 'service')).toBeDisabled()
      await expect.element(screen.getByTestId('ff-version-tooltip-item-credential'))
        .toHaveTextContent('The minimum runtime version required to use this feature is 2.1')
    })

    it('does not disable options, and shows no version tooltip, when minRuntimeVersion satisfies the requirement', async () => {
      const screen = await renderVersionCompatibilityForm({ config: { minRuntimeVersion: '2.1' } })
      await openDropdown(screen)

      await expect.element(itemButton(screen, 'credential')).toBeEnabled()
      await expect.element(itemButton(screen, 'service')).toBeEnabled()
      await expect.element(screen.getByTestId('ff-version-tooltip-item-credential')).not.toBeInTheDocument()
    })

    it('fails open (no option disabled) when minRuntimeVersion is not provided', async () => {
      const screen = await renderVersionCompatibilityForm()
      await openDropdown(screen)

      await expect.element(itemButton(screen, 'credential')).toBeEnabled()
      await expect.element(itemButton(screen, 'service')).toBeEnabled()
    })

    it('disables the whole field and shows a version tooltip when the field itself is version-incompatible', async () => {
      const screen = await renderVersionCompatibilityForm({
        config: { minRuntimeVersion: '2.0' },
        fieldOverrides: { min_ai_gateway_version: '2.1', enum_min_versions: undefined },
      })

      await expect.element(screen.getByTestId(`ff-${VERSION_FIELD_NAME}`)).toBeDisabled()
      await expect.element(screen.getByTestId(`ff-label-${VERSION_FIELD_NAME}`).getByTestId('kui-icon-wrapper-info-icon')).toBeInTheDocument()
      await expect.element(screen.getByTestId(`ff-label-${VERSION_FIELD_NAME}`))
        .toHaveTextContent('The minimum runtime version required to use this feature is 2.1')
    })

    it('does not disable the field, and shows no version tooltip, when minRuntimeVersion satisfies the field-level requirement', async () => {
      const screen = await renderVersionCompatibilityForm({
        config: { minRuntimeVersion: '2.1' },
        fieldOverrides: { min_ai_gateway_version: '2.1', enum_min_versions: undefined },
      })

      await expect.element(screen.getByTestId(`ff-${VERSION_FIELD_NAME}`)).toBeEnabled()
      await expect.element(screen.getByTestId(`ff-label-${VERSION_FIELD_NAME}`).getByTestId('kui-icon-wrapper-info-icon')).not.toBeInTheDocument()
    })

    it('shows the version note before the field description, with both merged into the same tooltip', async () => {
      const screen = await renderVersionCompatibilityForm({
        config: { minRuntimeVersion: '2.0' },
        fieldOverrides: {
          min_ai_gateway_version: '2.1',
          enum_min_versions: undefined,
          description: 'Pick an identifier strategy.',
        },
      })

      const label = screen.getByTestId(`ff-label-${VERSION_FIELD_NAME}`)
      await expect.element(label.getByCss('.ff-version-compatibility-note'))
        .toHaveTextContent('minimum runtime version')
      await expect.element(label.getByCss('.ff-label-tooltip-info'))
        .toHaveTextContent('Pick an identifier strategy')
      await expect.element(label.getByCss('.ff-version-compatibility-note, .ff-label-tooltip-info').first())
        .toHaveClass('ff-version-compatibility-note')
    })
  })

  it('keeps formatting but strips event attributes from a custom label tooltip', async () => {
    const screen = await renderComponent(() => h(Form, {
      schema: getMultiEnumSchema(),
    }, {
      default: () => h(EnumField, {
        name: FIELD_NAME,
        multiple: true,
        labelAttributes: { info: '<strong onclick="">Pick protocols</strong>' },
      }),
    }))

    const description = screen.getByCss('.ff-label-tooltip-info strong')
    await expect.element(description).toHaveTextContent('Pick protocols')
    await expect.element(description).not.toHaveAttribute('onclick')
  })

  describe('label slot', () => {
    it('should render consumer-provided label slot content with the label scoped prop', async () => {
      const screen = await renderComponent(() => h(Form, {
        schema: getMultiEnumSchema(),
        onChange: vi.fn(),
      }, {
        default: () => h(EnumField, { name: FIELD_NAME, multiple: true }, {
          label: (slotProps: { label: string }) => h('span', { 'data-testid': 'custom-label' }, `Custom: ${slotProps.label}`),
        }),
      }))

      await expect.element(screen.getByTestId(`ff-label-${FIELD_NAME}`).getByTestId('custom-label'))
        .toHaveTextContent(/^Custom: Protocols$/)
    })
  })

  it('should emit the normalized value through v-model', async () => {
    const onModelUpdate = vi.fn()
    const onUpdate = vi.fn()
    const screen = await renderComponent(() => h(Form, {
      schema: getMultiEnumSchema(),
      data: { [FIELD_NAME]: ['http', 'grpc'] },
      onChange: vi.fn(),
    }, {
      default: () => h(EnumField as any, {
        name: FIELD_NAME,
        multiple: true,
        'onUpdate:modelValue': onModelUpdate,
        onUpdate,
      }),
    }))

    await removeSelectedValue(screen, 'grpc')

    await expect.poll(() => onModelUpdate.mock.lastCall?.[0]).toStrictEqual(['http'])
    await expect.poll(() => onUpdate.mock.lastCall?.[0]).toStrictEqual(['http'])
  })

  it('should keep showing the form data when a consumer passes modelValue', async () => {
    const screen = await renderComponent(() => h(Form, {
      schema: getMultiEnumSchema(),
      data: { [FIELD_NAME]: ['http', 'grpc'] },
      onChange: vi.fn(),
    }, {
      default: () => h(EnumField as any, { name: FIELD_NAME, multiple: true, modelValue: ['http'] }),
    }))

    await expect.element(screen.getByTestId(`ff-${FIELD_NAME}`).getByCss('.multiselect-selection-badge')).toHaveLength(2)
  })
})
