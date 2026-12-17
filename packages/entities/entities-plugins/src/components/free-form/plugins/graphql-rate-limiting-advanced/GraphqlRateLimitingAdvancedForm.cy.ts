import { getPluginConfig } from '../../plugin-registry'
import schema from '../../../../../fixtures/schemas/graphql-rate-limiting-advanced'

import type { FormSchema } from '@kong-ui-public/freeform'

// Lives in a folder because the plugin registry loads every `plugins/*.ts` as a plugin config
const { component, renderRules, fieldRenderers } = getPluginConfig('graphql-rate-limiting-advanced')!


// The expected values come from the plugin config, so the wording lives in one place
type Overrides = { help: string, labelAttributes?: { info: string } }

function expectOverrides(value: unknown): asserts value is Overrides {
  expect(value).to.have.property('help').that.is.a('string')
}

const overrides = (name: string) => {
  const props = fieldRenderers?.find(item => item.match === `config.${name}`)?.propsOverrides
  expectOverrides(props)
  return props
}

const URL_FIELDS = ['http_proxy', 'https_proxy']
const AUTHORIZATION_FIELDS = ['http_proxy_authorization', 'https_proxy_authorization']

describe('graphql-rate-limiting-advanced', () => {
  beforeEach(() => {
    cy.mount(component as any, {
      props: {
        schema: { type: 'record', ...schema } as unknown as FormSchema,
        model: { config: {} },
        isEditing: false,
        pluginName: 'graphql-rate-limiting-advanced',
        renderRules,
        fieldRenderers,
        onFormChange: cy.spy(),
      },
    })
  })


  it('shows the proxy fields with their help text', () => {
    for (const name of [...URL_FIELDS, ...AUTHORIZATION_FIELDS]) {
      cy.getTestId(`ff-config.${name}`).closest('.ff-string-field').find('.help-text')
        .should('have.text', overrides(name).help)
    }
  })

  it("replaces the authorization fields' tooltip", () => {
    for (const name of AUTHORIZATION_FIELDS) {
      const { labelAttributes } = overrides(name)
      expect(labelAttributes?.info).to.be.a('string')
      cy.getTestId(`ff-label-config.${name}`).find('.ff-label-tooltip-info')
        .should('have.text', labelAttributes!.info)
    }
  })

  // With no vault picker passed in, a referenceable field shows a warning in its place
  it('offers a vault lookup on the authorization fields only', () => {
    cy.getTestId('ff-config.http_proxy').should('exist')

    for (const name of AUTHORIZATION_FIELDS) {
      cy.getTestId(`ff-vault-secret-picker-warning-config.${name}`).should('exist')
    }
    for (const name of URL_FIELDS) {
      cy.getTestId(`ff-vault-secret-picker-warning-config.${name}`).should('not.exist')
    }
  })
})
