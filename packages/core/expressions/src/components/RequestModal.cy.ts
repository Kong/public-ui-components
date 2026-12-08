import RequestModal from './RequestModal.vue'
import type { Request } from '../definitions'

const mountModal = () => {
  cy.mount(RequestModal, {
    props: {
      visible: true,
      onAddRequest: cy.spy().as('onAddRequest'),
      onDismiss: cy.spy().as('onDismiss'),
    },
  })
}

const getAddedRequest = (): Cypress.Chainable<Request> =>
  cy.get('@onAddRequest').its('lastCall.args.0') as unknown as Cypress.Chainable<Request>

describe('<RequestModal />', () => {
  beforeEach(() => {
    cy.viewport(800, 800)
  })

  it('shows only the URL input until a valid URL is entered', () => {
    mountModal()

    cy.getTestId('url-input').should('be.visible')
    cy.getTestId('request-method').should('not.exist')
    cy.getTestId('request-headers').should('not.exist')
    cy.getTestId('request-sni').should('not.exist')

    cy.getTestId('url-input').type('ftp://example.com')
    cy.getTestId('request-headers').should('not.exist')
  })

  it('shows method, headers and SNI for https', () => {
    mountModal()

    cy.getTestId('url-input').type('https://konghq.com/abc')

    cy.getTestId('request-method').should('be.visible')
    cy.getTestId('request-headers').should('be.visible')
    cy.getTestId('request-sni').should('be.visible')
  })

  it('hides method and SNI for grpc', () => {
    mountModal()

    cy.getTestId('url-input').type('grpc://localhost:9000/svc')

    cy.getTestId('request-method').should('not.exist')
    cy.getTestId('request-headers').should('be.visible')
    cy.getTestId('request-sni').should('not.exist')
  })

  it('adds an http request with the default method and no headers', () => {
    mountModal()

    cy.getTestId('url-input').type('http://localhost:8000/foo')
    cy.getTestId('modal-action-button').click()

    cy.get('@onAddRequest').should('have.been.calledOnce')
    getAddedRequest().then((request) => {
      expect(request).to.include({
        protocol: 'http',
        host: 'localhost',
        port: 8000,
        path: '/foo',
        method: 'GET',
      })
      expect(request.headers).to.deep.equal({})
      expect(request.sni).to.equal(undefined)
      expect(request.id).to.be.a('string')
    })
    cy.get('@onDismiss').should('have.been.calledWith', true)
  })

  it('adds an https request with method, headers and SNI', () => {
    mountModal()

    cy.getTestId('url-input').type('https://konghq.com/abc')

    cy.getTestId('request-method').click()
    cy.getTestId('select-item-POST').click()

    cy.getTestId('header-name-input').type('X-Foo')
    cy.getTestId('header-add-button').click()
    cy.getTestId('header-value-X-Foo').type('a, b')

    // pressing Enter also adds a header
    cy.getTestId('header-name-input').type('X-Bar{enter}')
    cy.getTestId('header-value-X-Bar').type('baz')

    // removed headers are not part of the request
    cy.getTestId('header-name-input').type('X-Removed{enter}')
    cy.getTestId('header-remove-X-Removed').click()
    cy.getTestId('header-row-X-Removed').should('not.exist')

    cy.getTestId('request-sni').type('konghq.com')
    cy.getTestId('modal-action-button').click()

    getAddedRequest().then((request) => {
      expect(request).to.include({
        protocol: 'https',
        host: 'konghq.com',
        port: 443,
        path: '/abc',
        method: 'POST',
        sni: 'konghq.com',
      })
      expect(request.headers).to.deep.equal({
        'X-Foo': ['a', 'b'],
        'X-Bar': 'baz',
      })
    })
  })

  it('does not add the same header twice', () => {
    mountModal()

    cy.getTestId('url-input').type('http://localhost/')
    cy.getTestId('header-name-input').type('X-Foo{enter}')
    cy.getTestId('header-value-X-Foo').type('kept')
    cy.getTestId('header-name-input').type('X-Foo{enter}')

    cy.get('[data-testid="header-row-X-Foo"]').should('have.length', 1)
    cy.getTestId('header-value-X-Foo').should('have.value', 'kept')
    cy.getTestId('header-add-button').should('be.disabled')
  })

  it('accepts header names that exist on Object.prototype', () => {
    mountModal()

    cy.getTestId('url-input').type('http://localhost/')
    cy.getTestId('header-name-input').type('constructor{enter}')
    cy.getTestId('header-value-constructor').type('a')
    cy.getTestId('header-name-input').type('__proto__{enter}')
    cy.getTestId('header-value-__proto__').type('b')
    cy.getTestId('modal-action-button').click()

    getAddedRequest().then((request) => {
      expect(Object.keys(request.headers!)).to.deep.equal(['constructor', '__proto__'])
      expect(Object.hasOwn(request.headers!, '__proto__')).to.equal(true)
      expect(request.headers!.constructor).to.equal('a')
    })
  })

  it('shows an error and does not add the request when the URL is invalid', () => {
    mountModal()

    cy.getTestId('url-input').type('not a url')
    cy.getTestId('modal-action-button').click()

    cy.getTestId('request-modal-error').should('be.visible')
    cy.get('@onAddRequest').should('not.have.been.called')
  })

  it('emits dismiss(false) on cancel', () => {
    mountModal()

    cy.getTestId('modal-cancel-button').click()

    cy.get('@onDismiss').should('have.been.calledWith', false)
    cy.get('@onAddRequest').should('not.have.been.called')
  })
})
