import { ref, shallowRef } from 'vue'
import MeteringAndBillingForm from './MeteringAndBillingForm.vue'
import { FORMS_CONFIG } from '../../const'
import { FEATURE_FLAGS } from '../../../../constants'
import { PLUGIN_FORM_FIELD_ERRORS } from '../../field-errors'
import type { FieldError, FormSchema } from '@kong-ui-public/freeform'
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

const mountForm = (options: {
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
}) => {
  const {
    isEditing = false, model = {}, geoApiServerUrl, app = 'konnect', fieldErrors,
    advancedSchema = true, clusterProxySchema = true, celEditor = false, dataPlaneVersions, gatewayVersion,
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

  cy.mount(MeteringAndBillingForm, {
    props: {
      schema: createSchema({ advanced: advancedSchema, clusterProxy: clusterProxySchema }),
      model,
      isEditing,
      pluginName: 'metering-and-billing',
      onFormChange: cy.spy().as('onFormChange'),
    },
    global: {
      provide: {
        [FORMS_CONFIG]: formsConfig,
        [FEATURE_FLAGS.KM_PLUGINS_CEL_EXPRESSION_EDITOR]: celEditor,
        ...(fieldErrors ? { [PLUGIN_FORM_FIELD_ERRORS]: fieldErrors } : {}),
      },
    },
  })
}

describe('MeteringAndBillingForm - schema defaults', () => {
  it('populates schema defaults alongside ingest_endpoint for new Konnect plugin', () => {
    mountForm({ geoApiServerUrl: 'https://us.api.konghq.com' })

    cy.getTestId('ff-config.ingest_endpoint').should('have.value', 'https://us.api.konghq.com/v3/openmeter/events')
    cy.getTestId('ff-config.meter_api_requests').should('be.checked')
    cy.getTestId('ff-config.ssl_verify').should('be.checked')
    cy.getTestId('ff-config.use_cluster_proxy').should('not.be.checked')
    cy.getTestId('ff-config.timeout').should('have.value', '10000')
    cy.getTestId('ff-config.keepalive').should('have.value', '60000')
  })

  it('populates schema defaults for new Kong Manager plugin', () => {
    mountForm({ app: 'kongManager' })

    cy.getTestId('ff-config.meter_api_requests').should('be.checked')
    cy.getTestId('ff-config.ssl_verify').should('be.checked')
    cy.getTestId('ff-config.use_cluster_proxy').should('not.be.checked')
    cy.getTestId('ff-config.timeout').should('have.value', '10000')
    cy.getTestId('ff-config.keepalive').should('have.value', '60000')
  })
})

describe('MeteringAndBillingForm - use_cluster_proxy', () => {
  it('renders the field when the schema has use_cluster_proxy', () => {
    mountForm({})

    cy.getTestId('ff-config.use_cluster_proxy').should('exist').and('not.be.checked')
  })

  it('does not render the field, or an error alert, when the schema has no use_cluster_proxy', () => {
    mountForm({ clusterProxySchema: false })

    cy.getTestId('ff-config.ssl_verify').should('exist')
    cy.getTestId('ff-config.use_cluster_proxy').should('not.exist')
    cy.get('.k-alert').should('not.exist')
  })
})

describe('MeteringAndBillingForm - ingest_endpoint prefill', () => {
  it('prefills with region-based URL when geoApiServerUrl is available', () => {
    mountForm({ geoApiServerUrl: 'https://us.api.konghq.com' })

    cy.getTestId('ff-config.ingest_endpoint').should('have.value', 'https://us.api.konghq.com/v3/openmeter/events')
  })

  it('prefills with {{region}} placeholder when geoApiServerUrl is not available', () => {
    mountForm({})

    cy.getTestId('ff-config.ingest_endpoint').should('have.value', 'https://{{region}}.api.konghq.com/v3/openmeter/events')
  })

  it('does not overwrite an existing ingest_endpoint in create mode', () => {
    mountForm({
      model: { config: { ingest_endpoint: 'https://custom.example.com/events' } },
      geoApiServerUrl: 'https://us.api.konghq.com',
    })

    cy.getTestId('ff-config.ingest_endpoint').should('have.value', 'https://custom.example.com/events')
  })

  it('does not overwrite an existing ingest_endpoint in edit mode', () => {
    mountForm({
      isEditing: true,
      model: { config: { ingest_endpoint: 'https://custom.example.com/events' } },
      geoApiServerUrl: 'https://us.api.konghq.com',
    })

    cy.getTestId('ff-config.ingest_endpoint').should('have.value', 'https://custom.example.com/events')
  })

  it('does not prefill ingest_endpoint in Kong Manager', () => {
    mountForm({ app: 'kongManager' })

    cy.getTestId('ff-config.ingest_endpoint').should('have.value', '')
  })
})

describe('MeteringAndBillingForm - allow_status_codes', () => {
  it('renders existing status code ranges in edit mode', () => {
    mountForm({
      isEditing: true,
      model: { config: { allow_status_codes: ['200-299', '400-499'] } },
    })

    cy.getTestId('ff-config.allow_status_codes.0').should('have.value', '200-299')
    cy.getTestId('ff-config.allow_status_codes.1').should('have.value', '400-499')
  })

  it('writes each added range back as an array item', () => {
    mountForm({})

    cy.getTestId('ff-add-item-btn-config.allow_status_codes').click()
    cy.getTestId('ff-config.allow_status_codes.0').type('200-299')
    cy.getTestId('ff-add-item-btn-config.allow_status_codes').click()
    cy.getTestId('ff-config.allow_status_codes.1').type('500-599')

    cy.get('@onFormChange').its('lastCall.args.0').should((payload: any) => {
      expect(payload.config.allow_status_codes).to.deep.equal(['200-299', '500-599'])
    })
  })
})

describe('MeteringAndBillingForm - collapsible sections', () => {
  it('opens a collapsed section to reveal a field with an error', () => {
    const errors = ref<FieldError[]>([])
    mountForm({ fieldErrors: { enabled: ref(true), errors, schema: shallowRef() } })

    cy.contains('.ff-collapsible-section', 'Connection').find('.ff-collapsible-section-toggle-btn').click()
    cy.getTestId('ff-config.ingest_endpoint').should('not.be.visible')

    // The error summary reveals the first error as it shows up
    cy.then(() => {
      errors.value = [{ path: 'config.ingest_endpoint', message: 'invalid URL' }]
    })
    cy.getTestId('ff-config.ingest_endpoint').should('be.visible').and('have.focus')
  })
})

describe('MeteringAndBillingForm - record errors', () => {
  /** The errors of the record at `path` show above its fields, which keep their row */
  const expectErrorsAboveRow = (path: string, message: string) => {
    cy.get(`[data-testid="ff-field-errors-${path}"]`).should('be.visible').and('contain.text', message).then(($errors) => {
      cy.get(`[data-testid="ff-object-${path}"] .ff-object-field-as-child`).first().children().then(($fields) => {
        const errors = $errors[0].getBoundingClientRect()
        const first = $fields[0].getBoundingClientRect()
        const second = $fields[1].getBoundingClientRect()
        expect(first.top, 'the fields below the errors').to.be.at.least(errors.bottom)
        expect(second.top, 'the first two fields on one row').to.equal(first.top)
        expect(second.left, 'the second field right of the first').to.be.greaterThan(first.left)
      })
    })
  }

  it('shows the errors of the queue above its fields', () => {
    const errors = ref<FieldError[]>([])
    mountForm({ fieldErrors: { enabled: ref(true), errors, schema: shallowRef() } })

    // The error summary reveals the error as it shows up, which opens the advanced fields
    cy.then(() => {
      errors.value = [{ path: 'config.queue', message: 'queue error' }]
    })
    expectErrorsAboveRow('config.queue', 'queue error')
  })

  it('shows the errors of an attribute above its fields', () => {
    mountForm({
      model: { config: { attributes: [{ look_up_value_in: 'header', event_property_name: 'region' }] } },
      fieldErrors: { enabled: ref(true), errors: ref([{ path: 'config.attributes.0', message: 'attribute error' }]), schema: shallowRef() },
    })

    expectErrorsAboveRow('config.attributes.0', 'attribute error')
  })
})

describe('MeteringAndBillingForm - subject', () => {
  const MODE = 'ff-config.subject.look_up_value_in'
  const pickMode = (value: string) => {
    cy.getTestId(MODE).click()
    cy.getTestId('ff-enum-config.subject.look_up_value_in-items').findTestId(`select-item-${value}`).click()
  }
  const lastFormChange = () => cy.get('@onFormChange').its('lastCall.args.0')

  describe('the advanced option', () => {
    it('is offered next to the lookups when the schema has subject_advanced', () => {
      mountForm({})

      cy.getTestId(MODE).click()
      cy.getTestId('ff-enum-config.subject.look_up_value_in-items').within(() => {
        cy.getTestId('select-item-consumer').should('exist')
        cy.getTestId('select-item-header').should('exist')
        cy.getTestId('select-item-__advanced').should('contain.text', 'Advanced expression')
      })
    })

    it('is not offered when the schema has no subject_advanced', () => {
      mountForm({ advancedSchema: false })

      cy.getTestId(MODE).click()
      cy.getTestId('ff-enum-config.subject.look_up_value_in-items').within(() => {
        cy.getTestId('select-item-header').should('exist')
        cy.getTestId('select-item-__advanced').should('not.exist')
      })
    })

    it('shows the field name only for a lookup by header or query', () => {
      mountForm({})

      cy.getTestId('ff-config.subject.field').should('not.exist')
      pickMode('header')
      cy.getTestId('ff-config.subject.field').should('be.visible')
      pickMode('uri_captures')
      cy.getTestId('ff-config.subject.field').should('not.exist')
    })
  })

  describe('switching modes', () => {
    it('hides the lookups and shows the expression and the fallback subject', () => {
      mountForm({})
      pickMode('header')
      cy.getTestId('ff-config.subject.field').type('x-customer-id')

      pickMode('__advanced')

      cy.getTestId('ff-config.subject.field').should('not.exist')
      cy.getTestId('ff-expressions.subject_advanced').should('be.visible')
      cy.getTestId('ff-config.subject_advanced').should('be.visible').and('have.value', 'unattributed')
      // The fallback has no collapsed expression editor of its own
      cy.getTestId('ff-expression-config.subject_advanced').should('not.exist')
      cy.getTestId(MODE).should('have.value', 'Advanced expression')
    })

    it('resets the basic subject to its default while the expression is on', () => {
      mountForm({})
      pickMode('header')
      cy.getTestId('ff-config.subject.field').type('x-customer-id')

      pickMode('__advanced')

      lastFormChange().should((payload: any) => {
        // Its hidden fields are still validated by the Gateway, so none may be left half-filled
        expect(payload.config.subject.look_up_value_in).to.equal('consumer')
        expect(payload.config.subject.field ?? null).to.equal(null)
        expect(payload.config.subject_advanced).to.equal('unattributed')
      })
    })

    it('restores the basic subject and clears both halves of the expression when switching back', () => {
      mountForm({})
      pickMode('header')
      cy.getTestId('ff-config.subject.field').type('x-customer-id')
      pickMode('__advanced')
      cy.getTestId('ff-expressions.subject_advanced').type('consumer.username')
      cy.getTestId('ff-config.subject_advanced').clear()
      cy.getTestId('ff-config.subject_advanced').type('billing-fallback')

      pickMode('header')

      cy.getTestId('ff-expressions.subject_advanced').should('not.exist')
      cy.getTestId('ff-config.subject.field').should('have.value', 'x-customer-id')
      lastFormChange().should((payload: any) => {
        expect(payload.config.subject).to.deep.include({ look_up_value_in: 'header', field: 'x-customer-id' })
        expect(payload.config.subject_advanced ?? null).to.equal(null)
        expect(payload.expressions?.subject_advanced ?? null).to.equal(null)
      })
    })
  })

  describe('editing a saved plugin', () => {
    it('opens in advanced mode when it has a subject_advanced', () => {
      mountForm({
        isEditing: true,
        model: {
          config: { subject_advanced: 'acme-fallback', subject: { look_up_value_in: 'consumer' } },
          expressions: { subject_advanced: 'http.headers.x_tenant_id' },
        },
      })

      cy.getTestId(MODE).should('have.value', 'Advanced expression')
      cy.getTestId('ff-config.subject_advanced').should('have.value', 'acme-fallback')
      cy.getTestId('ff-expressions.subject_advanced').should('be.visible')
      cy.getTestId('ff-config.subject.field').should('not.exist')
    })

    it('opens in basic mode without one, keeping the saved lookup', () => {
      mountForm({
        isEditing: true,
        model: { config: { subject: { look_up_value_in: 'header', field: 'x-customer-id' } } },
      })

      cy.getTestId(MODE).should('have.value', 'header')
      cy.getTestId('ff-config.subject.field').should('have.value', 'x-customer-id')
      cy.getTestId('ff-expressions.subject_advanced').should('not.exist')
    })

    it('stays in basic mode on a schema without subject_advanced', () => {
      mountForm({
        advancedSchema: false,
        isEditing: true,
        model: { config: { subject_advanced: 'acme-fallback', subject: { look_up_value_in: 'consumer' } } },
      })

      cy.getTestId(MODE).should('not.have.value', 'Advanced expression')
      cy.getTestId('ff-config.subject_advanced').should('not.exist')
    })
  })

  describe('payload', () => {
    it('puts the expression at the root, beside config, not under it', () => {
      mountForm({ celEditor: false })
      pickMode('__advanced')

      cy.getTestId('ff-expressions.subject_advanced').type('consumer.username')
      cy.getTestId('ff-config.subject_advanced').clear()
      cy.getTestId('ff-config.subject_advanced').type('billing-fallback')

      lastFormChange().should((payload: any) => {
        expect(payload.config.subject_advanced).to.equal('billing-fallback')
        expect(payload.expressions.subject_advanced).to.equal('consumer.username')
        expect(payload.config).to.not.have.property('expressions')
        expect(payload.config).to.not.have.property('subject_advanced_expression')
      })
    })

    it('submits a fallback subject on its own, with no expression', () => {
      mountForm({})
      pickMode('__advanced')

      lastFormChange().should((payload: any) => {
        expect(payload.config.subject_advanced).to.equal('unattributed')
        expect(payload.expressions?.subject_advanced ?? null).to.equal(null)
      })
    })

    it('marks the fallback subject required, and flags it when an expression has none', () => {
      mountForm({})
      pickMode('__advanced')

      // The expression is optional: only the fallback is marked
      cy.getTestId('ff-config.subject_advanced').closest('.k-input').find('.required, [class*="required"]').should('exist')
      cy.getTestId('ff-expressions.subject_advanced').closest('.cel-input, .k-input').find('.required').should('not.exist')

      cy.getTestId('ff-expressions.subject_advanced').type('consumer.username')
      cy.getTestId('ff-config.subject_advanced').clear()
      cy.contains('Enter a fallback subject').should('be.visible')
    })
  })

  describe('examples', () => {
    it('replaces the expression with an example', () => {
      mountForm({})
      pickMode('__advanced')
      cy.getTestId('ff-expressions.subject_advanced').type('route.name')

      cy.getTestId('ff-mb-subject-examples').contains('button', 'Tenant header, else consumer').click()

      lastFormChange().its('expressions.subject_advanced')
        .should('equal', 'http.headers.x_tenant_id != null ? http.headers.x_tenant_id : consumer.username')
      cy.getTestId('ff-expressions.subject_advanced').should('have.value', 'http.headers.x_tenant_id != null ? http.headers.x_tenant_id : consumer.username')
    })

    // Kong Identity principals are a Konnect concept, so an example built on
    // `principal.*` would be dead wording in Kong Manager. Nothing here is
    // host-specific, so no example needs a host of its own.
    it('offers no example that only applies to one host', () => {
      mountForm({})
      pickMode('__advanced')

      cy.getTestId('ff-mb-subject-examples').should('not.contain.text', 'Konnect principal')
    })
  })

  describe('the CEL editor feature', () => {
    it('edits the expression in the CEL editor when it is on', () => {
      mountForm({ celEditor: true })
      pickMode('__advanced')

      cy.get('.cel-input').should('have.length', 1)
      cy.getTestId('ff-expressions.subject_advanced').should('have.class', 'cel-input')
    })

    it('degrades the expression to a plain string input when it is off', () => {
      mountForm({ celEditor: false })
      pickMode('__advanced')

      cy.get('.cel-input').should('not.exist')
      cy.getTestId('ff-expressions.subject_advanced').should('be.visible').and('not.have.class', 'cel-input')
        .type('consumer.username')
      lastFormChange().its('expressions.subject_advanced').should('equal', 'consumer.username')
    })

    it('does the same in Kong Manager, where the setting is its own', () => {
      mountForm({ app: 'kongManager', celEditor: false })
      pickMode('__advanced')

      cy.get('.cel-input').should('not.exist')
      cy.getTestId('ff-expressions.subject_advanced').should('be.visible')
    })
  })

  describe('data plane version warning', () => {
    const WARNING = 'ff-mb-subject-dp-version-alert'

    it('warns when a data plane is on 3.16', () => {
      mountForm({ dataPlaneVersions: ['3.16'] })
      pickMode('__advanced')

      cy.getTestId(WARNING).should('be.visible').and('contain.text', 'Needs data plane 3.17 or later')
    })

    it('warns when any one of several data planes is older', () => {
      mountForm({ dataPlaneVersions: ['3.17.0.0', '3.15.1.0'] })
      pickMode('__advanced')

      cy.getTestId(WARNING).should('be.visible')
    })

    it('does not warn when every data plane is on 3.17', () => {
      mountForm({ dataPlaneVersions: ['3.17', '3.17.0.1'] })
      pickMode('__advanced')

      cy.getTestId('ff-config.subject_advanced').should('be.visible')
      cy.getTestId(WARNING).should('not.exist')
    })

    it('does not warn without a known data plane', () => {
      mountForm({})
      pickMode('__advanced')

      cy.getTestId('ff-config.subject_advanced').should('be.visible')
      cy.getTestId(WARNING).should('not.exist')
    })

    it('warns in Kong Manager on a Gateway older than 3.17', () => {
      mountForm({ app: 'kongManager', gatewayVersion: '3.16.0.0' })
      pickMode('__advanced')

      cy.getTestId(WARNING).should('be.visible')
    })

    it('does not warn in Kong Manager on 3.17', () => {
      mountForm({ app: 'kongManager', gatewayVersion: '3.17.0.0' })
      pickMode('__advanced')

      cy.getTestId('ff-config.subject_advanced').should('be.visible')
      cy.getTestId(WARNING).should('not.exist')
    })
  })
})
