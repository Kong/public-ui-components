// Cypress component test spec file
import type { KongManagerGatewayServiceFormConfig, KonnectGatewayServiceFormConfig } from '../types'
import { gatewayService1, gatewayService2 } from '../../fixtures/mockData'
import GatewayServiceForm from './GatewayServiceForm.vue'
import { EntityBaseForm } from '@kong-ui-public/entities-shared'

const cancelRoute = { name: 'gateway-services-list' }

const baseConfigKonnect: KonnectGatewayServiceFormConfig = {
  app: 'konnect',
  controlPlaneId: '1234-abcd-ilove-dogs',
  apiBaseUrl: '/us/kong-api',
  cancelRoute,
}

const baseConfigKM: KongManagerGatewayServiceFormConfig = {
  app: 'kongManager',
  workspace: 'default',
  apiBaseUrl: '/kong-manager',
  cancelRoute,
}

describe('<GatewayServiceForm />', { viewportHeight: 800, viewportWidth: 700 }, () => {
  describe('Konnect', () => {
    beforeEach(() => {
      // The client certificate select fetches certificates on mount
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/certificates*`,
        },
        {
          statusCode: 200,
          body: { data: [{ id: 'cert-1', tags: ['my-cert'], snis: ['example.com'] }] },
        },
      ).as('getCertificates')
      // The CA certificates multiselect fetches CA certificates on mount
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/ca_certificates*`,
        },
        {
          statusCode: 200,
          body: { data: [{ id: 'ca-cert-1', tags: ['my-ca-cert'], metadata: { issuer: 'CN=Kong Testing Root CA' } }] },
        },
      ).as('getCaCertificates')
    })

    const interceptKonnect = (params?: {
      mockData?: object
      alias?: string
    }) => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/services/*`,
        },
        {
          statusCode: 200,
          body: params?.mockData ?? gatewayService1,
        },
      ).as(params?.alias ?? 'getGatewayService')
    }

    const interceptUpdate = (status = 200): void => {
      cy.intercept(
        {
          method: 'PUT',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/services/*`,
        },
        {
          statusCode: status,
          body: { ...gatewayService1, tags: ['tag1', 'tag2'] },
        },
      ).as('updateService')
    }

    it('should render Create form correctly', () => {
      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKonnect,
        },
      })

      cy.get('.kong-ui-entities-gateway-service-form').should('be.visible')
      cy.get('.kong-ui-entities-gateway-service-form form').should('be.visible')

      cy.getTestId('gateway-service-name-input').should('be.visible')
      cy.getTestId('tags-collapse').click()
      cy.getTestId('gateway-service-url-input').should('be.visible')
      cy.getTestId('collapse-trigger-content').should('be.visible')

      cy.getTestId('service-create-form-cancel').should('be.visible')
      cy.getTestId('service-create-form-cancel').should('be.enabled')
      cy.getTestId('service-create-form-submit').should('be.visible')
      cy.getTestId('service-create-form-submit').should('be.disabled')
    })

    it("should check for name's validity", () => {
      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKonnect,
        },
      })

      cy.get('.kong-ui-entities-gateway-service-form').should('be.visible')
      cy.get('.kong-ui-entities-gateway-service-form form').should('be.visible')

      cy.getTestId('gateway-service-name-input').should('be.visible')
      cy.getTestId('gateway-service-name-input').parents('.k-input.input-error')
        .should('not.exist')

      cy.getTestId('gateway-service-name-input').type('service')
      cy.getTestId('gateway-service-name-input').parents('.k-input.input-error')
        .should('not.exist')

      cy.getTestId('gateway-service-name-input').clear()
      cy.getTestId('gateway-service-name-input').type('service abc') // with a space
      cy.getTestId('gateway-service-name-input').parents('.k-input.input-error')
        .first().find('.help-text').should('be.visible')

      cy.getTestId('gateway-service-name-input').clear()
      cy.getTestId('gateway-service-name-input').type('Hello-ÆBČÐẼF-你好-妳好-こんにちは-안녕하세요-𑁦𑁧𑁨𑁩𑁪𑁫𑁬𑁭𑁮𑁯') // UTF-8
      cy.getTestId('gateway-service-name-input').parents('.k-input.input-error')
        .should('not.exist')
    })

    it('should enable Save button if Upstream URL is selected and Upstream URL field is filled in', () => {
      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKonnect,
        },
      })

      cy.getTestId('service-create-form-submit').should('be.visible')
      cy.getTestId('service-create-form-submit').should('be.disabled')

      cy.getTestId('gateway-service-url-input').type(gatewayService1.url)

      cy.getTestId('service-create-form-submit').should('be.enabled')
    })

    it('should handle error state - Upstream URL field validation fails', () => {
      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKonnect,
        },
      })

      cy.get('.kong-ui-entities-gateway-service-form').should('be.visible')
      cy.getTestId('gateway-service-url-input').type('abcd')
      cy.get('.gateway-service-url-input').find('.help-text').should('have.length', 1)
      cy.getTestId('service-create-form-submit').should('be.disabled')
    })

    it('should enable Save button if Protocol, Host, Port and Path option is selected and Host field is filled in', () => {
      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKonnect,
        },
      })

      cy.getTestId('gateway-service-protocol-radio').click()
      cy.getTestId('service-create-form-submit').should('be.visible')
      cy.getTestId('service-create-form-submit').should('be.disabled')

      cy.getTestId('gateway-service-host-input').type('google')

      cy.getTestId('service-create-form-submit').should('be.enabled')
    })

    it('should update correct Port value based on selected Protocol', () => {
      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKonnect,
        },
      })

      cy.getTestId('gateway-service-protocol-radio').click()
      // Protocol - http; Port - 80
      cy.getTestId('gateway-service-port-input').should('have.value', gatewayService1.port)

      // Protocol - https; Port - 443
      cy.getTestId('gateway-service-protocol-select').click()
      cy.getTestId('select-item-https').click()
      cy.getTestId('gateway-service-port-input').should('have.value', gatewayService2.port)

      // Protocol - tcp; Port - 80
      cy.getTestId('gateway-service-protocol-select').click()
      cy.getTestId('select-item-tcp').click()
      cy.getTestId('gateway-service-port-input').should('have.value', gatewayService1.port)

      // Protocol - tls; Port - 443
      cy.getTestId('gateway-service-protocol-select').click()
      cy.getTestId('select-item-tls').click()
      cy.getTestId('gateway-service-port-input').should('have.value', gatewayService2.port)

      // Protocol - tls_passthrough; Port - 80
      cy.getTestId('gateway-service-protocol-select').click()
      cy.getTestId('select-item-tls_passthrough').click()
      cy.getTestId('gateway-service-port-input').should('have.value', gatewayService1.port)

      // Protocol - grpc; Port - 80
      cy.getTestId('gateway-service-protocol-select').click()
      cy.getTestId('select-item-grpc').click()
      cy.getTestId('gateway-service-port-input').should('have.value', gatewayService1.port)

      // Protocol - grpcs; Port - 443
      cy.getTestId('gateway-service-protocol-select').click()
      cy.getTestId('select-item-grpcs').click()
      cy.getTestId('gateway-service-port-input').should('have.value', gatewayService2.port)

      // Protocol - ws; Port - 80
      cy.getTestId('gateway-service-protocol-select').click()
      cy.getTestId('select-item-ws').click()
      cy.getTestId('gateway-service-port-input').should('have.value', gatewayService1.port)

      // Protocol - wss; Port - 443
      cy.getTestId('gateway-service-protocol-select').click()
      cy.getTestId('select-item-wss').click()
      cy.getTestId('gateway-service-port-input').should('have.value', gatewayService2.port)

      // Protocol - udp; Port - 80
      cy.getTestId('gateway-service-protocol-select').click()
      cy.getTestId('select-item-udp').click()
      cy.getTestId('gateway-service-port-input').should('have.value', gatewayService1.port)
    })

    it('should allow port 80 when protocol is https and port 443 when protocol is http', () => {
      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKonnect,
        },
      })

      cy.getTestId('gateway-service-protocol-radio').click()
      // Protocol - https; Port - 80
      cy.getTestId('gateway-service-protocol-select').click()
      cy.getTestId('select-item-https').click()
      cy.getTestId('gateway-service-port-input').should('have.value', '443')
      cy.getTestId('gateway-service-port-input').type('{selectAll}')
      cy.getTestId('gateway-service-port-input').type('80')
      // eslint-disable-next-line cypress/no-unnecessary-waiting
      cy.wait(500) // wait 500ms to ensure the input value is not modified
      cy.getTestId('gateway-service-port-input').should('have.value', '80')

      // Protocol - http; Port - 443
      cy.getTestId('gateway-service-protocol-select').click()
      cy.getTestId('select-item-http').click()
      cy.getTestId('gateway-service-port-input').should('have.value', '80')
      cy.getTestId('gateway-service-port-input').type('{selectAll}')
      cy.getTestId('gateway-service-port-input').type('443')
      // eslint-disable-next-line cypress/no-unnecessary-waiting
      cy.wait(500) // wait 500ms to ensure the input value is not modified
      cy.getTestId('gateway-service-port-input').should('have.value', '443')
    })

    it('should clear fields when where to send traffic option is changed', () => {
      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKonnect,
        },
      })

      cy.get('.kong-ui-entities-gateway-service-form').should('be.visible')
      cy.getTestId('gateway-service-name-input').type('Service-1')
      cy.getTestId('tags-collapse').find('.collapse-trigger-content').click()
      cy.getTestId('gateway-service-tags-input').type('a,b')
      cy.getTestId('gateway-service-url-input').type(gatewayService1.url)
      cy.getTestId('gateway-service-protocol-radio').click()
      cy.getTestId('gateway-service-host-input').type(gatewayService1.host)
      cy.getTestId('gateway-service-url-radio').click()
      cy.getTestId('gateway-service-url-input').should('have.value', '')
      cy.getTestId('gateway-service-protocol-radio').click()
      cy.getTestId('gateway-service-host-input').should('have.value', '')
    })

    it('should toggle cert fields when protocol is changed', () => {
      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKonnect,
          isCertificateSelectEnabled: true,
        },
      })

      cy.get('.kong-ui-entities-gateway-service-form').should('be.visible')
      cy.getTestId('gateway-service-protocol-radio').click()
      cy.getTestId('advanced-fields-collapse').findTestId('collapse-trigger-content').click()

      // hide clineCert, tlsSans, caCert and tlsVerify fields when protocol is http (default)
      cy.getTestId('gateway-service-clientCert-select').should('not.exist')
      cy.getTestId('gateway-service-tls-sans-dnsnames').should('not.exist')
      cy.getTestId('gateway-service-tls-sans-uris').should('not.exist')
      cy.getTestId('gateway-service-ca-certs-select').should('not.exist')
      cy.getTestId('gateway-service-tls-verify-checkbox').should('not.exist')

      // show clineCert, tlsSans, caCert and tlsVerify fields when protocol is https
      cy.getTestId('gateway-service-protocol-select').click()
      cy.getTestId('select-item-https').click()
      cy.getTestId('gateway-service-clientCert-select').should('be.visible')
      cy.getTestId('gateway-service-tls-sans-dnsnames').should('be.visible')
      cy.getTestId('gateway-service-tls-sans-uris').should('be.visible')
      cy.getTestId('gateway-service-ca-certs-select').should('be.visible')
      cy.getTestId('gateway-service-tls-verify-checkbox').should('be.visible')

      // show clineCert, tlsSans, caCert and tlsVerify fields when protocol is tls
      cy.getTestId('gateway-service-protocol-select').click()
      cy.getTestId('select-item-tls').click()
      cy.getTestId('gateway-service-clientCert-select').should('be.visible')
      cy.getTestId('gateway-service-tls-sans-dnsnames').should('be.visible')
      cy.getTestId('gateway-service-tls-sans-uris').should('be.visible')
      cy.getTestId('gateway-service-ca-certs-select').should('be.visible')
      cy.getTestId('gateway-service-tls-verify-checkbox').should('be.visible')

      // show clineCert, tlsSans and tlsVerify fields when protocol is wss
      cy.getTestId('gateway-service-protocol-select').click()
      cy.getTestId('select-item-wss').click()
      cy.getTestId('gateway-service-clientCert-select').should('be.visible')
      cy.getTestId('gateway-service-tls-sans-dnsnames').should('be.visible')
      cy.getTestId('gateway-service-tls-sans-uris').should('be.visible')
      cy.getTestId('gateway-service-ca-certs-select').should('not.exist')
      cy.getTestId('gateway-service-tls-verify-checkbox').should('be.visible')
    })

    it('should fall back to free-text cert inputs when the certificate select feature is disabled', () => {
      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKonnect,
          // isCertificateSelectEnabled defaults to false
        },
      })

      cy.get('.kong-ui-entities-gateway-service-form').should('be.visible')
      cy.getTestId('advanced-fields-collapse').findTestId('collapse-trigger-content').click()

      // The original free-text inputs are shown
      cy.getTestId('gateway-service-clientCert-input').should('be.visible')
      cy.getTestId('gateway-service-ca-certs-input').should('be.visible')
      // The select controls are not rendered
      cy.getTestId('gateway-service-clientCert-select').should('not.exist')
      cy.getTestId('gateway-service-ca-certs-select').should('not.exist')
    })

    it('should not render the upstream HTTP version field when the feature is disabled', () => {
      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKonnect,
          // isHttpVersionEnabled defaults to false
        },
      })

      cy.getTestId('gateway-service-url-input').type(gatewayService1.url)

      cy.getTestId('gateway-service-http-version-select').should('not.exist')
    })

    it('should only render the upstream HTTP version field for http and https upstreams', () => {
      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKonnect,
          isHttpVersionEnabled: true,
        },
      })

      // Nothing is shown until a URL with an http/https scheme is entered
      cy.getTestId('gateway-service-http-version-select').should('not.exist')

      // Full URL mode: the field follows the scheme in the URL
      cy.getTestId('gateway-service-url-input').type('https://api.kong-air.com/flights')
      cy.getTestId('gateway-service-http-version-select').should('be.visible')

      cy.getTestId('gateway-service-url-input').clear()
      cy.getTestId('gateway-service-url-input').type('tcp://api.kong-air.com:80')
      cy.getTestId('gateway-service-http-version-select').should('not.exist')

      // Protocol mode: the field follows the protocol select
      cy.getTestId('gateway-service-protocol-radio').click()
      cy.getTestId('gateway-service-http-version-select').should('be.visible')

      cy.getTestId('gateway-service-protocol-select').click()
      cy.getTestId('select-item-tcp').click()
      cy.getTestId('gateway-service-http-version-select').should('not.exist')
    })

    it('should show the HTTP/2 helper text only when HTTP/2 is selected', () => {
      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKonnect,
          isHttpVersionEnabled: true,
        },
      })

      cy.getTestId('gateway-service-url-input').type('https://api.kong-air.com/flights')
      cy.getTestId('gateway-service-http-version-select').should('have.value', 'HTTP/1.1')
      cy.contains('The upstream must support HTTP/2.').should('not.exist')

      cy.getTestId('gateway-service-http-version-select').click()
      cy.getTestId('select-item-2').click()

      cy.contains('The upstream must support HTTP/2.').should('be.visible')
    })

    it('should submit http_version for http and https upstreams', () => {
      cy.intercept(
        {
          method: 'POST',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/services`,
        },
        { statusCode: 201, body: { ...gatewayService1, http_version: '2' } },
      ).as('createService')

      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKonnect,
          isHttpVersionEnabled: true,
        },
      })

      cy.getTestId('gateway-service-url-input').type('https://api.kong-air.com/flights')
      cy.getTestId('gateway-service-http-version-select').click()
      cy.getTestId('select-item-2').click()
      cy.getTestId('service-create-form-submit').click()

      cy.wait('@createService').its('request.body.http_version').should('equal', '2')
    })

    it('should send a null http_version when the upstream protocol is not http or https', () => {
      cy.intercept(
        {
          method: 'POST',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/services`,
        },
        { statusCode: 201, body: gatewayService1 },
      ).as('createService')

      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKonnect,
          isHttpVersionEnabled: true,
        },
      })

      cy.getTestId('gateway-service-protocol-radio').click()
      cy.getTestId('gateway-service-protocol-select').click()
      cy.getTestId('select-item-tcp').click()
      cy.getTestId('gateway-service-host-input').type('api.kong-air.com')
      cy.getTestId('service-create-form-submit').click()

      cy.wait('@createService').its('request.body').should('have.property', 'http_version', null)
    })

    it('should not send http_version at all when the feature is disabled', () => {
      cy.intercept(
        {
          method: 'POST',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/services`,
        },
        { statusCode: 201, body: gatewayService1 },
      ).as('createService')

      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKonnect,
          // isHttpVersionEnabled defaults to false
        },
      })

      cy.getTestId('gateway-service-url-input').type('https://api.kong-air.com/flights')
      cy.getTestId('service-create-form-submit').click()

      cy.wait('@createService').its('request.body').should('not.have.property', 'http_version')
    })

    it('should clear http_version when the protocol is switched away from http on edit', () => {
      interceptKonnect({ mockData: { ...gatewayService1, protocol: 'http', http_version: '2' } })
      interceptUpdate()

      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKonnect,
          gatewayServiceId: gatewayService1.id,
          isHttpVersionEnabled: true,
        },
      })

      cy.wait('@getGatewayService')
      cy.getTestId('gateway-service-http-version-select').should('have.value', 'HTTP/2')

      cy.getTestId('gateway-service-protocol-select').click()
      cy.getTestId('select-item-tcp').click()
      cy.getTestId('gateway-service-http-version-select').should('not.exist')

      cy.getTestId('service-edit-form-submit').click()

      cy.wait('@updateService').its('request.body').should('have.property', 'http_version', null)
    })

    it('should handle error state - failed to load Gateway Service', () => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/services/*`,
        },
        {
          statusCode: 404,
          body: {},
        },
      ).as('getGatewayService')

      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKonnect,
          gatewayServiceId: gatewayService1.id,
        },
      })

      cy.wait('@getGatewayService')
      cy.get('.kong-ui-entities-gateway-service-form').should('be.visible')
      // error state is displayed
      cy.getTestId('form-fetch-error').should('be.visible')
      // buttons and form hidden
      cy.getTestId('service-edit-form-cancel').should('not.exist')
      cy.getTestId('service-edit-form-submit').should('not.exist')
      cy.get('.kong-ui-entities-gateway-service-form form').should('not.exist')
    })

    it('should show edit form', () => {
      interceptKonnect()

      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKonnect,
          gatewayServiceId: gatewayService1.id,
          isEditing: true,
        },
      })

      cy.wait('@getGatewayService')
      cy.get('.kong-ui-entities-gateway-service-form').should('be.visible')
      // button state
      cy.getTestId('service-edit-form-cancel').should('be.visible')
      cy.getTestId('service-edit-form-submit').should('be.visible')

      // form fields
      cy.getTestId('gateway-service-name-input').should('have.value', gatewayService1.name)
      gatewayService1.tags.forEach((tag: string) => {
        cy.getTestId('gateway-service-tags-input').invoke('val').then((val: string) => {
          expect(val).to.contain(tag)
        })
      })
      cy.getTestId('gateway-service-host-input').should('have.value', gatewayService1.host)
    })

    it('should show tls_sans fields in edit form when protocol is https', () => {
      interceptKonnect({ mockData: gatewayService2 })

      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKonnect,
          gatewayServiceId: gatewayService2.id,
          isEditing: true,
        },
      })

      cy.wait('@getGatewayService')
      cy.get('.kong-ui-entities-gateway-service-form').should('be.visible')
      cy.getTestId('advanced-fields-collapse').findTestId('collapse-trigger-content').click()

      // tls_sans dnsnames should be populated
      cy.getTestId('gateway-service-tls-sans-dnsnames').should('be.visible')
      cy.getTestId('tls-sans-dnsnames-input-0').should('have.value', 'example.com')
      cy.getTestId('tls-sans-dnsnames-input-1').should('have.value', 'api.example.com')

      // tls_sans uris should be populated
      cy.getTestId('gateway-service-tls-sans-uris').should('be.visible')
      cy.getTestId('tls-sans-uris-input-0').should('have.value', 'spiffe://example.com/service')
    })

    it('should hide tls_sans fields and emit tls_sans as undefined when isTlsSansSupported is false', () => {
      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKonnect,
          isTlsSansSupported: false,
          onModelUpdated: cy.spy().as('onModelUpdatedSpy'),
        },
      })

      cy.get('.kong-ui-entities-gateway-service-form').should('be.visible')
      cy.getTestId('gateway-service-protocol-radio').click()
      cy.getTestId('gateway-service-protocol-select').click()
      cy.getTestId('select-item-https').click()
      cy.getTestId('advanced-fields-collapse').findTestId('collapse-trigger-content').click()

      cy.getTestId('gateway-service-tls-sans-dnsnames').should('not.exist')
      cy.getTestId('gateway-service-tls-sans-uris').should('not.exist')

      cy.get('@onModelUpdatedSpy').should('have.been.called')
      cy.get('@onModelUpdatedSpy').then((spy: any) => {
        const lastCall = spy.lastCall.args[0]
        expect(lastCall.tls_sans).to.equal(undefined)
      })
    })

    it('should correctly pass getPayload as props to json/yaml code blocks', () => {
      interceptKonnect()

      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKonnect,
          gatewayServiceId: gatewayService1.id,
          isEditing: true,
        },
      })

      cy.wait('@getGatewayService')
      cy.get('.kong-ui-entities-gateway-service-form').should('be.visible')
      // view configuration cta
      cy.getTestId('service-edit-form-view-configuration').should('be.visible')
      cy.getTestId('service-edit-form-view-configuration').click()
      cy.getTestId('highlighted-code-block').should('be.visible')
    })

    it('should correctly show zero values', () => {
      interceptKonnect({
        mockData: {
          ...gatewayService1,
          read_timeout: 0,
          retries: 0,
          connect_timeout: 0,
          write_timeout: 0,
          port: 0,
        },
      })

      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKonnect,
          gatewayServiceId: gatewayService1.id,
          isEditing: true,
        },
      })

      cy.wait('@getGatewayService')
      cy.get('.kong-ui-entities-gateway-service-form').should('be.visible')

      // form fields
      cy.getTestId('advanced-fields-collapse').findTestId('collapse-trigger-content').click()
      cy.getTestId('gateway-service-readTimeout-input').should('have.value', 0)
      cy.getTestId('gateway-service-retries-input').should('have.value', 0)
      cy.getTestId('gateway-service-connTimeout-input').should('have.value', 0)
      cy.getTestId('gateway-service-writeTimeout-input').should('have.value', 0)
      cy.getTestId('gateway-service-port-input').should('have.value', 0)
    })

    it('update event should be emitted when Gateway Service was edited', () => {
      interceptKonnect()
      interceptUpdate()

      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKonnect,
          gatewayServiceId: gatewayService1.id,
          onUpdate: cy.spy().as('onUpdateSpy'),
        },
      }).then(({ wrapper }) => wrapper)
        .as('vueWrapper')

      cy.wait('@getGatewayService')
      cy.getTestId('tags-collapse').find('.collapse-trigger-content').click()
      cy.getTestId('gateway-service-tags-input').clear()
      cy.getTestId('gateway-service-tags-input').type('tag1,tag2')

      cy.get('@vueWrapper').then(wrapper => wrapper.findComponent(EntityBaseForm)
        .vm.$emit('submit'))

      cy.wait('@updateService')

      cy.get('@onUpdateSpy').should('have.been.calledOnce')
    })

    it('should not include UI-only fields in model-updated event payload', () => {
      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKonnect,
          onModelUpdated: cy.spy().as('onModelUpdatedSpy'),
        },
      })

      cy.get('.kong-ui-entities-gateway-service-form').should('be.visible')

      cy.getTestId('gateway-service-url-input').type('https://example.com')
      cy.getTestId('advanced-fields-collapse').findTestId('collapse-trigger-content').click()
      cy.getTestId('gateway-service-tls-verify-checkbox').click()
      cy.getTestId('gateway-service-tls-verify-true-option').click()

      cy.get('@onModelUpdatedSpy').should('have.been.called')
      cy.get('@onModelUpdatedSpy').then((spy: any) => {
        const lastCall = spy.lastCall.args[0]
        // Assert that UI-only fields are not in the payload
        expect(lastCall).to.not.have.property('tls_verify_enabled')
        expect(lastCall).to.not.have.property('tls_verify_value')
        expect(lastCall).to.have.property('tls_verify')
      })
    })

    it('should emit selected client & CA certificates in the model-updated payload', () => {
      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKonnect,
          isCertificateSelectEnabled: true,
          onModelUpdated: cy.spy().as('onModelUpdatedSpy'),
        },
      })

      cy.get('.kong-ui-entities-gateway-service-form').should('be.visible')
      // The default (url) mode shows the TLS/CA certificate fields
      cy.getTestId('advanced-fields-collapse').findTestId('collapse-trigger-content').click()
      cy.wait('@getCertificates')
      cy.wait('@getCaCertificates')

      // Select a client certificate
      cy.getTestId('gateway-service-clientCert-select').click()
      cy.getTestId('select-item-cert-1').click()

      // Select a CA certificate — its issuer is shown as the item description
      cy.getTestId('gateway-service-ca-certs-select').click()
      cy.get('.multiselect-popover [data-testid="multiselect-item-ca-cert-1"]').should('be.visible')
        .find('.certificate-select-item-issuer')
        .should('contain.text', 'CN=Kong Testing Root CA')
      cy.get('.multiselect-popover [data-testid="multiselect-item-ca-cert-1"] button').click()

      cy.get('@onModelUpdatedSpy').should('have.been.called')
      cy.get('@onModelUpdatedSpy').then((spy: any) => {
        const lastCall = spy.lastCall.args[0]
        expect(lastCall.client_certificate).to.deep.equal({ id: 'cert-1' })
        expect(lastCall.ca_certificates).to.deep.equal(['ca-cert-1'])
      })
    })
  })

  describe('Kong Manager', () => {
    beforeEach(() => {
      // The client certificate select fetches certificates on mount
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/certificates*`,
        },
        {
          statusCode: 200,
          body: { data: [{ id: 'cert-1', tags: ['my-cert'], snis: ['example.com'] }] },
        },
      ).as('getCertificates')
      // The CA certificates multiselect fetches CA certificates on mount
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/ca_certificates*`,
        },
        {
          statusCode: 200,
          body: { data: [{ id: 'ca-cert-1', tags: ['my-ca-cert'] }] },
        },
      ).as('getCaCertificates')
    })

    const interceptKM = (params?: {
      mockData?: object
      alias?: string
    }) => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/services/*`,
        },
        {
          statusCode: 200,
          body: params?.mockData ?? gatewayService1,
        },
      ).as(params?.alias ?? 'getGatewayService')
    }

    const interceptUpdate = (status = 200): void => {
      cy.intercept(
        {
          method: 'PATCH',
          url: `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/services/*`,
        },
        {
          statusCode: status,
          body: { ...gatewayService1, tags: ['tag1', 'tag2'] },
        },
      ).as('updateService')
    }

    it('should render Create form correctly', () => {
      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKM,
        },
      })

      cy.get('.kong-ui-entities-gateway-service-form').should('be.visible')
      cy.get('.kong-ui-entities-gateway-service-form form').should('be.visible')

      cy.getTestId('gateway-service-name-input').should('be.visible')
      cy.getTestId('tags-collapse').click()
      cy.getTestId('gateway-service-url-input').should('be.visible')
      cy.getTestId('collapse-trigger-content').should('be.visible')

      cy.getTestId('service-create-form-cancel').should('be.visible')
      cy.getTestId('service-create-form-cancel').should('be.enabled')
      cy.getTestId('service-create-form-submit').should('be.visible')
      cy.getTestId('service-create-form-submit').should('be.disabled')
    })

    it("should check for name's validity", () => {
      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKonnect,
        },
      })

      cy.get('.kong-ui-entities-gateway-service-form').should('be.visible')
      cy.get('.kong-ui-entities-gateway-service-form form').should('be.visible')

      cy.getTestId('gateway-service-name-input').should('be.visible')
      cy.getTestId('gateway-service-name-input').parents('.k-input.input-error')
        .should('not.exist')

      cy.getTestId('gateway-service-name-input').type('service')
      cy.getTestId('gateway-service-name-input').parents('.k-input.input-error')
        .should('not.exist')

      cy.getTestId('gateway-service-name-input').clear()
      cy.getTestId('gateway-service-name-input').type('service abc') // with a space
      cy.getTestId('gateway-service-name-input').parents('.k-input.input-error')
        .first().find('.help-text').should('be.visible')

      cy.getTestId('gateway-service-name-input').clear()
      cy.getTestId('gateway-service-name-input').type('Hello-ÆBČÐẼF-你好-妳好-こんにちは-안녕하세요-𑁦𑁧𑁨𑁩𑁪𑁫𑁬𑁭𑁮𑁯') // UTF-8
      cy.getTestId('gateway-service-name-input').parents('.k-input.input-error')
        .should('not.exist')
    })

    it('should enable Save button if Upstream URL is selected and Upstream URL field is filled in', () => {
      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKM,
        },
      })

      cy.getTestId('service-create-form-submit').should('be.visible')
      cy.getTestId('service-create-form-submit').should('be.disabled')

      cy.getTestId('gateway-service-url-input').type(gatewayService1.url)

      cy.getTestId('service-create-form-submit').should('be.enabled')
    })

    it('should handle error state - Upstream URL field validation fails', () => {
      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKM,
        },
      })

      cy.get('.kong-ui-entities-gateway-service-form').should('be.visible')
      cy.getTestId('gateway-service-url-input').type('abcd')
      cy.get('.gateway-service-url-input').find('.help-text').should('have.length', 1)
      cy.getTestId('service-create-form-submit').should('be.disabled')
    })

    it('should enable Save button if Protocol, Host, Port and Path option is selected and Host field is filled in', () => {
      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKM,
        },
      })

      cy.getTestId('gateway-service-protocol-radio').click()
      cy.getTestId('service-create-form-submit').should('be.visible')
      cy.getTestId('service-create-form-submit').should('be.disabled')

      cy.getTestId('gateway-service-host-input').type('google')

      cy.getTestId('service-create-form-submit').should('be.enabled')
    })

    it('should update correct Port value based on selected Protocol', () => {
      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKM,
        },
      })

      cy.getTestId('gateway-service-protocol-radio').click()
      // Protocol - http; Port - 80
      cy.getTestId('gateway-service-port-input').should('have.value', gatewayService1.port)

      // Protocol - https; Port - 443
      cy.getTestId('gateway-service-protocol-select').click()
      cy.getTestId('select-item-https').click()
      cy.getTestId('gateway-service-port-input').should('have.value', gatewayService2.port)

      // Protocol - tcp; Port - 80
      cy.getTestId('gateway-service-protocol-select').click()
      cy.getTestId('select-item-tcp').click()
      cy.getTestId('gateway-service-port-input').should('have.value', gatewayService1.port)

      // Protocol - tls; Port - 443
      cy.getTestId('gateway-service-protocol-select').click()
      cy.getTestId('select-item-tls').click()
      cy.getTestId('gateway-service-port-input').should('have.value', gatewayService2.port)

      // Protocol - tls_passthrough; Port - 80
      cy.getTestId('gateway-service-protocol-select').click()
      cy.getTestId('select-item-tls_passthrough').click()
      cy.getTestId('gateway-service-port-input').should('have.value', gatewayService1.port)

      // Protocol - grpc; Port - 80
      cy.getTestId('gateway-service-protocol-select').click()
      cy.getTestId('select-item-grpc').click()
      cy.getTestId('gateway-service-port-input').should('have.value', gatewayService1.port)

      // Protocol - grpcs; Port - 443
      cy.getTestId('gateway-service-protocol-select').click()
      cy.getTestId('select-item-grpcs').click()
      cy.getTestId('gateway-service-port-input').should('have.value', gatewayService2.port)

      // Protocol - ws; Port - 80
      cy.getTestId('gateway-service-protocol-select').click()
      cy.getTestId('select-item-ws').click()
      cy.getTestId('gateway-service-port-input').should('have.value', gatewayService1.port)

      // Protocol - wss; Port - 443
      cy.getTestId('gateway-service-protocol-select').click()
      cy.getTestId('select-item-wss').click()
      cy.getTestId('gateway-service-port-input').should('have.value', gatewayService2.port)

      // Protocol - udp; Port - 80
      cy.getTestId('gateway-service-protocol-select').click()
      cy.getTestId('select-item-udp').click()
      cy.getTestId('gateway-service-port-input').should('have.value', gatewayService1.port)
    })

    it('should allow port 80 when protocol is https and port 443 when protocol is http', () => {
      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKM,
        },
      })

      cy.getTestId('gateway-service-protocol-radio').click()
      // Protocol - https; Port - 80
      cy.getTestId('gateway-service-protocol-select').click()
      cy.getTestId('select-item-https').click()
      cy.getTestId('gateway-service-port-input').should('have.value', '443')
      cy.getTestId('gateway-service-port-input').type('{selectAll}')
      cy.getTestId('gateway-service-port-input').type('80')
      // eslint-disable-next-line cypress/no-unnecessary-waiting
      cy.wait(500) // wait 500ms to ensure the input value is not modified
      cy.getTestId('gateway-service-port-input').should('have.value', '80')

      // Protocol - http; Port - 443
      cy.getTestId('gateway-service-protocol-select').click()
      cy.getTestId('select-item-http').click()
      cy.getTestId('gateway-service-port-input').should('have.value', '80')
      cy.getTestId('gateway-service-port-input').type('{selectAll}')
      cy.getTestId('gateway-service-port-input').type('443')
      // eslint-disable-next-line cypress/no-unnecessary-waiting
      cy.wait(500) // wait 500ms to ensure the input value is not modified
      cy.getTestId('gateway-service-port-input').should('have.value', '443')
    })

    it('should clear fields when where to send traffic option is changed', () => {
      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKM,
        },
      })

      cy.get('.kong-ui-entities-gateway-service-form').should('be.visible')
      cy.getTestId('gateway-service-name-input').type('Service-1')
      cy.getTestId('tags-collapse').find('.collapse-trigger-content').click()
      cy.getTestId('gateway-service-tags-input').type('a,b')
      cy.getTestId('gateway-service-url-input').type(gatewayService1.url)
      cy.getTestId('gateway-service-protocol-radio').click()
      cy.getTestId('gateway-service-host-input').type(gatewayService1.host)
      cy.getTestId('gateway-service-url-radio').click()
      cy.getTestId('gateway-service-url-input').should('have.value', '')
      cy.getTestId('gateway-service-protocol-radio').click()
      cy.getTestId('gateway-service-host-input').should('have.value', '')
    })

    it('should toggle cert fields when protocol is changed', () => {
      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKM,
          isCertificateSelectEnabled: true,
        },
      })

      cy.get('.kong-ui-entities-gateway-service-form').should('be.visible')
      cy.getTestId('gateway-service-protocol-radio').click()
      cy.getTestId('advanced-fields-collapse').findTestId('collapse-trigger-content').click()

      // hide clineCert, tlsSans, caCert and tlsVerify fields when protocol is http (default)
      cy.getTestId('gateway-service-clientCert-select').should('not.exist')
      cy.getTestId('gateway-service-tls-sans-dnsnames').should('not.exist')
      cy.getTestId('gateway-service-tls-sans-uris').should('not.exist')
      cy.getTestId('gateway-service-ca-certs-select').should('not.exist')
      cy.getTestId('gateway-service-tls-verify-checkbox').should('not.exist')

      // show clineCert, tlsSans, caCert and tlsVerify fields when protocol is https
      cy.getTestId('gateway-service-protocol-select').click()
      cy.getTestId('select-item-https').click()
      cy.getTestId('gateway-service-clientCert-select').should('be.visible')
      cy.getTestId('gateway-service-tls-sans-dnsnames').should('be.visible')
      cy.getTestId('gateway-service-tls-sans-uris').should('be.visible')
      cy.getTestId('gateway-service-ca-certs-select').should('be.visible')
      cy.getTestId('gateway-service-tls-verify-checkbox').should('be.visible')

      // show clineCert, tlsSans, caCert and tlsVerify fields when protocol is tls
      cy.getTestId('gateway-service-protocol-select').click()
      cy.getTestId('select-item-tls').click()
      cy.getTestId('gateway-service-clientCert-select').should('be.visible')
      cy.getTestId('gateway-service-tls-sans-dnsnames').should('be.visible')
      cy.getTestId('gateway-service-tls-sans-uris').should('be.visible')
      cy.getTestId('gateway-service-ca-certs-select').should('be.visible')
      cy.getTestId('gateway-service-tls-verify-checkbox').should('be.visible')

      // show clineCert, tlsSans and tlsVerify fields when protocol is wss
      cy.getTestId('gateway-service-protocol-select').click()
      cy.getTestId('select-item-wss').click()
      cy.getTestId('gateway-service-clientCert-select').should('be.visible')
      cy.getTestId('gateway-service-tls-sans-dnsnames').should('be.visible')
      cy.getTestId('gateway-service-tls-sans-uris').should('be.visible')
      cy.getTestId('gateway-service-ca-certs-select').should('not.exist')
      cy.getTestId('gateway-service-tls-verify-checkbox').should('be.visible')
    })

    it('should handle error state - failed to load Gateway Service', () => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/services/*`,
        },
        {
          statusCode: 404,
          body: {},
        },
      ).as('getGatewayService')

      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKM,
          gatewayServiceId: gatewayService1.id,
        },
      })

      cy.wait('@getGatewayService')
      cy.get('.kong-ui-entities-gateway-service-form').should('be.visible')
      // error state is displayed
      cy.getTestId('form-fetch-error').should('be.visible')
      // buttons and form hidden
      cy.getTestId('service-edit-form-cancel').should('not.exist')
      cy.getTestId('service-edit-form-submit').should('not.exist')
      cy.get('.kong-ui-entities-gateway-service-form form').should('not.exist')
    })

    it('should show edit form', () => {
      interceptKM()

      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKM,
          gatewayServiceId: gatewayService1.id,
          isEditing: true,
        },
      })

      cy.wait('@getGatewayService')
      cy.get('.kong-ui-entities-gateway-service-form').should('be.visible')
      // button state
      cy.getTestId('service-edit-form-cancel').should('be.visible')
      cy.getTestId('service-edit-form-submit').should('be.visible')

      // form fields
      cy.getTestId('gateway-service-name-input').should('have.value', gatewayService1.name)
      gatewayService1.tags.forEach((tag: string) => {
        cy.getTestId('gateway-service-tags-input').invoke('val').then((val: string) => {
          expect(val).to.contain(tag)
        })
      })
      cy.getTestId('gateway-service-host-input').should('have.value', gatewayService1.host)
    })

    it('should correctly show zero values', () => {
      interceptKM({
        mockData: {
          ...gatewayService1,
          read_timeout: 0,
          retries: 0,
          connect_timeout: 0,
          write_timeout: 0,
          port: 0,
        },
      })

      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKM,
          gatewayServiceId: gatewayService1.id,
          isEditing: true,
        },
      })

      cy.wait('@getGatewayService')
      cy.get('.kong-ui-entities-gateway-service-form').should('be.visible')

      // form fields
      cy.getTestId('advanced-fields-collapse').findTestId('collapse-trigger-content').click()
      cy.getTestId('gateway-service-readTimeout-input').should('have.value', 0)
      cy.getTestId('gateway-service-retries-input').should('have.value', 0)
      cy.getTestId('gateway-service-connTimeout-input').should('have.value', 0)
      cy.getTestId('gateway-service-writeTimeout-input').should('have.value', 0)
      cy.getTestId('gateway-service-port-input').should('have.value', 0)
    })

    it('update event should be emitted when Gateway Service was edited', () => {
      interceptKM()
      interceptUpdate()

      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKM,
          gatewayServiceId: gatewayService1.id,
          onUpdate: cy.spy().as('onUpdateSpy'),
        },
      }).then(({ wrapper }) => wrapper)
        .as('vueWrapper')

      cy.wait('@getGatewayService')
      // open tags fields
      cy.getTestId('tags-collapse').find('.collapse-trigger-content').click()
      cy.getTestId('gateway-service-tags-input').clear()
      cy.getTestId('gateway-service-tags-input').type('tag1,tag2')

      cy.get('@vueWrapper').then(wrapper => wrapper.findComponent(EntityBaseForm)
        .vm.$emit('submit'))

      cy.wait('@updateService')

      cy.get('@onUpdateSpy').should('have.been.calledOnce')
    })

    it('should hide `ws` options when not supported', () => {
      cy.mount(GatewayServiceForm, {
        props: {
          config: {
            ...baseConfigKM,
            gatewayInfo: {
              edition: 'enterprise',
              version: '2.8.0.0',
            },
          },
        },
      })

      cy.get('.kong-ui-entities-gateway-service-form').should('be.visible')

      cy.getTestId('gateway-service-protocol-radio').click()
      cy.getTestId('gateway-service-protocol-select').click({ force: true })
      cy.getTestId('select-item-http').should('exist')
      cy.getTestId('select-item-ws').should('not.exist')
      cy.getTestId('select-item-wss').should('not.exist')
    })

    it('should not include UI-only fields in model-updated event payload', () => {
      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKM,
          onModelUpdated: cy.spy().as('onModelUpdatedSpy'),
        },
      })

      cy.get('.kong-ui-entities-gateway-service-form').should('be.visible')

      cy.getTestId('gateway-service-url-input').type('https://example.com')
      cy.getTestId('advanced-fields-collapse').findTestId('collapse-trigger-content').click()
      cy.getTestId('gateway-service-tls-verify-checkbox').click()
      cy.getTestId('gateway-service-tls-verify-true-option').click()

      cy.get('@onModelUpdatedSpy').should('have.been.called')
      cy.get('@onModelUpdatedSpy').then((spy: any) => {
        const lastCall = spy.lastCall.args[0]
        // Assert that UI-only fields are not in the payload
        expect(lastCall).to.not.have.property('tls_verify_enabled')
        expect(lastCall).to.not.have.property('tls_verify_value')
        expect(lastCall).to.have.property('tls_verify')
      })
    })
  })

  describe('Konnect - workspace URL building', () => {
    it('includes workspace in GET URL when loading with workspace config', () => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/default/services/${gatewayService1.id}`,
        },
        { statusCode: 200, body: gatewayService1 },
      ).as('getServiceWithWorkspace')

      cy.mount(GatewayServiceForm, {
        props: {
          config: { ...baseConfigKonnect, workspace: 'default' },
          gatewayServiceId: gatewayService1.id,
        },
      })

      cy.wait('@getServiceWithWorkspace')
      cy.getTestId('form-fetch-error').should('not.exist')
    })

    it('includes workspace in PUT URL when editing with workspace config', () => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/default/services/${gatewayService1.id}`,
        },
        { statusCode: 200, body: gatewayService1 },
      ).as('getServiceWithWorkspace')
      cy.intercept(
        {
          method: 'PUT',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/default/services/${gatewayService1.id}`,
        },
        { statusCode: 200, body: gatewayService1 },
      ).as('updateServiceWithWorkspace')

      cy.mount(GatewayServiceForm, {
        props: {
          config: { ...baseConfigKonnect, workspace: 'default' },
          gatewayServiceId: gatewayService1.id,
          isEditing: true,
        },
      }).then(({ wrapper }) => wrapper).as('vueWrapper')

      cy.wait('@getServiceWithWorkspace').then(() => {
        cy.get('@vueWrapper').then(wrapper => wrapper.findComponent(EntityBaseForm).vm.$emit('submit'))
        cy.wait('@updateServiceWithWorkspace')
      })
    })

    it('omits workspace segment in GET URL when workspace is not provided', () => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/services/${gatewayService1.id}`,
        },
        { statusCode: 200, body: gatewayService1 },
      ).as('getServiceNoWorkspace')

      cy.mount(GatewayServiceForm, {
        props: {
          config: baseConfigKonnect,
          gatewayServiceId: gatewayService1.id,
        },
      })

      cy.wait('@getServiceNoWorkspace')
      cy.getTestId('form-fetch-error').should('not.exist')
    })
  })
})
