import { ref, shallowRef } from 'vue'
import EntitlementEnforcementForm from './EntitlementEnforcementForm.vue'
import { FORMS_CONFIG } from '../../const'
import { PLUGIN_FORM_FIELD_ERRORS } from '../../field-errors/context'
import type { FieldError } from '@kong-ui-public/freeform'
import entitlementEnforcementSchema from '../../../../../fixtures/schemas/entitlement-enforcement'

const mountForm = (options: {
  isEditing?: boolean
  model?: Record<string, any>
  geoApiServerUrl?: string
  app?: 'konnect' | 'kongManager'
  metering?: { featuresEndpoint?: string, canListFeatures?: boolean, canCreateFeature?: boolean }
  /** The errors of a failed save, shown on the fields and in the error summary */
  fieldErrors?: FieldError[]
}) => {
  const { isEditing = false, model = {}, geoApiServerUrl, app = 'konnect', metering, fieldErrors } = options

  const formsConfig = app === 'konnect'
    ? { app: 'konnect' as const, apiBaseUrl: '/us/kong-api', controlPlaneId: '123', ...(geoApiServerUrl ? { geoApiServerUrl } : {}), ...(metering ? { metering } : {}) }
    : { app: 'kongManager' as const, apiBaseUrl: '/kong-manager', ...(metering ? { metering } : {}) }

  cy.mount(EntitlementEnforcementForm as any, {
    props: {
      schema: entitlementEnforcementSchema,
      model,
      isEditing,
      pluginName: 'entitlement-enforcement',
      onFormChange: cy.spy().as('onFormChange'),
      'onClick:create-entity': cy.spy().as('onCreateEntity'),
    },
    global: {
      provide: {
        [FORMS_CONFIG]: formsConfig,
        ...(fieldErrors
          ? { [PLUGIN_FORM_FIELD_ERRORS as symbol]: { enabled: ref(true), errors: ref(fieldErrors), schema: shallowRef() } }
          : {}),
      },
    },
  })
}

describe('EntitlementEnforcementForm - multi-section layout', () => {
  it('renders the configuration section as step 2', () => {
    mountForm({})

    cy.getTestId('form-section-configuration').should('exist')
  })

  it('renders the entitlement enforcement section as step 3', () => {
    mountForm({})

    cy.getTestId('form-section-entitlement-enforcement').should('exist')
  })

  it('renders General Info as step 4 (2 + 2 configSections)', () => {
    mountForm({})

    // General Info block is always rendered; step 4 means the step text is "4"
    cy.getTestId('form-section-general-info').should('exist')
    cy.getTestId('form-section-general-info').contains('4')
  })
})

describe('EntitlementEnforcementForm - field errors', () => {
  it('shows the errors on the card radios and links to them', () => {
    const errors: FieldError[] = [
      { path: 'config.fail_policy', message: 'expected one of: allow, block' },
      { path: 'config.deny_unknown_customers', message: 'expected a boolean' },
    ]
    mountForm({ fieldErrors: errors })

    cy.getTestId('ff-field-errors-config.fail_policy').should('contain.text', 'expected one of: allow, block')
    for (const error of errors) {
      cy.getTestId(`ff-error-summary-item-${error.path}`).find('.ff-error-summary-link').should('exist')
    }

    // The advanced settings open to show the field
    cy.getTestId('ff-error-summary-item-config.deny_unknown_customers').find('.ff-error-summary-link').click()
    cy.getTestId('ff-field-errors-config.deny_unknown_customers')
      .should('be.visible')
      .and('contain.text', 'expected a boolean')
      .parent()
      .find('input')
      .first()
      .should('have.focus')
  })

  it('shows the errors of the customer record on a row of their own, above its fields', () => {
    mountForm({
      model: { config: { customer: { look_up_value_in: 'header' } } },
      fieldErrors: [{ path: 'config.customer', message: 'failed conditional validation given value of field \'look_up_value_in\'' }],
    })

    cy.getTestId('ff-field-errors-config.customer').should('contain.text', 'failed conditional validation')
    cy.get('[data-testid="ff-field-errors-config.customer"]').then(($errors) => {
      cy.getTestId('ff-config.customer.look_up_value_in').closest('.ff-object-field-as-child > *').then(($lookUp) => {
        cy.getTestId('ff-config.customer.field').closest('.ff-object-field-as-child > *').then(($field) => {
          const errors = $errors[0].getBoundingClientRect()
          const lookUp = $lookUp[0].getBoundingClientRect()
          const field = $field[0].getBoundingClientRect()
          expect(lookUp.top, 'the fields below the errors').to.be.at.least(errors.bottom)
          expect(field.top, 'the fields on one row').to.equal(lookUp.top)
          expect(field.left, 'field right of look_up_value_in').to.be.greaterThan(lookUp.left)
        })
      })
    })
  })
})

describe('EntitlementEnforcementForm - response mapping', () => {
  it('renders code values, editable http_status and message inputs for each response code', () => {
    mountForm({})

    cy.getTestId('ff-entitlement-enforcement-advanced-settings').click()
    // check all 5 response code values
    cy.getTestId('ff-response-mapping-code-NO_CREDIT_AVAILABLE').should('exist')
    cy.getTestId('ff-response-mapping-code-USAGE_LIMIT_REACHED').should('exist')
    cy.getTestId('ff-response-mapping-code-FEATURE_UNAVAILABLE').should('exist')
    cy.getTestId('ff-response-mapping-code-FEATURE_NOT_FOUND').should('exist')
    cy.getTestId('ff-response-mapping-code-CUSTOMER_NOT_FOUND').should('exist')

    cy.getTestId('ff-config.response_codes.NO_CREDIT_AVAILABLE.http_status').should('exist')
    cy.getTestId('ff-config.response_codes.USAGE_LIMIT_REACHED.http_status').should('exist')
    cy.getTestId('ff-config.response_codes.FEATURE_UNAVAILABLE.http_status').should('exist')
    cy.getTestId('ff-config.response_codes.FEATURE_NOT_FOUND.http_status').should('exist')
    cy.getTestId('ff-config.response_codes.CUSTOMER_NOT_FOUND.http_status').should('exist')


    cy.getTestId('ff-config.response_codes.NO_CREDIT_AVAILABLE.message').should('exist')
    cy.getTestId('ff-config.response_codes.USAGE_LIMIT_REACHED.message').should('exist')
    cy.getTestId('ff-config.response_codes.FEATURE_UNAVAILABLE.message').should('exist')
    cy.getTestId('ff-config.response_codes.FEATURE_NOT_FOUND.message').should('exist')
    cy.getTestId('ff-config.response_codes.CUSTOMER_NOT_FOUND.message').should('exist')
  })
})

describe('EntitlementEnforcementForm - customer field visibility', () => {
  it('shows config.customer.field when look_up_value_in is header', () => {
    mountForm({
      model: { config: { customer: { look_up_value_in: 'header', field: 'x-customer-id' } } },
    })

    cy.getTestId('ff-config.customer.field').should('exist').and('be.visible')
  })

  it('shows config.customer.field when look_up_value_in is query', () => {
    mountForm({
      model: { config: { customer: { look_up_value_in: 'query', field: 'customer_id' } } },
    })

    cy.getTestId('ff-config.customer.field').should('exist').and('be.visible')
  })

  it('hides config.customer.field when look_up_value_in is consumer', () => {
    mountForm({
      model: { config: { customer: { look_up_value_in: 'consumer' } } },
    })

    cy.getTestId('ff-config.customer.field').should('not.be.visible')
  })

  it('hides config.customer.field when look_up_value_in is application', () => {
    mountForm({
      model: { config: { customer: { look_up_value_in: 'application' } } },
    })

    cy.getTestId('ff-config.customer.field').should('not.be.visible')
  })
})

describe('EntitlementEnforcementForm - feature select', () => {
  const featuresEndpoint = '/us/kong-api/v3/openmeter/features'

  it('lists features from the configured metering endpoint, showing key and name', () => {
    cy.intercept('GET', featuresEndpoint, {
      statusCode: 200,
      body: {
        data: [
          { key: 'api_calls', name: 'API calls' },
          { key: 'active_users', name: 'Active users' },
        ],
      },
    }).as('features')

    mountForm({ metering: { featuresEndpoint } })

    cy.wait('@features')

    // Open the select and assert the option renders both key (title) and name (description)
    cy.get('[data-testid="ff-config.feature.key"]').click()
    cy.get('[data-testid="ff-enum-config.feature.key-items"]')
      .find('[data-testid="select-item-api_calls"]')
      .should('contain.text', 'api_calls')
      .and('contain.text', 'API calls')
  })

  it('disables the feature select and shows an alert when the user cannot list features', () => {
    // Should not query the endpoint at all when the user can't list features
    cy.intercept('GET', featuresEndpoint, cy.spy().as('featuresRequest'))

    mountForm({ metering: { featuresEndpoint, canListFeatures: false } })

    cy.getTestId('ff-feature-unavailable').should('be.visible')
    // EnumField's testid is `ff-${path}` (see EnumField.vue); when disabled it resolves to the input itself
    cy.getTestId('ff-config.feature.key').should('be.disabled')
    cy.get('@featuresRequest').should('not.have.been.called')
  })

  it('shows the create-feature action and emits click:create-entity when the user can create features', () => {
    cy.intercept('GET', featuresEndpoint, {
      statusCode: 200,
      body: { data: [{ key: 'api_calls', name: 'API calls' }] },
    }).as('features')

    // canCreateFeature omitted → action shown
    mountForm({ metering: { featuresEndpoint } })

    cy.wait('@features')

    cy.get('[data-testid="ff-config.feature.key"]').click()
    cy.getTestId('ff-feature-create-action').should('be.visible').click()
    cy.get('@onCreateEntity').should('have.been.calledOnceWith', { type: 'feature' })
  })

  it('hides the create-feature action when the user cannot create features', () => {
    cy.intercept('GET', featuresEndpoint, {
      statusCode: 200,
      body: { data: [{ key: 'api_calls', name: 'API calls' }] },
    }).as('features')

    mountForm({ metering: { featuresEndpoint, canCreateFeature: false } })

    cy.wait('@features')

    cy.get('[data-testid="ff-config.feature.key"]').click()
    cy.getTestId('ff-feature-create-action').should('not.exist')
  })
})

describe('EntitlementEnforcementForm - Kong Manager', () => {
  it('shows an unavailable notice and does not render the config form', () => {
    mountForm({ app: 'kongManager' })

    cy.getTestId('ff-entitlement-enforcement-unavailable').should('be.visible')
    cy.getTestId('form-section-configuration').should('not.exist')
    cy.getTestId('form-section-entitlement-enforcement').should('not.exist')
  })
})

describe('EntitlementEnforcementForm - entitlement_access_endpoint prefill', () => {
  it('prefills entitlement_access_endpoint with regional URL for new Konnect plugin', () => {
    mountForm({ geoApiServerUrl: 'https://us.api.konghq.com' })

    cy.getTestId('ff-config.entitlement_access_endpoint').should('have.value', 'https://us.api.konghq.com/v3/openmeter/entitlement-access/query')
  })

  it('uses fallback us endpoint when geoApiServerUrl is not available', () => {
    mountForm({})

    cy.getTestId('ff-config.entitlement_access_endpoint').should('have.value', 'https://us.api.konghq.com/v3/openmeter/entitlement-access/query')
  })
})
