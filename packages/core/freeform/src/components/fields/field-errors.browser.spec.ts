import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, ref } from 'vue'
import { closest, renderComponent } from '@test-utils/browser'
import Form from '../Form.vue'
import NumberField from './NumberField.vue'
import StringField from './StringField.vue'
import type { FormSchema } from '../../form-schema'
import type { FieldError } from '../../types'

const schema: FormSchema = {
  type: 'record',
  fields: [
    { name: { type: 'string' } },
    { port: { type: 'integer' } },
    { enabled: { type: 'boolean' } },
    { protocol: { type: 'string', one_of: ['http', 'https'] } },
    { tags: { type: 'set', elements: { type: 'string' } } },
    {
      tls: {
        type: 'record',
        required: true,
        fields: [{ client_cert: { type: 'string' } }],
      },
    },
    { headers: { type: 'map', keys: { type: 'string' }, values: { type: 'string' } } },
    { cache: { type: 'record', fields: [{ ttl: { type: 'integer' } }] } },
    {
      servers: {
        type: 'array',
        elements: { type: 'record', fields: [{ port: { type: 'integer' } }] },
      },
    },
  ],
}

const data = {
  name: 'demo',
  port: 70000,
  enabled: false,
  protocol: 'http',
  tags: ['a', 'B'],
  tls: { client_cert: 'cert' },
  headers: { 'x.y': 'dotted' },
  cache: null,
  servers: [{ port: 1 }, { port: 2 }, { port: 3 }],
}

const errors: FieldError[] = [
  { path: 'name', message: 'name is taken' },
  { path: 'port', message: 'value should be between 0 and 65535' },
  { path: 'enabled', message: 'must be enabled' },
  { path: 'protocol', message: 'https is required' },
  { path: 'tags.1', message: 'tags must be lowercase' },
  { path: 'tls', message: 'verify needs a client certificate' },
  { path: 'tls.client_cert', message: 'invalid PEM certificate' },
  { path: 'headers["x.y"]', message: 'header names must not contain a dot' },
  { path: 'cache.ttl', message: 'expected an integer' },
]

/** A whole-text match, like `have.text` in Cypress */
const exactText = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`)

/**
 * Render the form with a template ref, to read what it exposes, and with its `errors`
 * in a ref, to change them as `setProps` did in Cypress.
 */
async function renderForm(formErrors: FieldError[] = errors) {
  const formRef = ref<{ unmatchedErrors: FieldError[] }>()
  const formErrorsRef = ref<FieldError[]>(formErrors)
  const screen = await renderComponent(() => h(Form, { ref: formRef, schema, data, errors: formErrorsRef.value }))
  return { screen, formRef, formErrors: formErrorsRef }
}

describe('Field errors', () => {
  it('shows each error under the field it belongs to', async () => {
    const { screen } = await renderForm()

    await expect.element(screen.getByTestId('ff-field-errors-name')).toHaveTextContent(exactText('name is taken'))
    await expect.element(screen.getByTestId('ff-field-errors-port')).toHaveTextContent('between 0 and 65535')
    await expect.element(screen.getByTestId('ff-field-errors-enabled')).toHaveTextContent(exactText('must be enabled'))
    // The select shows the message as its help text
    const select = await closest(screen.getByTestId('ff-protocol'), '.k-select')
    await expect.element(select.getByCss('.help-text')).toHaveTextContent(exactText('https is required'))
    // A set is one field, so it shows the errors of its items
    await expect.element(screen.getByTestId('ff-field-errors-tags')).toHaveTextContent(exactText('tags must be lowercase'))
    // A record shows only its own error, its fields show theirs
    await expect.element(screen.getByTestId('ff-field-errors-tls')).toHaveTextContent(exactText('verify needs a client certificate'))
    await expect.element(screen.getByTestId('ff-field-errors-tls.client_cert')).toHaveTextContent(exactText('invalid PEM certificate'))
    await expect.element(screen.getByCss('[data-testid^="ff-field-errors-headers."]')).toHaveTextContent(exactText('header names must not contain a dot'))
  })

  it('shows the error on the record of an array item', async () => {
    const { screen } = await renderForm([{ path: 'servers.1', message: "only one or none of these fields must be set: 'host', 'port'" }])
    await expect.element(screen.getByTestId('ff-field-errors-servers.1')).toHaveTextContent(exactText("only one or none of these fields must be set: 'host', 'port'"))
  })

  it('leaves an error on the whole entity to the host', async () => {
    const entityError = { path: '', message: "at least one of these fields must be non-empty: 'name', 'port'" }
    const { screen, formRef } = await renderForm([entityError])
    await expect.element(screen.getByCss('[data-testid^="ff-field-errors-"]')).not.toBeInTheDocument()
    await expect.poll(() => formRef.value?.unmatchedErrors).toEqual([entityError])
  })

  it('marks the inputs as invalid', async () => {
    const { screen } = await renderForm()
    await expect.element(await closest(screen.getByTestId('ff-name'), '.k-input')).toHaveClass('input-error')
  })

  it('keeps an `error` the caller passes when the form has no error for the field', async () => {
    const screen = await renderComponent(Form, {
      props: { schema, data, errors: [] },
      slots: {
        default: () => [
          h(StringField, { name: 'name', error: true, errorMessage: 'Invalid name' }),
          h(NumberField, { name: 'port', error: true, errorMessage: 'Invalid port' }),
        ],
      },
    })

    await expect.element(await closest(screen.getByTestId('ff-name'), '.k-input')).toHaveClass('input-error')
    await expect.element(await closest(screen.getByTestId('ff-port'), '.k-input')).toHaveClass('input-error')
    await expect.element(screen.getByText('Invalid port')).toBeVisible()
  })

  it('exposes the errors no field can show', async () => {
    const { formRef } = await renderForm()
    await expect.poll(() => formRef.value?.unmatchedErrors).toEqual([
      { path: 'cache.ttl', message: 'expected an integer' },
    ])
  })

  it('clears the errors when the host does', async () => {
    const { screen, formErrors } = await renderForm()
    await expect.element(screen.getByTestId('ff-field-errors-name')).toBeInTheDocument()

    formErrors.value = []
    await expect.element(screen.getByCss('[data-testid^="ff-field-errors-"]')).not.toBeInTheDocument()
  })
})

describe('Field errors: data changes', () => {
  /** A host that binds `v-model:errors`, exposing the list and the data it holds */
  async function renderHost(initial: FieldError[]) {
    const hostErrors = ref<FieldError[]>(initial)
    const hostData = ref<Record<string, any>>(data)
    const screen = await renderComponent(defineComponent({
      setup: () => () => h(Form, {
        schema,
        data: hostData.value,
        errors: hostErrors.value,
        'onUpdate:errors': (value: FieldError[]) => {
          hostErrors.value = value
        },
      }),
    }))
    return { screen, hostErrors, hostData }
  }

  it('drops the errors of a removed array item and moves the ones after it', async () => {
    const { screen, hostErrors } = await renderHost([
      { path: 'servers.0.port', message: 'first' },
      { path: 'servers.2.port', message: 'third' },
    ])

    await screen.getByTestId('ff-array-remove-item-btn-servers.0').click()

    await expect.element(screen.getByTestId('ff-field-errors-servers.0.port')).not.toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-field-errors-servers.1.port')).toHaveTextContent(exactText('third'))
    await expect.poll(() => hostErrors.value).toEqual([{ path: 'servers.1.port', message: 'third' }])
  })

  it('keeps the error of a map entry on it when its key is renamed', async () => {
    const { screen, hostErrors } = await renderHost([{ path: 'headers["x.y"]', message: 'bad header' }])

    await screen.getByTestId('ff-map-key-headers.0').clear()
    await screen.getByTestId('ff-map-key-headers.0').fill('x-y')

    await expect.element(screen.getByCss('[data-testid^="ff-field-errors-headers."]')).toHaveTextContent(exactText('bad header'))
    await expect.poll(() => hostErrors.value).toEqual([{ path: 'headers.x-y', message: 'bad header' }])
  })

  it('drops the error of a removed map entry', async () => {
    const { screen, hostErrors } = await renderHost([{ path: 'headers["x.y"]', message: 'bad header' }])

    await screen.getByTestId('ff-map-remove-btn-headers.0').click()

    await expect.element(screen.getByCss('[data-testid^="ff-field-errors-"]')).not.toBeInTheDocument()
    await expect.poll(() => hostErrors.value).toEqual([])
  })

  it('keeps the errors that arrive with new data', async () => {
    const { screen, hostErrors, hostData } = await renderHost([])

    // e.g. a host that switches to another entity, with the errors of its last save
    hostData.value = { ...data, name: 'other' }
    hostErrors.value = [{ path: 'name', message: 'name is taken' }]

    await expect.element(screen.getByTestId('ff-field-errors-name')).toHaveTextContent(exactText('name is taken'))
    await expect.poll(() => hostErrors.value).toEqual([{ path: 'name', message: 'name is taken' }])
  })

  it('drops an error once the value of its field changes, and keeps the others', async () => {
    const { screen, hostErrors } = await renderHost([
      { path: 'name', message: 'name is taken' },
      { path: 'port', message: 'out of range' },
    ])

    await userEvent.type(screen.getByTestId('ff-name'), 'x')

    await expect.element(screen.getByTestId('ff-field-errors-name')).not.toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-field-errors-port')).toHaveTextContent(exactText('out of range'))
    await expect.poll(() => hostErrors.value).toEqual([{ path: 'port', message: 'out of range' }])
  })
})
