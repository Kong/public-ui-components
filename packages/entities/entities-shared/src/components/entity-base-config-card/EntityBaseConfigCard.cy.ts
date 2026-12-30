import { h, type App, type DefineComponent } from 'vue'
import { ENTITIES_FEATURE_FLAGS } from '../../constants'
import type {
  KonnectBaseEntityConfig,
  ConfigurationSchema,
  PluginConfigurationSchema,
} from '../../types'
import { ConfigurationSchemaSection, ConfigurationSchemaType, SupportedEntityType } from '../../types'
import { gatewayServiceRecord, pluginRecord, emptyKey, keyWithValue } from '../../../fixtures/mockData'
import useStringHelpers from '../../composables/useStringHelpers'
import EntityBaseConfigCard from './EntityBaseConfigCard.vue'

/** Cypress `mount` / `findComponent` overloads do not match vue-tsc’s script-setup SFC type */
const EntityBaseConfigCardMount = EntityBaseConfigCard as unknown as DefineComponent

const { convertKeyToTitle } = useStringHelpers()

const controlPlaneId = '1234-abcd-ilove-cats-too'
const entityId = '1234-cats-rule'
const config: KonnectBaseEntityConfig = {
  app: 'konnect',
  apiBaseUrl: '/us/kong-api', // `/{geo}/kong-api`, with leading slash and no trailing slash; Consuming app would pass in something like `https://us.api.konghq.com`
  // Set the root `.env.development.local` variable to a control plane your PAT can access
  controlPlaneId,
  entityId,
}
const fetchUrl = `/v2/control-planes/${config.controlPlaneId}/core-entities/services/{id}`
const pluginsFetchUrl = `/v2/control-planes/${config.controlPlaneId}/core-entities/plugins/{id}`
const pluginConfigKey = 'config'
const entityType = SupportedEntityType.Plugin

const customizedKey = 'ca_certificates'
const customTooltip = 'Custom tooltip'
const customLabel = 'CA Certificates'
const unconfiguredKey = 'client_certificate'
const untypedKey = 'extra'
const sensitiveKey = 'host'
const configSchema: ConfigurationSchema = {
  protocol: {
    section: ConfigurationSchemaSection.Basic,
  },
  [sensitiveKey]: {
    section: ConfigurationSchemaSection.Basic,
    type: ConfigurationSchemaType.Redacted,
  },
  path: {
    section: ConfigurationSchemaSection.Basic,
  },
  port: {
    section: ConfigurationSchemaSection.Basic,
  },
  retries: {
    order: 1,
    // this key MUST be in the advanced section for tests
    section: ConfigurationSchemaSection.Advanced,
  },
  connect_timeout: {
    order: 2,
    // this key MUST be in the advanced section for tests
    section: ConfigurationSchemaSection.Advanced,
  },
  write_timeout: {
    order: 3,
    // this key MUST be in the advanced section for tests
    section: ConfigurationSchemaSection.Advanced,
  },
  read_timeout: {
    order: 4,
    // this key MUST be in the advanced section for tests
    section: ConfigurationSchemaSection.Advanced,
  },
  [customizedKey]: {
    label: customLabel,
    tooltip: customTooltip,
    order: 6,
    section: ConfigurationSchemaSection.Advanced,
  },
  [untypedKey]: {
    order: 5,
  },
  [unconfiguredKey]: {
    // leave this object empty for tests!!
  },
  tls_verify: {
    order: 6,
    section: ConfigurationSchemaSection.Advanced,
  },
  tls_verify_depth: {
    hidden: true, // do not change this value
  },
}

const pluginConfigSchema: PluginConfigurationSchema = {
  account_email: {
    order: 1,
  },
  api_uri: {
    order: 2,
  },
  cert_type: {
    order: 3,
  },
}

describe('<EntityBaseConfigCard />', () => {
  const interceptFetch = (status = 200): void => {
    cy.intercept(
      {
        method: 'GET',
        url: `${config.apiBaseUrl}/v2/control-planes/${config.controlPlaneId}/core-entities/services/${entityId}`,
      },
      {
        statusCode: status,
        body: gatewayServiceRecord,
      },
    ).as('fetchRecord')
  }

  const interceptPluginFetch = (status = 200): void => {
    cy.intercept(
      {
        method: 'GET',
        url: `${config.apiBaseUrl}/v2/control-planes/${config.controlPlaneId}/core-entities/plugins/${entityId}`,
      },
      {
        statusCode: status,
        body: pluginRecord,
      },
    ).as('fetchPluginRecord')
  }

  describe('General', () => {
    it('hides title content when `hideTitle` prop is set', () => {
      interceptFetch()

      cy.mount(EntityBaseConfigCardMount, {
        props: {
          config,
          configSchema,
          entityType,
          fetchUrl,
          hideTitle: true,
        },
      })

      cy.getTestId('config-card-title').should('not.exist')
    })

    it('displays KSelect to choose Format', () => {
      interceptFetch()

      cy.mount(EntityBaseConfigCardMount, {
        props: {
          config,
          configSchema,
          entityType,
          fetchUrl,
        },
      })

      cy.getTestId('select-config-format').should('exist')
    })

    it('displays KCheckbox to show sensitive fields on structured view', () => {
      interceptFetch()

      cy.mount(EntityBaseConfigCardMount, {
        props: {
          config,
          configSchema,
          entityType,
          fetchUrl,
        },
      })

      cy.getTestId('sensitive-fields-checkbox').should('be.visible')
    })

    it('redacts/unredacts sensitive fields on structured view when KCheckbox is checked/unchecked', () => {
      interceptFetch()

      cy.mount(EntityBaseConfigCardMount, {
        props: {
          config,
          configSchema,
          entityType,
          fetchUrl,
        },
      })

      // redacted by default
      cy.getTestId(`${sensitiveKey}-copy-uuid-redacted`).should('contain.text', '*')
      cy.getTestId(`${sensitiveKey}-copy-uuid-redacted`).should('not.contain.text', gatewayServiceRecord.host)

      cy.getTestId('sensitive-fields-checkbox').click()
      // unredacted
      cy.getTestId(`${sensitiveKey}-copy-uuid-redacted`).should('contain.text', gatewayServiceRecord.host)
    })

    it('displays KCheckbox to show sensitive fields on non-structured view', () => {
      interceptFetch()

      cy.mount(EntityBaseConfigCardMount, {
        props: {
          config,
          configSchema,
          entityType,
          fetchUrl,
        },
      })

      cy.getTestId('select-config-format').should('be.visible')
      cy.getTestId('select-config-format').click()
      cy.getTestId('select-item-json').click()

      cy.getTestId('sensitive-fields-checkbox').should('be.visible')
    })

    it('redacts/unredacts sensitive fields when KCheckbox is checked/unchecked', () => {
      interceptFetch()

      cy.mount(EntityBaseConfigCardMount, {
        props: {
          config,
          configSchema,
          entityType,
          fetchUrl,
        },
      })

      cy.getTestId('select-config-format').should('be.visible')
      cy.getTestId('select-config-format').click()
      cy.getTestId('select-item-json').click()

      // redacted by default
      cy.get('#json-codeblock').findTestId('highlighted-code-block').should('contain.text', `"${sensitiveKey}": "********"`)
      cy.get('#json-codeblock').findTestId('highlighted-code-block').should('not.contain.text', gatewayServiceRecord.host)

      cy.getTestId('sensitive-fields-checkbox').should('be.visible')
      cy.getTestId('sensitive-fields-checkbox').click()
      // unredacted
      cy.get('#json-codeblock').findTestId('highlighted-code-block').should('contain.text', gatewayServiceRecord.host)
    })

    it('displays KButton with book icon when `configCardDoc` prop is set correctly', () => {
      interceptFetch()

      cy.mount(EntityBaseConfigCardMount, {
        props: {
          config,
          configSchema,
          entityType,
          fetchUrl,
          configCardDoc: 'www.test.com',
        },
      })

      cy.getTestId('book-icon').should('exist')
    })

    it('correctly displays common fields', () => {
      const commonFields = ['id', 'name', 'enabled', 'updated_at', 'created_at', 'tags']
      const commonLabels = ['ID', 'Name', 'Enabled', 'Last updated', 'Created', 'Tags']

      interceptFetch()

      cy.mount(EntityBaseConfigCardMount, {
        props: {
          config,
          configSchema,
          entityType,
          fetchUrl,
        },
      })

      commonFields.forEach((field: string, idx: number) => {
        // in basic section
        cy.get(`[data-testid="config-card-details-basic-props"] [data-testid="${field}-label"]`).should('exist')
        if (idx !== 5) {
          // displayed in correct order, with correct label
          cy.get('[data-testid="config-card-details-basic-props"] .config-card-details-row').eq(idx).should('contain.text', commonLabels[idx])
        } else {
          // displayed in correct order, with correct label
          cy.get('[data-testid="config-card-details-basic-props"] .config-card-details-row').last().should('contain.text', commonLabels[idx])
        }
      })

      // correct default types
      cy.getTestId(`${commonFields[0]}-copy-uuid`).should('be.visible')
      cy.getTestId(`${commonFields[2]}-badge-status`).should('be.visible')
      cy.getTestId(`${commonFields[3]}-date`).should('be.visible')
      cy.getTestId(`${commonFields[4]}-date`).should('be.visible')
      cy.getTestId(`${commonFields[5]}-badge-tags`).should('be.visible')
    })

    it('correctly applies the default values to properties without explicit configurations', () => {
      interceptFetch()

      cy.mount(EntityBaseConfigCardMount, {
        props: {
          config,
          configSchema,
          entityType,
          fetchUrl,
        },
      })

      // section defaults to Advanced (and hidden defaults to false)
      cy.get(`[data-testid="config-card-details-advanced-props"] [data-testid="${unconfiguredKey}-label"]`).should('exist')
      // title cases key for the label
      cy.getTestId(`${unconfiguredKey}-label`).should('contain.text', convertKeyToTitle(unconfiguredKey))
      // no tooltip
      cy.getTestId(`${unconfiguredKey}-label-tooltip`).should('not.exist')
      // type defaults to plain text
      cy.getTestId(`${unconfiguredKey}-json-code`).should('be.visible')

      // section defaults to Advanced (and hidden defaults to false)
      cy.get(`[data-testid="config-card-details-advanced-props"] [data-testid="${untypedKey}-label"]`).should('exist')
      // title cases key for the label
      cy.getTestId(`${untypedKey}-label`).should('contain.text', convertKeyToTitle(untypedKey))
      // no tooltip
      cy.getTestId(`${untypedKey}-label-tooltip`).should('not.exist')
      // type defaults to plain text
      cy.getTestId(`${untypedKey}-plain-text`).should('be.visible')
    })

    it('allows customizing label and label tooltip', () => {
      interceptFetch()

      cy.mount(EntityBaseConfigCardMount, {
        props: {
          config,
          configSchema,
          entityType,
          fetchUrl,
        },
      })

      cy.getTestId(`${customizedKey}-label`).should('be.visible')
      cy.getTestId(`${customizedKey}-label`).should('contain.text', customLabel)
      cy.getTestId(`${customizedKey}-label-tooltip`).should('exist')
      cy.getTestId(`${customizedKey}-label-tooltip`).should('contain.text', customTooltip)
    })

    it('does not display fields marked `hidden`', () => {
      interceptFetch()

      cy.mount(EntityBaseConfigCardMount, {
        props: {
          config,
          configSchema,
          entityType,
          fetchUrl,
        },
      })

      cy.get('[data-testid="tls_verify_depth-label"]').should('not.exist')
    })

    it('correctly displays data when `dataKey` prop is set', () => {
      const dataKey = 'data_key'
      const ignoredKey = 'ignored_key'

      cy.intercept(
        {
          method: 'GET',
          url: `${config.apiBaseUrl}/v2/control-planes/${config.controlPlaneId}/core-entities/services/${entityId}`,
        },
        {
          statusCode: 200,
          body: { [dataKey]: gatewayServiceRecord, [ignoredKey]: 'foobar' },
        },
      ).as('fetchRecord')

      cy.mount(EntityBaseConfigCardMount, {
        props: {
          config,
          configSchema,
          entityType,
          fetchUrl,
          dataKey,
        },
      })

      cy.wait('@fetchRecord')

      cy.getTestId('name-label').should('be.visible')
      cy.getTestId('name-property-value').should('be.visible').should('contain.text', gatewayServiceRecord.name)
      cy.getTestId(`${ignoredKey}-label`).should('not.exist')
      cy.getTestId(`${ignoredKey}-property-value`).should('not.exist')
    })

    it('displays a field that is not present in the response object when `forceShow` is true', () => {
      const undefinedKey = 'undefined_in_response_object_key'
      interceptFetch()

      cy.mount(EntityBaseConfigCardMount, {
        props: {
          config,
          configSchema: {
            ...configSchema,
            [undefinedKey]: { forceShow: true },
          },
          entityType,
          fetchUrl,
        },
      })

      cy.getTestId(`${undefinedKey}-label`).should('be.visible')
      cy.getTestId(`${undefinedKey}-property-value`).should('be.visible')
    })
  })

  describe('Section', () => {
    it('correctly breaks properties into sections', () => {
      interceptFetch()

      cy.mount(EntityBaseConfigCardMount, {
        props: {
          config,
          configSchema,
          entityType,
          fetchUrl,
        },
      })

      cy.get(`[data-testid="config-card-details-advanced-props"] [data-testid="${customizedKey}-label"]`).should('exist')
    })

    it('does not display sections with no properties', () => {
      interceptFetch()

      cy.mount(EntityBaseConfigCardMount, {
        props: {
          config,
          configSchema,
          entityType,
          fetchUrl,
        },
      })

      cy.get('[data-testid="config-card-details-plugin-props"]').should('not.exist')
    })
  })

  describe('Order', () => {
    it('sorts properties by `order`', () => {
      const expectedOrder = ['retries', 'connect_timeout', 'write_timeout', 'read_timeout']
      interceptFetch()

      cy.mount(EntityBaseConfigCardMount, {
        props: {
          config,
          configSchema,
          entityType,
          fetchUrl,
        },
      })

      expectedOrder.forEach((field: string, idx: number) => {
        cy.get(`[data-testid="config-card-details-advanced-props"] [data-testid="${field}-label"]`).should('exist')
        // displayed in correct order
        cy.get('[data-testid="config-card-details-advanced-props"] .config-card-details-row').eq(idx).should('contain.text', convertKeyToTitle(field))
      })
    })

    it('displays properties without an `order` at the end', () => {
      interceptFetch()

      cy.mount(EntityBaseConfigCardMount, {
        props: {
          config,
          configSchema,
          entityType,
          fetchUrl,
        },
      })

      cy.get(`[data-testid="config-card-details-advanced-props"] [data-testid="${unconfiguredKey}-label"]`).should('exist')
      // displayed last
      cy.get('[data-testid="config-card-details-advanced-props"] .config-card-details-row').last().should('contain.text', convertKeyToTitle(unconfiguredKey))
    })
  })

  describe('Plugin Configuration', () => {
    it('hides plugin section when no `pluginConfigKey` provided', () => {
      interceptPluginFetch()

      cy.mount(EntityBaseConfigCardMount, {
        props: {
          config,
          configSchema,
          entityType,
          fetchUrl: pluginsFetchUrl,
          pluginConfigSchema,
        },
      })

      cy.get('[data-testid="config-card-details-plugin-props"]').should('not.exist')
    })

    it('sorts properties by `order`', () => {
      const expectedOrder = ['account_email', 'api_uri', 'cert_type']
      interceptPluginFetch()

      cy.mount(EntityBaseConfigCardMount, {
        props: {
          config,
          configSchema,
          entityType,
          fetchUrl: pluginsFetchUrl,
          pluginConfigKey,
          pluginConfigSchema,
        },
      })

      expectedOrder.forEach((field: string, idx: number) => {
        cy.get(`[data-testid="config-card-details-plugin-props"] [data-testid="${field}-label"]`).should('exist')
        // displayed in correct order
        cy.get('[data-testid="config-card-details-plugin-props"] .config-card-details-row').eq(idx).should('contain.text', convertKeyToTitle(field))
      })
    })

    it('correctly handles properties without an `order`', () => {
      interceptPluginFetch()

      cy.mount(EntityBaseConfigCardMount, {
        props: {
          config,
          configSchema,
          entityType,
          fetchUrl: pluginsFetchUrl,
          pluginConfigKey,
          pluginConfigSchema,
        },
      })

      // displays fields with a value first
      cy.get(`[data-testid="config-card-details-plugin-props"] [data-testid="${keyWithValue}-label"]`).should('exist')
      cy.get('[data-testid="config-card-details-plugin-props"] .config-card-details-row').last().should('not.contain.text', convertKeyToTitle(keyWithValue))
      // field with no value displayed last
      cy.get(`[data-testid="config-card-details-plugin-props"] [data-testid="${emptyKey}-label"]`).should('exist')
      cy.get('[data-testid="config-card-details-plugin-props"] .config-card-details-row').last().should('contain.text', convertKeyToTitle(emptyKey))
    })
  })

  describe('State Management & Events', () => {
    it('handles when load is unsuccessful', () => {
      cy.intercept(
        {
          method: 'GET',
          url: `${config.apiBaseUrl}/v2/control-planes/${config.controlPlaneId}/core-entities/services/${entityId}`,
        },
        {
          statusCode: 500,
          body: {},
        },
      ).as('fetchRecordError')

      cy.mount(EntityBaseConfigCardMount, {
        props: {
          config,
          configSchema,
          entityType,
          fetchUrl,
        },
      })

      cy.wait('@fetchRecordError')

      cy.get('.config-card-code-block').should('not.exist')
      cy.getTestId('config-card-fetch-error').should('be.visible').then(() => {
        // emits @fetch:error
        cy.wrap(Cypress.vueWrapper.emitted('fetch:error')).should('have.length', 1)
      })
    })

    it('loading event should be emitted when EntityBaseConfigCard emits loading event', () => {
      interceptFetch()

      cy.mount(EntityBaseConfigCardMount, {
        props: {
          config,
          configSchema,
          entityType,
          fetchUrl,
          onLoading: cy.spy().as('onLoadingSpy'),
        },
      }).then(({ wrapper }) => wrapper)
        .as('vueWrapper')

      cy.get('@vueWrapper').then(wrapper => wrapper.findComponent(EntityBaseConfigCardMount)
        .vm.$emit('loading', true))

      cy.get('@onLoadingSpy').should('have.been.calledWith', true)
    })

    it('handles copy json click', () => {
      interceptFetch()

      cy.mount(EntityBaseConfigCardMount, {
        props: {
          config,
          configSchema,
          entityType,
          fetchUrl,
        },
      })

      cy.getTestId('select-config-format').click()
      cy.getTestId('select-item-json').click()

      cy.getTestId('code-block-copy-button-json-codeblock').should('be.visible')
      // eslint-disable-next-line cypress/unsafe-to-chain-command
      cy.getTestId('code-block-copy-button-json-endpoint-codeblock').click().then(() => {
        // emits copy event
        cy.wrap(Cypress.vueWrapper.emitted).should('have.length', 1)
      })
      // eslint-disable-next-line cypress/unsafe-to-chain-command
      cy.getTestId('code-block-copy-button-json-codeblock').click().then(() => {
        // emits copy event
        cy.wrap(Cypress.vueWrapper.emitted).should('have.length', 1)
      })
    })

    it('displays error when invalid key passed through `dataKey` prop', () => {
      interceptFetch()

      cy.mount(EntityBaseConfigCardMount, {
        props: {
          config,
          configSchema,
          entityType,
          fetchUrl,
          dataKey: 'invalid_key',
        },
      })

      cy.getTestId('config-card-fetch-error').should('be.visible')
    })
  })

  describe('Konnect workspace URL building', () => {
    const wsControlPlaneId = '1234-abcd-ilove-cats-too'
    const wsEntityId = '1234-cats-rule'
    const wsBaseUrl = '/us/kong-api'

    const workspaceFetchUrl = '/v2/control-planes/{controlPlaneId}/core-entities/{workspace}/services/{id}'
    const plainFetchUrl = '/v2/control-planes/{controlPlaneId}/core-entities/services/{id}'

    const configWithWorkspace = (workspace: string): KonnectBaseEntityConfig => ({
      app: 'konnect',
      apiBaseUrl: wsBaseUrl,
      controlPlaneId: wsControlPlaneId,
      workspace,
      entityId: wsEntityId,
    })

    const configNoWorkspace: KonnectBaseEntityConfig = {
      app: 'konnect',
      apiBaseUrl: wsBaseUrl,
      controlPlaneId: wsControlPlaneId,
      entityId: wsEntityId,
    }

    it('includes workspace name in fetch URL when workspace is provided', () => {
      cy.intercept(
        {
          method: 'GET',
          url: `${wsBaseUrl}/v2/control-planes/${wsControlPlaneId}/core-entities/default/services/${wsEntityId}`,
        },
        { statusCode: 200, body: gatewayServiceRecord },
      ).as('fetchWithWorkspace')

      cy.mount(EntityBaseConfigCardMount, {
        props: {
          config: configWithWorkspace('default'),
          configSchema,
          entityType,
          fetchUrl: workspaceFetchUrl,
        },
      })

      cy.wait('@fetchWithWorkspace')
      cy.getTestId('config-card-fetch-error').should('not.exist')
    })

    it('uses non-default workspace name in fetch URL', () => {
      cy.intercept(
        {
          method: 'GET',
          url: `${wsBaseUrl}/v2/control-planes/${wsControlPlaneId}/core-entities/test/services/${wsEntityId}`,
        },
        { statusCode: 200, body: gatewayServiceRecord },
      ).as('fetchWithTestWorkspace')

      cy.mount(EntityBaseConfigCardMount, {
        props: {
          config: configWithWorkspace('test'),
          configSchema,
          entityType,
          fetchUrl: workspaceFetchUrl,
        },
      })

      cy.wait('@fetchWithTestWorkspace')
      cy.getTestId('config-card-fetch-error').should('not.exist')
    })

    it('omits workspace segment in fetch URL when workspace is not provided', () => {
      cy.intercept(
        {
          method: 'GET',
          url: `${wsBaseUrl}/v2/control-planes/${wsControlPlaneId}/core-entities/services/${wsEntityId}`,
        },
        { statusCode: 200, body: gatewayServiceRecord },
      ).as('fetchNoWorkspace')

      cy.mount(EntityBaseConfigCardMount, {
        props: {
          config: configNoWorkspace,
          configSchema,
          entityType,
          fetchUrl: workspaceFetchUrl,
        },
      })

      cy.wait('@fetchNoWorkspace')
      cy.getTestId('config-card-fetch-error').should('not.exist')
    })

    it('shows fetch error when load fails with workspace config', () => {
      cy.intercept(
        {
          method: 'GET',
          url: `${wsBaseUrl}/v2/control-planes/${wsControlPlaneId}/core-entities/default/services/${wsEntityId}`,
        },
        { statusCode: 500, body: {} },
      ).as('fetchError')

      cy.mount(EntityBaseConfigCardMount, {
        props: {
          config: configWithWorkspace('default'),
          configSchema,
          entityType,
          fetchUrl: workspaceFetchUrl,
        },
      })

      cy.wait('@fetchError')
      cy.getTestId('config-card-fetch-error').should('be.visible')
    })

    it('ignores workspace config when fetchUrl has no {workspace} placeholder', () => {
      cy.intercept(
        {
          method: 'GET',
          url: `${wsBaseUrl}/v2/control-planes/${wsControlPlaneId}/core-entities/services/${wsEntityId}`,
        },
        { statusCode: 200, body: gatewayServiceRecord },
      ).as('fetchPlain')

      cy.mount(EntityBaseConfigCardMount, {
        props: {
          config: configWithWorkspace('default'),
          configSchema,
          entityType,
          fetchUrl: plainFetchUrl,
        },
      })

      cy.wait('@fetchPlain')
      cy.getTestId('config-card-fetch-error').should('not.exist')
    })
  })

  describe('Slots', () => {
    it('allows slotting label and value', () => {
      const key = 'id'
      const slottedLabel = 'Slotted ID Label'
      const slottedValue = 'slotted-value'

      interceptFetch()

      cy.mount(EntityBaseConfigCardMount, {
        props: {
          config,
          configSchema,
          entityType,
          fetchUrl,
        },
        slots: {
          [`${key}-label`]: h('div', {}, slottedLabel),
          [key]: h('div', {}, slottedValue),
        },
      })

      cy.getTestId(`${key}-label`).should('be.visible')
      cy.getTestId(`${key}-label`).should('contain.text', slottedLabel)
      cy.getTestId(`${key}-property-value`).should('contain.text', slottedValue)
      cy.getTestId(`${key}-label-tooltip`).should('not.exist')
    })

    it('allows slotting label tooltip', () => {
      const key = 'id'
      const slottedTooltip = 'Slotted Tooltip Value'

      interceptFetch()

      cy.mount(EntityBaseConfigCardMount, {
        props: {
          config,
          configSchema,
          entityType,
          fetchUrl,
        },
        slots: {
          [`${key}-label-tooltip`]: h('div', {}, slottedTooltip),
        },
      })

      cy.getTestId(`${key}-label-tooltip`).should('exist')
      cy.getTestId(`${key}-label-tooltip`).should('contain.text', slottedTooltip)
    })
  })

  describe('formatsToHide', () => {
    it('drops listed code formats from the Format dropdown but always keeps structured', () => {
      interceptFetch()

      cy.mount(EntityBaseConfigCardMount, {
        props: {
          config,
          configSchema,
          entityType,
          fetchUrl,
          formatsToHide: ['yaml'],
        },
      })

      cy.getTestId('select-config-format').click()
      cy.getTestId('select-item-yaml').should('not.exist')
      cy.getTestId('select-item-json').should('exist')
      cy.getTestId('select-item-terraform').should('exist')
    })

    it('can hide several formats at once', () => {
      interceptFetch()

      cy.mount(EntityBaseConfigCardMount, {
        props: {
          config,
          configSchema,
          entityType,
          fetchUrl,
          formatsToHide: ['json', 'yaml'],
        },
      })

      cy.getTestId('select-config-format').click()
      cy.getTestId('select-item-json').should('not.exist')
      cy.getTestId('select-item-yaml').should('not.exist')
      cy.getTestId('select-item-terraform').should('exist')
    })
  })

  describe('managed_by field', () => {
    /** The API returns `managed_by` on the record whether or not the host has enabled it. */
    const recordWithManagedBy = {
      ...gatewayServiceRecord,
      managed_by: { service: 'gw-manager' },
    }

    const interceptFetchWithManagedBy = (): void => {
      cy.intercept(
        {
          method: 'GET',
          url: `${config.apiBaseUrl}/v2/control-planes/${config.controlPlaneId}/core-entities/services/${entityId}`,
        },
        {
          statusCode: 200,
          body: recordWithManagedBy,
        },
      )
    }

    const mountConfigCard = (managedByEnabled = false): void => {
      cy.mount(EntityBaseConfigCardMount, {
        props: {
          config,
          configSchema,
          entityType,
          fetchUrl,
        },
        global: managedByEnabled
          ? {
            plugins: [{
              install: (app: App) => app.provide(ENTITIES_FEATURE_FLAGS.MANAGED_BY, true),
            }],
          }
          : undefined,
      })
    }

    it('keeps managed_by out of the structured view entirely while the flag is off', () => {
      interceptFetchWithManagedBy()
      mountConfigCard()

      // The row must not appear at all - not even as the raw JSON object
      cy.getTestId('managed_by-managed-by').should('not.exist')
    })

    it('renders the managed_by label in the structured view when the flag is on', () => {
      interceptFetchWithManagedBy()
      mountConfigCard(true)

      cy.getTestId('managed_by-managed-by').should('be.visible')
      cy.getTestId('managed_by-managed-by').should('contain.text', 'Konnect UI')
    })
  })

})
