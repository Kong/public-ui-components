import { describe, expect, it, vi } from 'vitest'
import { closest, renderComponent } from '@test-utils/browser'
import { ref, shallowRef } from 'vue'
import MeteringAndBillingForm from './MeteringAndBillingForm.vue'
import { FORMS_CONFIG } from '../../const'
import { FEATURE_FLAGS } from '../../../../constants'
import { PLUGIN_FORM_FIELD_ERRORS } from '../../field-errors'
import type { FieldError, FormConfig, FormSchema } from '@kong-ui-public/freeform'
import type { PluginFormFieldErrors } from '../../field-errors'

const createSchema = ({ advanced = true, clusterProxy = true }: { advanced?: boolean, clusterProxy?: boolean } = {}): FormSchema => ({
  type: 'record',
  fields: [{
    config: {
      type: 'record',
      required: true,
      fields: [
        { ingest_endpoint: { type: 'string' } },
        { api_token: { type: 'string' } },
        { meter_api_requests: { type: 'boolean', default: true } },
        { meter_ai_token_usage: { type: 'boolean', default: false } },
        { ssl_verify: { type: 'boolean', default: true } },
        ...(clusterProxy ? [{ use_cluster_proxy: { type: 'boolean', default: false } }] : []),
        { timeout: { type: 'integer', default: 10000 } },
        { keepalive: { type: 'integer', default: 60000 } },
        { allow_status_codes: { type: 'array', elements: { type: 'string' } } },
        {
          subject: {
            type: 'record',
            fields: [
              { look_up_value_in: { type: 'string', default: 'consumer', one_of: ['consumer', 'header', 'query', 'uri_captures', 'shared_variables', 'route_tags'] } },
              { field: { type: 'string' } },
            ],
          },
        },
        ...(advanced ? [{ subject_advanced: { type: 'string', required: false, len_min: 1, len_max: 256, expressible: true } }] : []),
        {
          queue: {
            type: 'record',
            fields: [
              { max_coalescing_delay: { type: 'number' } },
              { initial_retry_delay: { type: 'number' } },
              { max_retry_delay: { type: 'number' } },
              { max_retry_time: { type: 'number' } },
            ],
          },
        },
        { attributes: { type: 'array', elements: { type: 'record', fields: [{ look_up_value_in: { type: 'string' } }, { event_property_name: { type: 'string' } }] } } },
      ],
    },
  }, ...(advanced
    ? [{
      expressions: {
        type: 'record',
        required: false,
        fields: [{ subject_advanced: { type: 'string', expressible_kong_type: 'string', len_max: 1024, len_min: 0 } }],
      },
    }]
    : [])],
} as FormSchema)

const mountForm = async (options: {
  isEditing?: boolean
  model?: Record<string, any>
  geoApiServerUrl?: string
  app?: 'konnect' | 'kongManager'
  fieldErrors?: PluginFormFieldErrors
  /** Whether the schema carries `subject_advanced` and its `expressions` twin, as a Gateway that has the field does */
  advancedSchema?: boolean
  /** Whether the schema carries `use_cluster_proxy`, as a Gateway that has the field does */
  clusterProxySchema?: boolean
  /** The CEL editor feature (a Konnect flag, or Kong Manager's own setting) */
  celEditor?: boolean
  dataPlaneVersions?: string[]
  gatewayVersion?: string
  formConfig?: FormConfig
}) => {
  const {
    isEditing = false, model = {}, geoApiServerUrl, app = 'konnect', fieldErrors,
    advancedSchema = true, clusterProxySchema = true, celEditor = false, dataPlaneVersions, gatewayVersion, formConfig,
  } = options

  const formsConfig = app === 'konnect'
    ? {
      app: 'konnect' as const,
      apiBaseUrl: '/us/kong-api',
      controlPlaneId: '123',
      ...(geoApiServerUrl ? { geoApiServerUrl } : {}),
      ...(dataPlaneVersions ? { dataPlaneVersions } : {}),
    }
    : {
      app: 'kongManager' as const,
      apiBaseUrl: '/kong-manager',
      enableCelEditor: celEditor,
      ...(gatewayVersion ? { gatewayInfo: { edition: 'enterprise', version: gatewayVersion } } : {}),
    }

  const onFormChange = vi.fn()

  const screen = await renderComponent(MeteringAndBillingForm, {
    props: {
      schema: createSchema({ advanced: advancedSchema, clusterProxy: clusterProxySchema }),
      model,
      isEditing,
      pluginName: 'metering-and-billing',
      onFormChange,
      formConfig,
    },
    global: {
      provide: {
        [FORMS_CONFIG]: formsConfig,
        [FEATURE_FLAGS.KM_PLUGINS_CEL_EXPRESSION_EDITOR]: celEditor,
        ...(fieldErrors ? { [PLUGIN_FORM_FIELD_ERRORS]: fieldErrors } : {}),
      },
    },
  })

  /** The payload of the last `form-change` event */
  const lastFormChange = () => onFormChange.mock.lastCall?.[0]

  return { screen, lastFormChange }
}

type Screen = Awaited<ReturnType<typeof mountForm>>['screen']

describe('MeteringAndBillingForm - schema defaults', () => {
  it('populates schema defaults alongside ingest_endpoint for new Konnect plugin', async () => {
    const { screen } = await mountForm({ geoApiServerUrl: 'https://us.api.konghq.com' })

    await expect.element(screen.getByTestId('ff-config.ingest_endpoint')).toHaveValue('https://us.api.konghq.com/v3/openmeter/events')
    await expect.element(screen.getByTestId('ff-config.meter_api_requests')).toBeChecked()
    await expect.element(screen.getByTestId('ff-config.ssl_verify')).toBeChecked()
    await expect.element(screen.getByTestId('ff-config.use_cluster_proxy')).not.toBeChecked()
    await expect.element(screen.getByTestId('ff-config.timeout')).toHaveValue(10000)
    await expect.element(screen.getByTestId('ff-config.keepalive')).toHaveValue(60000)
  })

  it('populates schema defaults for new Kong Manager plugin', async () => {
    const { screen } = await mountForm({ app: 'kongManager' })

    await expect.element(screen.getByTestId('ff-config.meter_api_requests')).toBeChecked()
    await expect.element(screen.getByTestId('ff-config.ssl_verify')).toBeChecked()
    await expect.element(screen.getByTestId('ff-config.use_cluster_proxy')).not.toBeChecked()
    await expect.element(screen.getByTestId('ff-config.timeout')).toHaveValue(10000)
    await expect.element(screen.getByTestId('ff-config.keepalive')).toHaveValue(60000)
  })
})

describe('MeteringAndBillingForm - use_cluster_proxy', () => {
  it('renders the field when the schema has use_cluster_proxy', async () => {
    const { screen } = await mountForm({})

    await expect.element(screen.getByTestId('ff-config.use_cluster_proxy')).toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-config.use_cluster_proxy')).not.toBeChecked()
  })

  it('does not render the field, or an error alert, when the schema has no use_cluster_proxy', async () => {
    const { screen } = await mountForm({ clusterProxySchema: false })

    await expect.element(screen.getByTestId('ff-config.ssl_verify')).toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-config.use_cluster_proxy')).not.toBeInTheDocument()
    await expect.element(screen.getByCss('.k-alert')).not.toBeInTheDocument()
  })
})

describe('MeteringAndBillingForm - ingest_endpoint prefill', () => {
  it('prefills with region-based URL when geoApiServerUrl is available', async () => {
    const { screen } = await mountForm({ geoApiServerUrl: 'https://us.api.konghq.com' })

    await expect.element(screen.getByTestId('ff-config.ingest_endpoint')).toHaveValue('https://us.api.konghq.com/v3/openmeter/events')
  })

  it('prefills with {{region}} placeholder when geoApiServerUrl is not available', async () => {
    const { screen } = await mountForm({})

    await expect.element(screen.getByTestId('ff-config.ingest_endpoint')).toHaveValue('https://{{region}}.api.konghq.com/v3/openmeter/events')
  })

  it('does not overwrite an existing ingest_endpoint in create mode', async () => {
    const { screen } = await mountForm({
      model: { config: { ingest_endpoint: 'https://custom.example.com/events' } },
      geoApiServerUrl: 'https://us.api.konghq.com',
    })

    await expect.element(screen.getByTestId('ff-config.ingest_endpoint')).toHaveValue('https://custom.example.com/events')
  })

  it('does not overwrite an existing ingest_endpoint in edit mode', async () => {
    const { screen } = await mountForm({
      isEditing: true,
      model: { config: { ingest_endpoint: 'https://custom.example.com/events' } },
      geoApiServerUrl: 'https://us.api.konghq.com',
    })

    await expect.element(screen.getByTestId('ff-config.ingest_endpoint')).toHaveValue('https://custom.example.com/events')
  })

  it('does not prefill ingest_endpoint in Kong Manager', async () => {
    const { screen } = await mountForm({ app: 'kongManager' })

    await expect.element(screen.getByTestId('ff-config.ingest_endpoint')).toHaveValue('')
  })
})

describe('MeteringAndBillingForm - allow_status_codes', () => {
  it('renders existing status code ranges in edit mode', async () => {
    const { screen } = await mountForm({
      isEditing: true,
      model: { config: { allow_status_codes: ['200-299', '400-499'] } },
    })

    await expect.element(screen.getByTestId('ff-config.allow_status_codes.0')).toHaveValue('200-299')
    await expect.element(screen.getByTestId('ff-config.allow_status_codes.1')).toHaveValue('400-499')
  })

  it('writes each added range back as an array item', async () => {
    const { screen, lastFormChange } = await mountForm({})

    await screen.getByTestId('ff-add-item-btn-config.allow_status_codes').click()
    await screen.getByTestId('ff-config.allow_status_codes.0').fill('200-299')
    await screen.getByTestId('ff-add-item-btn-config.allow_status_codes').click()
    await screen.getByTestId('ff-config.allow_status_codes.1').fill('500-599')

    await expect.poll(() => lastFormChange()?.config.allow_status_codes).toEqual(['200-299', '500-599'])
  })
})

describe('MeteringAndBillingForm - collapsible sections', () => {
  it('opens a collapsed section to reveal a field with an error', async () => {
    const errors = ref<FieldError[]>([])
    const { screen } = await mountForm({ fieldErrors: { enabled: ref(true), errors, schema: shallowRef() } })

    await screen.getByCss('.ff-collapsible-section').filter({ hasText: 'Connection' }).first().getByCss('.ff-collapsible-section-toggle-btn').click()
    await expect.element(screen.getByTestId('ff-config.ingest_endpoint')).not.toBeVisible()

    // The error summary reveals the first error as it shows up
    errors.value = [{ path: 'config.ingest_endpoint', message: 'invalid URL' }]
    await expect.element(screen.getByTestId('ff-config.ingest_endpoint')).toBeVisible()
    await expect.element(screen.getByTestId('ff-config.ingest_endpoint')).toHaveFocus()
  })
})

describe('MeteringAndBillingForm - record errors', () => {
  /** The errors of the record at `path` show above its fields, which keep their row */
  const expectErrorsAboveRow = async (screen: Screen, path: string, message: string) => {
    const errorsLocator = screen.getByTestId(`ff-field-errors-${path}`)
    await expect.element(errorsLocator).toBeVisible()
    await expect.element(errorsLocator).toHaveTextContent(message)
    const row = screen.getByCss(`[data-testid="ff-object-${path}"] .ff-object-field-as-child`).first()
    await expect.element(row).toBeInTheDocument()
    await expect.poll(() => row.element().children.length).toBeGreaterThanOrEqual(2)

    const fields = row.element().children
    const errors = errorsLocator.element().getBoundingClientRect()
    const first = fields[0].getBoundingClientRect()
    const second = fields[1].getBoundingClientRect()
    expect(first.top, 'the fields below the errors').toBeGreaterThanOrEqual(errors.bottom)
    expect(second.top, 'the first two fields on one row').toBe(first.top)
    expect(second.left, 'the second field right of the first').toBeGreaterThan(first.left)
  }

  it('shows the errors of the queue above its fields', async () => {
    const errors = ref<FieldError[]>([])
    const { screen } = await mountForm({ fieldErrors: { enabled: ref(true), errors, schema: shallowRef() } })

    // The error summary reveals the error as it shows up, which opens the advanced fields
    errors.value = [{ path: 'config.queue', message: 'queue error' }]
    await expectErrorsAboveRow(screen, 'config.queue', 'queue error')
  })

  it('shows the errors of an attribute above its fields', async () => {
    const { screen } = await mountForm({
      model: { config: { attributes: [{ look_up_value_in: 'header', event_property_name: 'region' }] } },
      fieldErrors: { enabled: ref(true), errors: ref([{ path: 'config.attributes.0', message: 'attribute error' }]), schema: shallowRef() },
    })

    await expectErrorsAboveRow(screen, 'config.attributes.0', 'attribute error')
  })
})

describe('MeteringAndBillingForm - subject', () => {
  const MODE = 'ff-config.subject.look_up_value_in'
  const pickMode = async (screen: Screen, value: string) => {
    await screen.getByTestId(MODE).click()
    await screen.getByTestId('ff-enum-config.subject.look_up_value_in-items').getByTestId(`select-item-${value}`).click()
  }

  describe('the advanced option', () => {
    it('is offered next to the lookups when the schema has subject_advanced', async () => {
      const { screen } = await mountForm({})

      await screen.getByTestId(MODE).click()
      const items = screen.getByTestId('ff-enum-config.subject.look_up_value_in-items')
      await expect.element(items.getByTestId('select-item-consumer')).toBeInTheDocument()
      await expect.element(items.getByTestId('select-item-header')).toBeInTheDocument()
      await expect.element(items.getByTestId('select-item-__advanced')).toHaveTextContent('Advanced expression')
    })

    it('is not offered when the schema has no subject_advanced', async () => {
      const { screen } = await mountForm({ advancedSchema: false })

      await screen.getByTestId(MODE).click()
      const items = screen.getByTestId('ff-enum-config.subject.look_up_value_in-items')
      await expect.element(items.getByTestId('select-item-header')).toBeInTheDocument()
      await expect.element(items.getByTestId('select-item-__advanced')).not.toBeInTheDocument()
    })

    it('shows the field name only for a lookup by header or query', async () => {
      const { screen } = await mountForm({})

      await expect.element(screen.getByTestId('ff-config.subject.field')).not.toBeInTheDocument()
      await pickMode(screen, 'header')
      await expect.element(screen.getByTestId('ff-config.subject.field')).toBeVisible()
      await pickMode(screen, 'uri_captures')
      await expect.element(screen.getByTestId('ff-config.subject.field')).not.toBeInTheDocument()
    })
  })

  describe('switching modes', () => {
    it('hides the lookups and shows the expression and the fallback subject', async () => {
      const { screen } = await mountForm({})
      await pickMode(screen, 'header')
      await screen.getByTestId('ff-config.subject.field').fill('x-customer-id')

      await pickMode(screen, '__advanced')

      await expect.element(screen.getByTestId('ff-config.subject.field')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-expressions.subject_advanced')).toBeVisible()
      await expect.element(screen.getByTestId('ff-config.subject_advanced')).toBeVisible()
      await expect.element(screen.getByTestId('ff-config.subject_advanced')).toHaveValue('unattributed')
      // The fallback has no collapsed expression editor of its own
      await expect.element(screen.getByTestId('ff-expression-config.subject_advanced')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId(MODE)).toHaveValue('Advanced expression')
    })

    it('resets the basic subject to its default while the expression is on', async () => {
      const { screen, lastFormChange } = await mountForm({})
      await pickMode(screen, 'header')
      await screen.getByTestId('ff-config.subject.field').fill('x-customer-id')

      await pickMode(screen, '__advanced')

      // Its hidden fields are still validated by the Gateway, so none may be left half-filled
      await expect.poll(() => lastFormChange()?.config.subject.look_up_value_in).toBe('consumer')
      await expect.poll(() => lastFormChange()?.config.subject.field ?? null).toBe(null)
      await expect.poll(() => lastFormChange()?.config.subject_advanced).toBe('unattributed')
    })

    it('restores the basic subject and clears both halves of the expression when switching back', async () => {
      const { screen, lastFormChange } = await mountForm({})
      await pickMode(screen, 'header')
      await screen.getByTestId('ff-config.subject.field').fill('x-customer-id')
      await pickMode(screen, '__advanced')
      await screen.getByTestId('ff-expressions.subject_advanced').fill('consumer.username')
      await screen.getByTestId('ff-config.subject_advanced').clear()
      await screen.getByTestId('ff-config.subject_advanced').fill('billing-fallback')

      await pickMode(screen, 'header')

      await expect.element(screen.getByTestId('ff-expressions.subject_advanced')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-config.subject.field')).toHaveValue('x-customer-id')
      await expect.poll(() => lastFormChange()?.config.subject).toMatchObject({ look_up_value_in: 'header', field: 'x-customer-id' })
      await expect.poll(() => lastFormChange()?.config.subject_advanced ?? null).toBe(null)
      await expect.poll(() => lastFormChange()?.expressions?.subject_advanced ?? null).toBe(null)
    })
  })

  describe('editing a saved plugin', () => {
    it('opens in advanced mode when it has a subject_advanced', async () => {
      const { screen } = await mountForm({
        isEditing: true,
        model: {
          config: { subject_advanced: 'acme-fallback', subject: { look_up_value_in: 'consumer' } },
          expressions: { subject_advanced: 'http.headers.x_tenant_id' },
        },
      })

      await expect.element(screen.getByTestId(MODE)).toHaveValue('Advanced expression')
      await expect.element(screen.getByTestId('ff-config.subject_advanced')).toHaveValue('acme-fallback')
      await expect.element(screen.getByTestId('ff-expressions.subject_advanced')).toBeVisible()
      await expect.element(screen.getByTestId('ff-config.subject.field')).not.toBeInTheDocument()
    })

    it('opens in basic mode without one, keeping the saved lookup', async () => {
      const { screen } = await mountForm({
        isEditing: true,
        model: { config: { subject: { look_up_value_in: 'header', field: 'x-customer-id' } } },
      })

      await expect.element(screen.getByTestId(MODE)).toHaveValue('header')
      await expect.element(screen.getByTestId('ff-config.subject.field')).toHaveValue('x-customer-id')
      await expect.element(screen.getByTestId('ff-expressions.subject_advanced')).not.toBeInTheDocument()
    })

    it('stays in basic mode on a schema without subject_advanced', async () => {
      const { screen } = await mountForm({
        advancedSchema: false,
        isEditing: true,
        model: { config: { subject_advanced: 'acme-fallback', subject: { look_up_value_in: 'consumer' } } },
      })

      await expect.element(screen.getByTestId(MODE)).not.toHaveValue('Advanced expression')
      await expect.element(screen.getByTestId('ff-config.subject_advanced')).not.toBeInTheDocument()
    })
  })

  describe('payload', () => {
    it('puts the expression at the root, beside config, not under it', async () => {
      const { screen, lastFormChange } = await mountForm({ celEditor: false })
      await pickMode(screen, '__advanced')

      await screen.getByTestId('ff-expressions.subject_advanced').fill('consumer.username')
      await screen.getByTestId('ff-config.subject_advanced').clear()
      await screen.getByTestId('ff-config.subject_advanced').fill('billing-fallback')

      await expect.poll(() => lastFormChange()?.config.subject_advanced).toBe('billing-fallback')
      await expect.poll(() => lastFormChange()?.expressions.subject_advanced).toBe('consumer.username')
      await expect.poll(() => lastFormChange()?.config).not.toHaveProperty('expressions')
      await expect.poll(() => lastFormChange()?.config).not.toHaveProperty('subject_advanced_expression')
    })

    it('submits a fallback subject on its own, with no expression', async () => {
      const { screen, lastFormChange } = await mountForm({})
      await pickMode(screen, '__advanced')

      await expect.poll(() => lastFormChange()?.config.subject_advanced).toBe('unattributed')
      await expect.poll(() => lastFormChange()?.expressions?.subject_advanced ?? null).toBe(null)
    })

    it('marks the fallback subject required, and flags it when an expression has none', async () => {
      const { screen } = await mountForm({})
      await pickMode(screen, '__advanced')

      // The expression is optional: only the fallback is marked
      const fallbackInput = await closest(screen.getByTestId('ff-config.subject_advanced'), '.k-input')
      await expect.element(fallbackInput.getByCss('.required, [class*="required"]').first()).toBeInTheDocument()
      const expressionInput = await closest(screen.getByTestId('ff-expressions.subject_advanced'), '.cel-input, .k-input')
      await expect.element(expressionInput.getByCss('.required')).not.toBeInTheDocument()

      await screen.getByTestId('ff-expressions.subject_advanced').fill('consumer.username')
      await screen.getByTestId('ff-config.subject_advanced').clear()
      await expect.element(screen.getByText('Enter a fallback subject')).toBeVisible()
    })
  })

  describe('examples', () => {
    it('replaces the expression with an example', async () => {
      const { screen, lastFormChange } = await mountForm({})
      await pickMode(screen, '__advanced')
      await screen.getByTestId('ff-expressions.subject_advanced').fill('route.name')

      await screen.getByTestId('ff-mb-subject-examples').getByCss('button').filter({ hasText: 'Tenant header, else consumer' }).click()

      await expect.poll(() => lastFormChange()?.expressions.subject_advanced)
        .toBe('http.headers.x_tenant_id != null ? http.headers.x_tenant_id : consumer.username')
      await expect.element(screen.getByTestId('ff-expressions.subject_advanced')).toHaveValue('http.headers.x_tenant_id != null ? http.headers.x_tenant_id : consumer.username')
    })

    // Kong Identity principals are a Konnect concept, so an example built on
    // `principal.*` would be dead wording in Kong Manager. Nothing here is
    // host-specific, so no example needs a host of its own.
    it('offers no example that only applies to one host', async () => {
      const { screen } = await mountForm({})
      await pickMode(screen, '__advanced')

      await expect.element(screen.getByTestId('ff-mb-subject-examples')).not.toHaveTextContent('Konnect principal')
    })
  })

  describe('the CEL editor feature', () => {
    it('edits the expression in the CEL editor when it is on', async () => {
      const { screen } = await mountForm({ celEditor: true })
      await pickMode(screen, '__advanced')

      await expect.poll(() => screen.getByCss('.cel-input').elements()).toHaveLength(1)
      await expect.element(screen.getByTestId('ff-expressions.subject_advanced')).toHaveClass('cel-input')
    })

    it('degrades the expression to a plain string input when it is off', async () => {
      const { screen, lastFormChange } = await mountForm({ celEditor: false })
      await pickMode(screen, '__advanced')

      await expect.element(screen.getByCss('.cel-input')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-expressions.subject_advanced')).toBeVisible()
      await expect.element(screen.getByTestId('ff-expressions.subject_advanced')).not.toHaveClass('cel-input')
      await screen.getByTestId('ff-expressions.subject_advanced').fill('consumer.username')
      await expect.poll(() => lastFormChange()?.expressions.subject_advanced).toBe('consumer.username')
    })

    it('does the same in Kong Manager, where the setting is its own', async () => {
      const { screen } = await mountForm({ app: 'kongManager', celEditor: false })
      await pickMode(screen, '__advanced')

      await expect.element(screen.getByCss('.cel-input')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-expressions.subject_advanced')).toBeVisible()
    })
  })

  describe('data plane version warning', () => {
    const WARNING = 'ff-mb-subject-dp-version-alert'

    it('warns when a data plane is on 3.16', async () => {
      const { screen } = await mountForm({ dataPlaneVersions: ['3.16'] })
      await pickMode(screen, '__advanced')

      await expect.element(screen.getByTestId(WARNING)).toBeVisible()
      await expect.element(screen.getByTestId(WARNING)).toHaveTextContent('Needs data plane 3.17 or later')
    })

    it('warns when any one of several data planes is older', async () => {
      const { screen } = await mountForm({ dataPlaneVersions: ['3.17.0.0', '3.15.1.0'] })
      await pickMode(screen, '__advanced')

      await expect.element(screen.getByTestId(WARNING)).toBeVisible()
    })

    it('does not warn when every data plane is on 3.17', async () => {
      const { screen } = await mountForm({ dataPlaneVersions: ['3.17', '3.17.0.1'] })
      await pickMode(screen, '__advanced')

      await expect.element(screen.getByTestId('ff-config.subject_advanced')).toBeVisible()
      await expect.element(screen.getByTestId(WARNING)).not.toBeInTheDocument()
    })

    it('does not warn without a known data plane', async () => {
      const { screen } = await mountForm({})
      await pickMode(screen, '__advanced')

      await expect.element(screen.getByTestId('ff-config.subject_advanced')).toBeVisible()
      await expect.element(screen.getByTestId(WARNING)).not.toBeInTheDocument()
    })

    it('warns in Kong Manager on a Gateway older than 3.17', async () => {
      const { screen } = await mountForm({ app: 'kongManager', gatewayVersion: '3.16.0.0' })
      await pickMode(screen, '__advanced')

      await expect.element(screen.getByTestId(WARNING)).toBeVisible()
    })

    it('does not warn in Kong Manager on 3.17', async () => {
      const { screen } = await mountForm({ app: 'kongManager', gatewayVersion: '3.17.0.0' })
      await pickMode(screen, '__advanced')

      await expect.element(screen.getByTestId('ff-config.subject_advanced')).toBeVisible()
      await expect.element(screen.getByTestId(WARNING)).not.toBeInTheDocument()
    })
  })
})

describe('MeteringAndBillingForm - host formConfig', () => {
  it('runs the host prepareFormData and still prefills ingest_endpoint', async () => {
    const { screen, lastFormChange } = await mountForm({
      geoApiServerUrl: 'https://us.api.konghq.com',
      formConfig: { prepareFormData: (data: any) => ({ ...data, name: 'from-host' }) },
    })

    await expect.element(screen.getByTestId('ff-config.ingest_endpoint')).toHaveValue('https://us.api.konghq.com/v3/openmeter/events')
    await vi.waitFor(() => expect(lastFormChange()?.name).toBe('from-host'))
  })

  it('does not crash on a relative geoApiServerUrl', async () => {
    const { screen } = await mountForm({ geoApiServerUrl: '/us/kong-api' })

    await expect.element(screen.getByTestId('ff-config.ingest_endpoint')).toHaveValue('https://{{region}}.api.konghq.com/v3/openmeter/events')
  })
})
