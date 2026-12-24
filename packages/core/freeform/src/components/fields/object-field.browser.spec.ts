import { describe, expect, it, vi } from 'vitest'
import type { Locator } from 'vitest/browser'
import { defineComponent, h, ref } from 'vue'
import { renderComponent } from '@test-utils/browser'
import Form from '../Form.vue'
import ObjectField from './ObjectField.vue'
import type { FormSchema } from '../../form-schema'
import type { FormConfig } from '../../types'

const FIELD_NAME = 'nested'

function createObjectSchema(): FormSchema {
  return {
    type: 'record',
    fields: [{
      [FIELD_NAME]: {
        type: 'record',
        fields: [{ foo: { type: 'string' } }],
      },
    }],
  }
}

async function renderObjectForm(options: {
  data?: Record<string, unknown>
  config?: FormConfig
  /** Render the field with a consumer-provided label slot, `<span data-testid="custom-label">Custom: {{ label }}</span>` */
  customLabel?: boolean
}) {
  const onChange = vi.fn()
  const screen = await renderComponent(Form, {
    props: {
      schema: createObjectSchema(),
      data: options.data,
      config: options.config,
      onChange,
    },
    ...(options.customLabel
      ? {
        slots: {
          default: () => h(ObjectField, { name: FIELD_NAME }, {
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

/** Click an element that may be visually hidden, like `.click({ force: true })` in Cypress */
async function forceClick(locator: Locator) {
  await expect.element(locator).toBeInTheDocument()
  ;(locator.element() as HTMLElement).click()
}

describe('ObjectField', () => {
  it('should emit null when toggling an optional object field off (default behavior)', async () => {
    const { screen, onChange } = await renderObjectForm({
      data: { [FIELD_NAME]: { foo: 'bar' } },
    })

    await forceClick(screen.getByTestId(`ff-object-switch-${FIELD_NAME}`))

    await assertLastChange(onChange, { [FIELD_NAME]: null })
  })

  it('hides the collapse toggle until an optional object field is added', async () => {
    const { screen } = await renderObjectForm({})
    const toggle = screen.getByTestId(`ff-object-toggle-btn-${FIELD_NAME}`)
    const objectSwitch = screen.getByTestId(`ff-object-switch-${FIELD_NAME}`)

    await expect.element(toggle).toHaveStyle({ visibility: 'hidden' })

    await forceClick(objectSwitch)
    await expect.element(toggle).toHaveStyle({ visibility: 'visible' })

    await forceClick(objectSwitch)
    await expect.element(toggle).toHaveStyle({ visibility: 'hidden' })
  })

  it('does not toggle by clicking the label when the optional object field is not added', async () => {
    const { screen } = await renderObjectForm({})
    const label = screen.getByTestId(`ff-label-${FIELD_NAME}`)
    const content = screen.getByTestId(`ff-object-content-${FIELD_NAME}`)

    await forceClick(label)
    await expect.element(content).not.toBeInTheDocument()

    await forceClick(screen.getByTestId(`ff-object-switch-${FIELD_NAME}`))
    await expect.element(content).toBeInTheDocument()
    await forceClick(label)
    await expect.element(content).not.toBeInTheDocument()
  })

  describe('emptyFieldValue config', () => {
    it('should emit undefined when toggling an optional object field off with emptyFieldValue: undefined', async () => {
      const { screen, onChange } = await renderObjectForm({
        data: { [FIELD_NAME]: { foo: 'bar' } },
        config: { emptyFieldValue: 'undefined' },
      })

      await forceClick(screen.getByTestId(`ff-object-switch-${FIELD_NAME}`))

      await assertLastChange(onChange, { [FIELD_NAME]: undefined })
    })
  })

  describe('label slot', () => {
    it('should render consumer-provided label slot content with the label scoped prop', async () => {
      const { screen } = await renderObjectForm({
        data: { [FIELD_NAME]: { foo: 'bar' } },
        customLabel: true,
      })

      await expect.element(screen.getByTestId(`ff-label-${FIELD_NAME}`).getByTestId('custom-label'))
        .toHaveTextContent(/^Custom: Nested$/)
    })
  })

  it('keeps the collapse toggle usable for a required object field without a value', async () => {
    const screen = await renderComponent(Form, {
      props: {
        schema: {
          type: 'record',
          fields: [{
            [FIELD_NAME]: {
              type: 'record',
              required: true,
              fields: [{ foo: { type: 'string' } }],
            },
          }],
        } as FormSchema,
        // Non-empty data skips schema defaults, leaving the required object unset
        data: { other: 'value' },
      },
    })
    const toggle = screen.getByTestId(`ff-object-toggle-btn-${FIELD_NAME}`)
    const content = screen.getByTestId(`ff-object-content-${FIELD_NAME}`)

    await expect.element(screen.getByTestId(`ff-object-switch-${FIELD_NAME}`)).not.toBeInTheDocument()
    await expect.element(toggle).toBeEnabled()
    await expect.element(content).toBeInTheDocument()

    await forceClick(toggle)
    await expect.element(content).not.toBeInTheDocument()
  })

  describe('version compatibility', () => {
    function renderVersionCompatibilityForm(options: { config?: FormConfig } = {}) {
      return renderComponent(Form, {
        props: {
          schema: {
            type: 'record',
            fields: [{
              [FIELD_NAME]: {
                type: 'record',
                description: 'Legacy nested config.',
                min_ai_gateway_version: '2.1',
                fields: [{ foo: { type: 'string' } }],
              },
            }],
          } as FormSchema,
          data: { [FIELD_NAME]: { foo: 'bar' } },
          config: options.config,
        },
      })
    }

    it('disables the switch and collapse toggle, and force-collapses the content, when locked', async () => {
      const screen = await renderVersionCompatibilityForm({ config: { minRuntimeVersion: '2.0' } })

      await expect.element(screen.getByTestId(`ff-object-switch-${FIELD_NAME}`)).toBeDisabled()
      await expect.element(screen.getByTestId(`ff-object-toggle-btn-${FIELD_NAME}`)).toBeDisabled()
      await expect.element(screen.getByTestId(`ff-object-content-${FIELD_NAME}`)).not.toBeInTheDocument()
      await expect.element(screen.getByTestId(`ff-label-${FIELD_NAME}`))
        .toHaveTextContent('The minimum runtime version required to use this feature is 2.1')
    })

    it('leaves the switch, toggle and content usable when minRuntimeVersion satisfies the requirement', async () => {
      const screen = await renderVersionCompatibilityForm({ config: { minRuntimeVersion: '2.1' } })

      await expect.element(screen.getByTestId(`ff-object-switch-${FIELD_NAME}`)).toBeEnabled()
      await expect.element(screen.getByTestId(`ff-object-toggle-btn-${FIELD_NAME}`)).toBeEnabled()
      await expect.element(screen.getByTestId(`ff-object-content-${FIELD_NAME}`)).toBeInTheDocument()
    })

    it('fails open when minRuntimeVersion is not provided', async () => {
      const screen = await renderVersionCompatibilityForm()

      await expect.element(screen.getByTestId(`ff-object-switch-${FIELD_NAME}`)).toBeEnabled()
      await expect.element(screen.getByTestId(`ff-object-content-${FIELD_NAME}`)).toBeInTheDocument()
    })
  })

  describe('v-model:added', () => {
    it('should fill in the default when toggling back on with `added` bound by the parent', async () => {
      const schema: FormSchema = {
        type: 'record',
        fields: [{
          [FIELD_NAME]: {
            type: 'record',
            fields: [{ foo: { type: 'string', default: 'default-foo' } }],
          },
        }],
      }
      const onChange = vi.fn()

      const Wrapper = defineComponent(() => {
        const added = ref<boolean>()
        return () => h(Form, { schema, data: { [FIELD_NAME]: { foo: 'bar' } }, onChange }, () => h(ObjectField as any, {
          name: FIELD_NAME,
          added: added.value,
          'onUpdate:added': (value: boolean) => {
            added.value = value
          },
        }))
      })

      const screen = await renderComponent(Wrapper)
      const objectSwitch = screen.getByTestId(`ff-object-switch-${FIELD_NAME}`)

      await forceClick(objectSwitch)
      await assertLastChange(onChange, { [FIELD_NAME]: null })

      await forceClick(objectSwitch)
      await assertLastChange(onChange, { [FIELD_NAME]: { foo: 'default-foo' } })
    })
  })
})
