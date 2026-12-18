import { h } from 'vue'
import { describe, expect, it } from 'vitest'
import { renderComponent } from '@test-utils/browser'
import { Form } from '@kong-ui-public/freeform'
import ConfigForm from './ConfigForm.vue'

import type { FieldError, FormSchema, RevealOptions, RevealResult } from '@kong-ui-public/freeform'

// `host` is required, so it shows by default; `timeout` is optional, so it goes
// to the collapsed advanced section
const schema: FormSchema = {
  type: 'record',
  fields: [{
    config: {
      type: 'record',
      required: true,
      fields: [
        { host: { type: 'string', required: true } },
        { timeout: { type: 'integer' } },
      ],
    },
  }],
}

const data = { config: { host: 'example.com', timeout: 1 } }

type FormApi = {
  reveal: (path: string, options?: RevealOptions) => Promise<RevealResult | null>
  unmatchedErrors: FieldError[]
}

async function mountConfigForm(errors: FieldError[] = []) {
  let form: FormApi | undefined
  const screen = await renderComponent(() => h(Form, { schema, data, errors, ref: (instance: unknown) => {
    form = instance as FormApi
  } }, {
    default: () => h(ConfigForm),
  }))
  return { screen, form: () => form! }
}

describe('<ConfigForm />', () => {
  it('matches errors for fields in both the default and the advanced section', async () => {
    const errors = [
      { path: 'config.host', message: 'invalid hostname' },
      { path: 'config.timeout', message: 'must be positive' },
    ]
    const { screen, form } = await mountConfigForm(errors)

    await expect.element(screen.getByTestId('ff-field-errors-config.host')).toHaveTextContent(/^invalid hostname$/)
    await expect.element(screen.getByTestId('ff-field-errors-config.timeout')).toBeInTheDocument()
    await expect.poll(() => form().unmatchedErrors).toEqual([])
  })

  it('opens the advanced section to reveal a field inside it', async () => {
    const { screen, form } = await mountConfigForm()
    await expect.element(screen.getByTestId('ff-config.timeout')).not.toBeVisible()

    expect(await form().reveal('config.timeout', { duration: 0 })).toEqual({ path: 'config.timeout', exact: true })
    await expect.element(screen.getByTestId('ff-config.timeout')).toBeVisible()
    await expect.element(screen.getByTestId('ff-config.timeout')).toHaveFocus()
  })

  it('leaves the advanced section collapsed for a default field', async () => {
    const { screen, form } = await mountConfigForm()

    expect(await form().reveal('config.host', { duration: 0 })).toEqual({ path: 'config.host', exact: true })
    await expect.element(screen.getByTestId('ff-config.timeout')).not.toBeVisible()
  })
})
