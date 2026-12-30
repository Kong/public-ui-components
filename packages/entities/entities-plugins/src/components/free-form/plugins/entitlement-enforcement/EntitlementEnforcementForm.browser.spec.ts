import { describe, expect, it, vi } from 'vitest'
import { closest, mockRequest, renderComponent, waitForRequests } from '@test-utils/browser'
import { page } from 'vitest/browser'
import { ref, shallowRef } from 'vue'
import EntitlementEnforcementForm from './EntitlementEnforcementForm.vue'
import { FORMS_CONFIG } from '../../const'
import { PLUGIN_FORM_FIELD_ERRORS } from '../../field-errors/context'
import type { FieldError, FormConfig } from '@kong-ui-public/freeform'
import entitlementEnforcementSchema from '../../../../../fixtures/schemas/entitlement-enforcement'

const mountForm = async (options: {
  isEditing?: boolean
  model?: Record<string, any>
  geoApiServerUrl?: string
  app?: 'konnect' | 'kongManager'
  metering?: { featuresEndpoint?: string, canListFeatures?: boolean, canCreateFeature?: boolean }
  /** The errors of a failed save, shown on the fields and in the error summary */
  fieldErrors?: FieldError[]
  formConfig?: FormConfig
}) => {
  const { isEditing = false, model = {}, geoApiServerUrl, app = 'konnect', metering, fieldErrors, formConfig } = options

  const formsConfig = app === 'konnect'
    ? { app: 'konnect' as const, apiBaseUrl: '/us/kong-api', controlPlaneId: '123', ...(geoApiServerUrl ? { geoApiServerUrl } : {}), ...(metering ? { metering } : {}) }
    : { app: 'kongManager' as const, apiBaseUrl: '/kong-manager', ...(metering ? { metering } : {}) }

  const onFormChange = vi.fn()
  const onCreateEntity = vi.fn()

  const screen = await renderComponent(EntitlementEnforcementForm as any, {
    props: {
      schema: entitlementEnforcementSchema,
      model,
      isEditing,
      pluginName: 'entitlement-enforcement',
      onFormChange,
      formConfig,
      'onClick:create-entity': onCreateEntity,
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

  return { screen, onFormChange, onCreateEntity }
}

describe('EntitlementEnforcementForm - multi-section layout', () => {
  it('renders the configuration section as step 2', async () => {
    const { screen } = await mountForm({})

    await expect.element(screen.getByTestId('form-section-configuration')).toBeInTheDocument()
  })

  it('renders the entitlement enforcement section as step 3', async () => {
    const { screen } = await mountForm({})

    await expect.element(screen.getByTestId('form-section-entitlement-enforcement')).toBeInTheDocument()
  })

  it('renders General Info as step 4 (2 + 2 configSections)', async () => {
    const { screen } = await mountForm({})

    // General Info block is always rendered; step 4 means the step text is "4"
    await expect.element(screen.getByTestId('form-section-general-info')).toBeInTheDocument()
    await expect.element(screen.getByTestId('form-section-general-info')).toHaveTextContent('4')
  })
})

describe('EntitlementEnforcementForm - field errors', () => {
  it('shows the errors on the card radios and links to them', async () => {
    const errors: FieldError[] = [
      { path: 'config.fail_policy', message: 'expected one of: allow, block' },
      { path: 'config.deny_unknown_customers', message: 'expected a boolean' },
    ]
    const { screen } = await mountForm({ fieldErrors: errors })

    await expect.element(screen.getByTestId('ff-field-errors-config.fail_policy')).toHaveTextContent('expected one of: allow, block')
    for (const error of errors) {
      await expect.element(screen.getByTestId(`ff-error-summary-item-${error.path}`).getByCss('.ff-error-summary-link')).toBeInTheDocument()
    }

    // The advanced settings open to show the field
    await screen.getByTestId('ff-error-summary-item-config.deny_unknown_customers').getByCss('.ff-error-summary-link').click()
    const fieldErrors = screen.getByTestId('ff-field-errors-config.deny_unknown_customers')
    await expect.element(fieldErrors).toBeVisible()
    await expect.element(fieldErrors).toHaveTextContent('expected a boolean')
    const parent = page.elementLocator(fieldErrors.element().parentElement!)
    await expect.element(parent.getByCss('input').first()).toHaveFocus()
  })

  it('shows the errors of the customer record on a row of their own, above its fields', async () => {
    const { screen } = await mountForm({
      model: { config: { customer: { look_up_value_in: 'header' } } },
      fieldErrors: [{ path: 'config.customer', message: 'failed conditional validation given value of field \'look_up_value_in\'' }],
    })

    await expect.element(screen.getByTestId('ff-field-errors-config.customer')).toHaveTextContent('failed conditional validation')
    const errorsEl = screen.getByTestId('ff-field-errors-config.customer')
    await expect.element(errorsEl).toBeInTheDocument()
    const lookUpEl = await closest(screen.getByTestId('ff-config.customer.look_up_value_in'), '.ff-object-field-as-child > *')
    const fieldEl = await closest(screen.getByTestId('ff-config.customer.field'), '.ff-object-field-as-child > *')
    const errors = errorsEl.element().getBoundingClientRect()
    const lookUp = lookUpEl.element().getBoundingClientRect()
    const field = fieldEl.element().getBoundingClientRect()
    expect(lookUp.top, 'the fields below the errors').toBeGreaterThanOrEqual(errors.bottom)
    expect(field.top, 'the fields on one row').toBe(lookUp.top)
    expect(field.left, 'field right of look_up_value_in').toBeGreaterThan(lookUp.left)
  })
})

describe('EntitlementEnforcementForm - response mapping', () => {
  it('renders code values, editable http_status and message inputs for each response code', async () => {
    const { screen } = await mountForm({})

    await screen.getByTestId('ff-entitlement-enforcement-advanced-settings').click()
    // check all 5 response code values
    await expect.element(screen.getByTestId('ff-response-mapping-code-NO_CREDIT_AVAILABLE')).toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-response-mapping-code-USAGE_LIMIT_REACHED')).toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-response-mapping-code-FEATURE_UNAVAILABLE')).toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-response-mapping-code-FEATURE_NOT_FOUND')).toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-response-mapping-code-CUSTOMER_NOT_FOUND')).toBeInTheDocument()

    await expect.element(screen.getByTestId('ff-config.response_codes.NO_CREDIT_AVAILABLE.http_status')).toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-config.response_codes.USAGE_LIMIT_REACHED.http_status')).toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-config.response_codes.FEATURE_UNAVAILABLE.http_status')).toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-config.response_codes.FEATURE_NOT_FOUND.http_status')).toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-config.response_codes.CUSTOMER_NOT_FOUND.http_status')).toBeInTheDocument()


    await expect.element(screen.getByTestId('ff-config.response_codes.NO_CREDIT_AVAILABLE.message')).toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-config.response_codes.USAGE_LIMIT_REACHED.message')).toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-config.response_codes.FEATURE_UNAVAILABLE.message')).toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-config.response_codes.FEATURE_NOT_FOUND.message')).toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-config.response_codes.CUSTOMER_NOT_FOUND.message')).toBeInTheDocument()
  })
})

describe('EntitlementEnforcementForm - customer field visibility', () => {
  it('shows config.customer.field when look_up_value_in is header', async () => {
    const { screen } = await mountForm({
      model: { config: { customer: { look_up_value_in: 'header', field: 'x-customer-id' } } },
    })

    await expect.element(screen.getByTestId('ff-config.customer.field')).toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-config.customer.field')).toBeVisible()
  })

  it('shows config.customer.field when look_up_value_in is query', async () => {
    const { screen } = await mountForm({
      model: { config: { customer: { look_up_value_in: 'query', field: 'customer_id' } } },
    })

    await expect.element(screen.getByTestId('ff-config.customer.field')).toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-config.customer.field')).toBeVisible()
  })

  it('hides config.customer.field when look_up_value_in is consumer', async () => {
    const { screen } = await mountForm({
      model: { config: { customer: { look_up_value_in: 'consumer' } } },
    })

    await expect.element(screen.getByTestId('ff-config.customer.field')).not.toBeVisible()
  })

  it('hides config.customer.field when look_up_value_in is application', async () => {
    const { screen } = await mountForm({
      model: { config: { customer: { look_up_value_in: 'application' } } },
    })

    await expect.element(screen.getByTestId('ff-config.customer.field')).not.toBeVisible()
  })
})

describe('EntitlementEnforcementForm - feature select', () => {
  const featuresEndpoint = '/us/kong-api/v3/openmeter/features'

  it('lists features from the configured metering endpoint, showing key and name', async () => {
    const features = await mockRequest({
      method: 'get',
      url: featuresEndpoint,
      status: 200,
      body: {
        data: [
          { key: 'api_calls', name: 'API calls' },
          { key: 'active_users', name: 'Active users' },
        ],
      },
    })

    const { screen } = await mountForm({ metering: { featuresEndpoint } })

    await waitForRequests(features)

    // Open the select and assert the option renders both key (title) and name (description)
    await screen.getByTestId('ff-config.feature.key').click()
    const item = screen.getByTestId('ff-enum-config.feature.key-items').getByTestId('select-item-api_calls')
    await expect.element(item).toHaveTextContent('api_calls')
    await expect.element(item).toHaveTextContent('API calls')
  })

  it('disables the feature select and shows an alert when the user cannot list features', async () => {
    // Should not query the endpoint at all when the user can't list features
    const featuresRequest = await mockRequest({ method: 'get', url: featuresEndpoint })

    const { screen } = await mountForm({ metering: { featuresEndpoint, canListFeatures: false } })

    await expect.element(screen.getByTestId('ff-feature-unavailable')).toBeVisible()
    // EnumField's testid is `ff-${path}` (see EnumField.vue); when disabled it resolves to the input itself
    await expect.element(screen.getByTestId('ff-config.feature.key')).toBeDisabled()
    expect(featuresRequest).toHaveLength(0)
  })

  it('shows the create-feature action and emits click:create-entity when the user can create features', async () => {
    const features = await mockRequest({
      method: 'get',
      url: featuresEndpoint,
      status: 200,
      body: { data: [{ key: 'api_calls', name: 'API calls' }] },
    })

    // canCreateFeature omitted → action shown
    const { screen, onCreateEntity } = await mountForm({ metering: { featuresEndpoint } })

    await waitForRequests(features)

    await screen.getByTestId('ff-config.feature.key').click()
    await expect.element(screen.getByTestId('ff-feature-create-action')).toBeVisible()
    await screen.getByTestId('ff-feature-create-action').click()
    await expect.poll(() => onCreateEntity).toHaveBeenCalledExactlyOnceWith({ type: 'feature' })
  })

  it('hides the create-feature action when the user cannot create features', async () => {
    const features = await mockRequest({
      method: 'get',
      url: featuresEndpoint,
      status: 200,
      body: { data: [{ key: 'api_calls', name: 'API calls' }] },
    })

    const { screen } = await mountForm({ metering: { featuresEndpoint, canCreateFeature: false } })

    await waitForRequests(features)

    await screen.getByTestId('ff-config.feature.key').click()
    await expect.element(screen.getByTestId('ff-feature-create-action')).not.toBeInTheDocument()
  })
})

describe('EntitlementEnforcementForm - Kong Manager', () => {
  it('shows an unavailable notice and does not render the config form', async () => {
    const { screen } = await mountForm({ app: 'kongManager' })

    await expect.element(screen.getByTestId('ff-entitlement-enforcement-unavailable')).toBeVisible()
    await expect.element(screen.getByTestId('form-section-configuration')).not.toBeInTheDocument()
    await expect.element(screen.getByTestId('form-section-entitlement-enforcement')).not.toBeInTheDocument()
  })
})

describe('EntitlementEnforcementForm - entitlement_access_endpoint prefill', () => {
  it('prefills entitlement_access_endpoint with regional URL for new Konnect plugin', async () => {
    const { screen } = await mountForm({ geoApiServerUrl: 'https://us.api.konghq.com' })

    await expect.element(screen.getByTestId('ff-config.entitlement_access_endpoint')).toHaveValue('https://us.api.konghq.com/v3/openmeter/entitlement-access/query')
  })

  it('uses the {{region}} placeholder when geoApiServerUrl is not available', async () => {
    const { screen } = await mountForm({})

    await expect.element(screen.getByTestId('ff-config.entitlement_access_endpoint')).toHaveValue('https://{{region}}.api.konghq.com/v3/openmeter/entitlement-access/query')
  })
})

describe('EntitlementEnforcementForm - host formConfig', () => {
  it('applies the host transformLabel', async () => {
    const { screen } = await mountForm({ formConfig: { transformLabel: (label) => `host:${label}` } })

    await expect.element(screen.getByTestId('ff-label-config.entitlement_access_endpoint')).toHaveTextContent('host:')
  })

  it('runs the host prepareFormData and still prefills the endpoint', async () => {
    const { screen, onFormChange } = await mountForm({
      geoApiServerUrl: 'https://us.api.konghq.com',
      formConfig: { prepareFormData: (data: any) => ({ ...data, name: 'from-host' }) },
    })

    await expect.element(screen.getByTestId('ff-config.entitlement_access_endpoint')).toHaveValue('https://us.api.konghq.com/v3/openmeter/entitlement-access/query')
    await vi.waitFor(() => expect(onFormChange.mock.lastCall?.[0]?.name).toBe('from-host'))
  })

  it('does not crash on a relative geoApiServerUrl', async () => {
    const { screen } = await mountForm({ geoApiServerUrl: '/us/kong-api' })

    await expect.element(screen.getByTestId('ff-config.entitlement_access_endpoint')).toHaveValue('https://{{region}}.api.konghq.com/v3/openmeter/entitlement-access/query')
  })
})
