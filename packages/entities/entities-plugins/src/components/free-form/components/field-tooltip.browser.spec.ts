import { Form, type FormSchema, type UnionFieldSchema } from '@kong-ui-public/freeform'
import '@kong-ui-public/freeform/style.css'
import { mockRequest, renderComponent } from '@test-utils/browser'
import { expect, it } from 'vitest'
import { h, type Component } from 'vue'
import { FORMS_CONFIG } from '../const'
import CaCertificatesField from '../plugins/datakit/CaCertificatesField.vue'
import IdentityRealmsField from '../plugins/key-auth/IdentityRealmsField.vue'
import CredentialSecretField from './CredentialSecretField.vue'
import RadioField from './RadioField.vue'

it.each<[string, Component, UnionFieldSchema]>([
  ['secret', CredentialSecretField, { type: 'string' }],
  ['mode', RadioField, { type: 'string', one_of: ['a', 'b'] }],
  ['ca_certificates', CaCertificatesField, { type: 'array', elements: { type: 'string' } }],
  ['realms', IdentityRealmsField, { type: 'array', elements: { type: 'record', fields: [] } }],
])('renders sanitized Markdown in the shared %s tooltip', async (name, Field, field) => {
  const schema: FormSchema = { type: 'record', fields: [
    { [name]: { ...field, description: '**Details** <em onclick="">here</em>' } },
  ] }
  if (Field === CaCertificatesField) {
    await mockRequest({ method: 'get', url: '**/ca_certificates*', body: { data: [], next: null } })
  }
  const data = field.type === 'array' ? { [name]: [] } : {}
  const screen = await renderComponent(() => h(Form, { schema, data }, {
    default: () => h(Field, { name }),
  }), {
    global: { provide: {
      [FORMS_CONFIG]: { app: 'kongManager', apiBaseUrl: '/kong-manager' },
    } },
  })

  const description = screen.getByCss('.ff-label-tooltip-info p')
  await expect.element(description).toHaveStyle({ margin: '0px' })
  await expect.element(description.getByCss('strong')).toHaveTextContent('Details')
  await expect.element(description.getByCss('em')).toHaveTextContent('here')
  await expect.element(description.getByCss('em')).not.toHaveAttribute('onclick')
})
