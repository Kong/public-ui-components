import { h, ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { renderComponent } from '@test-utils/browser'
import { Form } from '@kong-ui-public/freeform'
import type { FormSchema, FormConfig } from '@kong-ui-public/freeform'
import CredentialSecretField from './CredentialSecretField.vue'

const FIELD_NAME = 'secret'

function createSecretSchema(options: {
  required?: boolean
} = {}): FormSchema {
  return {
    type: 'record',
    fields: [{
      [FIELD_NAME]: {
        type: 'string',
        ...(options.required ? { required: true } : {}),
      },
    }],
  }
}

async function mountSecretForm(options: {
  schema?: FormSchema
  data?: Record<string, unknown>
  config?: FormConfig
}) {
  const onChange = vi.fn()
  const props = {
    schema: options.schema ?? createSecretSchema(),
    data: options.data,
    config: options.config,
    onChange,
  }

  const screen = await renderComponent(() => h(Form, props, {
    default: () => h(CredentialSecretField, { name: FIELD_NAME }),
  }))

  const assertLastChange = (expected: Record<string, unknown>) =>
    expect.poll(() => onChange.mock.lastCall?.[0]).toStrictEqual(expected)

  return {
    assertLastChange,
    // `ff-<path>` lands on SensitiveInput's outer wrapper div (it has no
    // `inheritAttrs: false`); the actual input carries a fixed `sensitive-input`
    // testid instead, so it must be looked up scoped within the wrapper.
    secretInput: screen.getByTestId(`ff-${FIELD_NAME}`).getByTestId('sensitive-input'),
  }
}

describe('CredentialSecretField', () => {
  it('renders a custom tooltip without a description', async () => {
    const screen = await renderComponent(() => h(Form, { schema: createSecretSchema() }, {
      default: () => h(CredentialSecretField, { name: FIELD_NAME }, { tooltip: () => 'Custom tooltip' }),
    }))

    await expect.element(screen.getByTestId(`ff-${FIELD_NAME}`)).toHaveTextContent('Custom tooltip')
  })

  it('renders sanitized label info on initial render and update', async () => {
    const info = ref('<strong onclick="">First</strong>')
    const screen = await renderComponent(() => h(Form, { schema: createSecretSchema() }, {
      default: () => h(CredentialSecretField, { name: FIELD_NAME, labelAttributes: { info: info.value } }),
    }))

    const field = screen.getByTestId(`ff-${FIELD_NAME}`)
    const content = field.getByCss('.ff-label-tooltip-info strong')
    await expect.element(content).toHaveTextContent('First')
    await expect.element(content).not.toHaveAttribute('onclick')

    info.value = '<strong onclick="">Second</strong>'
    await expect.element(content).toHaveTextContent('Second')
    await expect.element(content).not.toHaveAttribute('onclick')

    info.value = '<!-- empty -->'
    await expect.element(field.getByCss('[role="tooltip"]')).not.toBeInTheDocument()
  })

  it('should emit null when clearing an optional field (default behavior)', async () => {
    const { secretInput, assertLastChange } = await mountSecretForm({
      data: { [FIELD_NAME]: 'sekret' },
    })

    await secretInput.clear()

    await assertLastChange({ [FIELD_NAME]: null })
  })

  describe('emptyFieldValue config', () => {
    it('should emit null when clearing an optional field with emptyFieldValue: null', async () => {
      const { secretInput, assertLastChange } = await mountSecretForm({
        data: { [FIELD_NAME]: 'sekret' },
        config: { emptyFieldValue: 'null' },
      })

      await secretInput.clear()

      await assertLastChange({ [FIELD_NAME]: null })
    })

    it('should emit undefined when clearing an optional field with emptyFieldValue: undefined', async () => {
      const { secretInput, assertLastChange } = await mountSecretForm({
        data: { [FIELD_NAME]: 'sekret' },
        config: { emptyFieldValue: 'undefined' },
      })

      await secretInput.clear()

      await assertLastChange({ [FIELD_NAME]: undefined })
    })
  })
})
