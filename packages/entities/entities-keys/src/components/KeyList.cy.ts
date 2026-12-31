// Cypress component test spec file
import type { App } from 'vue'
import KeyList from './KeyList.vue'
import { ENTITIES_FEATURE_FLAGS } from '@kong-ui-public/entities-shared'
import type { FetcherRawResponse } from '../../fixtures/mockData'
import {
  paginate,
  keys,
  keys100,
} from '../../fixtures/mockData'
import type { KongManagerKeyListConfig, KonnectKeyListConfig } from '../types'
import type { Router } from 'vue-router'
import { createMemoryHistory, createRouter } from 'vue-router'
import { v4 as uuidv4 } from 'uuid'

const viewRoute = 'view-key'
const editRoute = 'edit-key'
const createRoute = 'create-key'

const baseConfigKonnect: KonnectKeyListConfig = {
  app: 'konnect',
  controlPlaneId: '1234-abcd-ilove-cats',
  apiBaseUrl: '/us/kong-api',
  createRoute,
  getViewRoute: () => viewRoute,
  getEditRoute: () => editRoute,
}

const baseConfigKM: KongManagerKeyListConfig = {
  app: 'kongManager',
  workspace: 'default',
  apiBaseUrl: '/kong-manager',
  isExactMatch: false,
  filterSchema: {},
  createRoute,
  getViewRoute: () => viewRoute,
  getEditRoute: () => editRoute,
}

describe('<KeyList />', () => {
  beforeEach(() => {
    const resizeObserverErrors = [
      'ResizeObserver loop limit exceeded',
      'ResizeObserver loop completed with undelivered notifications',
    ]
    cy.on('uncaught:exception', err => !resizeObserverErrors.some(roe => err.message.includes(roe)))
  })

  describe('actions', () => {
    // Create a new router instance for each test
    let router: Router

    beforeEach(() => {
      // Initialize a new router before each test
      router = createRouter({
        routes: [
          { path: '/', name: 'list-key', component: { template: '<div>ListPage</div>' } },
          { path: `/${viewRoute}`, name: viewRoute, component: { template: '<div>DetailPage</div>' } },
        ],
        history: createMemoryHistory(),
      })

      // Mock data for each test in this block; doesn't matter if we use KM or Konnect
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/keys*`,
        },
        {
          statusCode: 200,
          body: keys,
        },
      )
    })

    it('should always show the Copy ID action', () => {
      cy.mount(KeyList, {
        props: {
          cacheIdentifier: `key-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.getTestId('row-actions-dropdown-trigger').eq(0).click()
      cy.getTestId('action-entity-copy-id').should('be.visible')
    })

    for (const expected of [false, true]) {
      describe(`${expected ? 'allowed' : 'denied'}`, () => {
        it(`should ${expected ? 'allow' : 'prevent'} row click if canRetrieve evaluates to ${expected}`, () => {
          expect(router.currentRoute.value.fullPath).not.to.include(viewRoute)

          cy.mount(KeyList, {
            props: {
              cacheIdentifier: `key-list-${uuidv4()}`,
              config: baseConfigKonnect,
              canCreate: () => false,
              canEdit: () => false,
              canDelete: () => false,
              canRetrieve: () => expected,
            },
            router,
          })

          // eslint-disable-next-line cypress/unsafe-to-chain-command
          cy.get('table tbody td').eq(0).click().then(() => {
            if (expected) {
              expect(router.currentRoute.value.fullPath).to.include(viewRoute)
            } else {
              expect(router.currentRoute.value.fullPath).not.to.include(viewRoute)
            }
          })
        })

        it(`should ${expected ? 'show' : 'hide'} the View Details action if canRetrieve evaluates to ${expected}`, () => {
          cy.mount(KeyList, {
            props: {
              cacheIdentifier: `key-list-${uuidv4()}`,
              config: baseConfigKonnect,
              canCreate: () => false,
              canEdit: () => false,
              canDelete: () => false,
              canRetrieve: () => expected,
            },
          })

          cy.getTestId('dropdown-trigger').eq(0).click()
          cy.getTestId('action-entity-view').should(`${!expected ? 'not.' : ''}exist`)
        })

        it(`should ${expected ? '' : 'not'} include the Edit action if canEdit evaluates to ${expected}`, () => {
          cy.mount(KeyList, {
            props: {
              cacheIdentifier: `key-list-${uuidv4()}`,
              config: baseConfigKonnect,
              canCreate: () => false,
              canEdit: () => expected,
              canDelete: () => false,
              canRetrieve: () => false,
            },
          })

          cy.getTestId('dropdown-trigger').eq(0).click()
          cy.getTestId('action-entity-edit').should(`${expected ? '' : 'not.'}exist`)
        })

        it(`should ${expected ? '' : 'not'} include the Delete action if canDelete evaluates to ${expected}`, () => {
          cy.mount(KeyList, {
            props: {
              cacheIdentifier: `key-list-${uuidv4()}`,
              config: baseConfigKonnect,
              canCreate: () => false,
              canEdit: () => false,
              canDelete: () => expected,
              canRetrieve: () => false,
            },
          })

          cy.getTestId('dropdown-trigger').eq(0).click()
          cy.getTestId('action-entity-delete').should(`${expected ? '' : 'not.'}exist`)
        })
      })
    }
  })

  describe('Kong Manager', () => {
    const interceptKM = (params?: {
      mockData?: FetcherRawResponse
      alias?: string
    }) => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/keys*`,
        },
        {
          statusCode: 200,
          body: params?.mockData ?? {
            data: [],
            total: 0,
          },
        },
      ).as(params?.alias ?? 'getKeys')
    }

    const interceptKMMultiPage = (params?: {
      mockData?: FetcherRawResponse[]
      alias?: string
    }) => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/keys*`,
        },
        (req) => {
          const size = req.query.size ? Number(req.query.size) : 30
          const offset = req.query.offset ? Number(req.query.offset) : 0

          req.reply({
            statusCode: 200,
            body: paginate(params?.mockData ?? [], size, offset),
          })
        },
      ).as(params?.alias ?? 'getKeysMultiPage')
    }

    it('should show empty state and create key cta', () => {
      interceptKM()

      cy.mount(KeyList, {
        props: {
          cacheIdentifier: `key-list-${uuidv4()}`,
          config: baseConfigKM,
          canCreate: () => true,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getKeys')
      cy.get('.kong-ui-entities-keys-list').should('be.visible')
      cy.get('.table-empty-state').should('be.visible')
      cy.getTestId('empty-state-action').should('be.visible')
    })

    it('should hide empty state and create key cta if user can not create', () => {
      interceptKM()

      cy.mount(KeyList, {
        props: {
          cacheIdentifier: `key-list-${uuidv4()}`,
          config: baseConfigKM,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getKeys')
      cy.get('.kong-ui-entities-keys-list').should('be.visible')
      cy.get('.table-empty-state').should('be.visible')
      cy.getTestId('empty-state-action').should('not.exist')
    })

    it('should handle error state', () => {
      const testHandleErrorRequest = (message?: string) => {
        cy.intercept(
          {
            method: 'GET',
            url: `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/keys*`,
          },
          {
            statusCode: 500,
            body: message ? { message } : {},
          },
        ).as('getKeys')

        cy.mount(KeyList, {
          props: {
            cacheIdentifier: `key-list-${uuidv4()}`,
            config: baseConfigKM,
            canCreate: () => false,
            canEdit: () => false,
            canDelete: () => false,
            canRetrieve: () => false,
          },
        })

        cy.wait('@getKeys')
        cy.get('.kong-ui-entities-keys-list').should('be.visible')
        cy.get('.table-error-state').should('be.visible')
        if (message) {
          cy.get('.table-error-state .empty-state-message').should('contain.text', message)
        }
      }

      testHandleErrorRequest()
      testHandleErrorRequest('Custom error message')
    })

    it('should show key items', () => {
      interceptKM({
        mockData: keys,
      })

      cy.mount(KeyList, {
        props: {
          cacheIdentifier: `key-list-${uuidv4()}`,
          config: baseConfigKM,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getKeys')
      cy.get('.kong-ui-entities-keys-list tr[data-testid="tk-kitty-key"]').should(
        'exist',
      )
      cy.get('.kong-ui-entities-keys-list tr[data-testid="key-2"]').should(
        'exist',
      )
    })

    it('should allow switching between pages', () => {
      interceptKMMultiPage({
        mockData: keys100,
      })

      cy.mount(KeyList, {
        props: {
          cacheIdentifier: `key-list-${uuidv4()}`,
          config: baseConfigKM,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      const l = '.kong-ui-entities-keys-list'
      const p = '[data-testid="table-pagination"]'

      cy.wait('@getKeysMultiPage')

      // Page #1
      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="key-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-29"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-30"]`).should('exist')

      cy.get(`${l} ${p}`).should('exist')
      cy.get(`${l} ${p} [data-testid="previous-button"]`).should(
        'have.attr',
        'disabled',
      )
      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      cy.wait('@getKeysMultiPage')

      // Page #2
      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="key-31"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-32"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-59"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-60"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="previous-button"]`).should(
        'not.have.attr',
        'disabled',
      )
      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      cy.wait('@getKeysMultiPage')

      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      // Page #4
      cy.get(`${l} tbody tr`).should('have.length', 10)
      cy.get(`${l} tbody tr[data-testid="key-91"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-92"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-99"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-100"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="previous-button"]`).should(
        'not.have.attr',
        'disabled',
      )
      cy.get(`${l} ${p} [data-testid="next-button"]`).should(
        'have.attr',
        'disabled',
      )
    })

    it('should allow picking different page sizes and persist the preference', () => {
      const cacheIdentifier = `key-list-${uuidv4()}`

      interceptKMMultiPage({
        mockData: keys100,
      })

      cy.mount(KeyList, {
        props: {
          cacheIdentifier,
          config: baseConfigKM,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })
        .then(({ wrapper }) => wrapper)
        .as('vueWrapper')

      const l = '.kong-ui-entities-keys-list'
      const p = '[data-testid="table-pagination"]'

      cy.wait('@getKeysMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="key-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-29"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-30"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).contains('30 items per page')
      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).click()
      cy.get(
        `${l} ${p} [data-testid="page-size-dropdown"] [value="15"]`,
      ).last().click()

      cy.wait('@getKeysMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 15)
      cy.get(`${l} tbody tr[data-testid="key-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-14"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-15"]`).should('exist')

      // Unmount and mount
      cy.get('@vueWrapper').then(wrapper => wrapper.unmount())
      cy.get(l).should('not.exist')
      cy.mount(KeyList, {
        props: {
          cacheIdentifier,
          config: baseConfigKM,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.get(`${l} tbody tr`).should('have.length', 15)
      cy.get(`${l} tbody tr[data-testid="key-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-14"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-15"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).contains('15 items per page')
      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).click()
      cy.get(
        `${l} ${p} [data-testid="page-size-dropdown"] [value="50"]`,
      ).last().click()

      cy.wait('@getKeysMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 50)
      cy.get(`${l} tbody tr[data-testid="key-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-49"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-50"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).contains('50 items per page')
    })
  })

  describe('Konnect', () => {
    const interceptKonnect = (params?: {
      mockData?: FetcherResponse
      alias?: string
    }) => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/keys*`,
        },
        {
          statusCode: 200,
          body: params?.mockData ?? {
            data: [],
            total: 0,
          },
        },
      ).as(params?.alias ?? 'getKeys')
    }

    const interceptKonnectMultiPage = (params?: {
      mockData?: FetcherRawResponse[]
      alias?: string
    }) => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/keys*`,
        },
        (req) => {
          const size = req.query.size ? Number(req.query.size) : 30
          const offset = req.query.offset ? Number(req.query.offset) : 0

          req.reply({
            statusCode: 200,
            body: paginate(params?.mockData ?? [], size, offset),
          })
        },
      ).as(params?.alias ?? 'getKeysMultiPage')
    }

    it('should show empty state and create key cta', () => {
      interceptKonnect()

      cy.mount(KeyList, {
        props: {
          cacheIdentifier: `key-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => true,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getKeys')
      cy.get('.kong-ui-entities-keys-list').should('be.visible')
      cy.getTestId('keys-entity-empty-state').should('be.visible')
      cy.getTestId('entity-create-button').should('be.visible')
    })

    it('should hide empty state and create key cta if user can not create', () => {
      interceptKonnect()

      cy.mount(KeyList, {
        props: {
          cacheIdentifier: `key-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getKeys')
      cy.get('.kong-ui-entities-keys-list').should('be.visible')
      cy.getTestId('keys-entity-empty-state').should('be.visible')
      cy.getTestId('entity-create-button').should('not.exist')
    })

    it('should handle error state', () => {
      const testHandleErrorRequest = (message?: string) => {
        cy.intercept(
          {
            method: 'GET',
            url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/keys*`,
          },
          {
            statusCode: 500,
            body: message ? { message } : {},
          },
        ).as('getKeys')

        cy.mount(KeyList, {
          props: {
            cacheIdentifier: `key-list-${uuidv4()}`,
            config: baseConfigKonnect,
            canCreate: () => false,
            canEdit: () => false,
            canDelete: () => false,
            canRetrieve: () => false,
          },
        })

        cy.wait('@getKeys')
        cy.get('.kong-ui-entities-keys-list').should('be.visible')
        cy.get('.table-error-state').should('be.visible')
        if (message) {
          cy.get('.table-error-state .empty-state-message').should('contain.text', message)
        }
      }

      testHandleErrorRequest()
      testHandleErrorRequest('Custom error message')
    })

    it('should show key items', () => {
      interceptKonnect({
        mockData: keys,
      })

      cy.mount(KeyList, {
        props: {
          cacheIdentifier: `key-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getKeys')
      cy.get('.kong-ui-entities-keys-list tr[data-testid="tk-kitty-key"]').should(
        'exist',
      )
      cy.get('.kong-ui-entities-keys-list tr[data-testid="key-2"]').should(
        'exist',
      )
    })

    it('should allow switching between pages', () => {
      interceptKonnectMultiPage({
        mockData: keys100,
      })

      cy.mount(KeyList, {
        props: {
          cacheIdentifier: `key-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      const l = '.kong-ui-entities-keys-list'
      const p = '[data-testid="table-pagination"]'

      cy.wait('@getKeysMultiPage')

      // Page #1
      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="key-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-29"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-30"]`).should('exist')

      cy.get(`${l} ${p}`).should('exist')
      cy.get(`${l} ${p} [data-testid="previous-button"]`).should(
        'have.attr',
        'disabled',
      )
      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      cy.wait('@getKeysMultiPage')

      // Page #2
      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="key-31"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-32"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-59"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-60"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="previous-button"]`).should(
        'not.have.attr',
        'disabled',
      )
      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      cy.wait('@getKeysMultiPage')

      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      // Page #4
      cy.get(`${l} tbody tr`).should('have.length', 10)
      cy.get(`${l} tbody tr[data-testid="key-91"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-92"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-99"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-100"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="previous-button"]`).should(
        'not.have.attr',
        'disabled',
      )
      cy.get(`${l} ${p} [data-testid="next-button"]`).should(
        'have.attr',
        'disabled',
      )
    })

    it('should allow picking different page sizes and persist the preference', () => {
      const cacheIdentifier = `key-list-${uuidv4()}`

      interceptKonnectMultiPage({
        mockData: keys100,
      })

      cy.mount(KeyList, {
        props: {
          cacheIdentifier,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })
        .then(({ wrapper }) => wrapper)
        .as('vueWrapper')

      const l = '.kong-ui-entities-keys-list'
      const p = '[data-testid="table-pagination"]'

      cy.wait('@getKeysMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="key-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-29"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-30"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).contains('30 items per page')
      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).click()
      cy.get(
        `${l} ${p} [data-testid="page-size-dropdown"] [value="15"]`,
      ).last().click()

      cy.wait('@getKeysMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 15)
      cy.get(`${l} tbody tr[data-testid="key-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-14"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-15"]`).should('exist')

      // Unmount and mount
      cy.get('@vueWrapper').then(wrapper => wrapper.unmount())
      cy.get(l).should('not.exist')
      cy.mount(KeyList, {
        props: {
          cacheIdentifier,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.get(`${l} tbody tr`).should('have.length', 15)
      cy.get(`${l} tbody tr[data-testid="key-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-14"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-15"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).contains('15 items per page')
      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).click()
      cy.get(
        `${l} ${p} [data-testid="page-size-dropdown"] [value="50"]`,
      ).last().click()

      cy.wait('@getKeysMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 50)
      cy.get(`${l} tbody tr[data-testid="key-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-49"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="key-50"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).contains('50 items per page')
    })
  })

  describe('Konnect - workspace URL building', () => {
    describe('ID lookup', () => {
      const id = '00d6b886-e8a9-445e-bab3-ecf6db908d8f'
      const baseUrl = `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/default/keys`

      // Register before the ID intercept: Cypress runs the most recently added match first
      const interceptList = () => {
        cy.intercept({ method: 'GET', url: `${baseUrl}*` }, (req) => {
          if (req.url.includes('/keys/search')) {
            throw new Error(`unexpected search request: ${req.url}`)
          }
          req.reply({ statusCode: 200, body: { data: [{
            id: 'listed-entity-id',
            name: 'listed-entity',
            kid: 'kid',
            tags: [],
          }], offset: null } })
        }).as('getList')
      }

      const mountList = () => {
        cy.mount(KeyList, {
          props: {
            cacheIdentifier: `key-list-${uuidv4()}`,
            config: { ...baseConfigKonnect, workspace: 'default' },
            canCreate: () => false,
            canEdit: () => false,
            canDelete: () => false,
            canRetrieve: () => false,
          },
        })
        cy.wait('@getList')
      }

      it('fetches a whole ID directly instead of searching', () => {
        interceptList()
        cy.intercept(
          { method: 'GET', url: `${baseUrl}/${id}*` },
          { statusCode: 200, body: {
            id,
            name: 'looked-up-entity',
            kid: 'kid',
            tags: [],
          } },
        ).as('getById')
        mountList()

        cy.get('.kong-ui-entity-filter-input input')
          .should('have.attr', 'placeholder', 'Filter by name or exact ID')
          .type(id)
        cy.wait('@getById').its('request.url').should((url: string) => {
          const { pathname, searchParams } = new URL(url)
          expect(pathname.endsWith(`/core-entities/default/keys/${id}`)).to.equal(true)
          expect(searchParams.has('filter[name][contains]')).to.equal(false)
        })
        cy.get('.kong-ui-entities-keys-list tbody').should('contain.text', 'looked-up-entity')
        cy.get('.kong-ui-entities-keys-list tbody').should('not.contain.text', 'listed-entity')
      })

      it('shows no results when the ID does not exist', () => {
        interceptList()
        cy.intercept(
          { method: 'GET', url: `${baseUrl}/${id}*` },
          { statusCode: 404, body: { message: 'Not found' } },
        ).as('getById')
        mountList()

        cy.get('.kong-ui-entity-filter-input input').type(id)
        cy.wait('@getById')
        cy.get('.kong-ui-entities-keys-list').should('contain.text', 'No results found')
      })

      it('searches by name for a partial ID', () => {
        interceptList()
        cy.intercept(
          { method: 'GET', url: `${baseUrl}/search*` },
          { statusCode: 200, body: { data: [], offset: null } },
        ).as('search')
        mountList()

        cy.get('.kong-ui-entity-filter-input input').type(id.slice(0, 8))
        cy.wait('@search').its('request.url').should((url: string) => {
          expect(new URL(url).searchParams.get('filter[name][contains]')).to.equal(id.slice(0, 8))
        })
      })
    })

    it('uses workspace-scoped URL when fetching with workspace', () => {
      const configWithWorkspace = { ...baseConfigKonnect, workspace: 'default' }
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/default/keys*`,
        },
        { statusCode: 200, body: { data: [], total: 0 } },
      ).as('getWithWorkspace')

      cy.mount(KeyList, {
        props: {
          cacheIdentifier: `key-list-${uuidv4()}`,
          config: configWithWorkspace,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getWithWorkspace')
      cy.get('.kong-ui-entities-keys-list').should('be.visible')
    })

    it('uses non-default workspace name in fetch URL', () => {
      const configWithWorkspace = { ...baseConfigKonnect, workspace: 'my-workspace' }
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/my-workspace/keys*`,
        },
        { statusCode: 200, body: { data: [], total: 0 } },
      ).as('getWithMyWorkspace')

      cy.mount(KeyList, {
        props: {
          cacheIdentifier: `key-list-${uuidv4()}`,
          config: configWithWorkspace,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getWithMyWorkspace')
      cy.get('.kong-ui-entities-keys-list').should('be.visible')
    })

    it('omits workspace segment when workspace is not provided', () => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/keys*`,
        },
        { statusCode: 200, body: { data: [], total: 0 } },
      ).as('getNoWorkspace')

      cy.mount(KeyList, {
        props: {
          cacheIdentifier: `key-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getNoWorkspace')
      cy.get('.kong-ui-entities-keys-list').should('be.visible')
    })

    const searchCases = [
      { title: 'with workspace', workspace: 'default', path: 'core-entities/default/keys' },
      { title: 'without workspace', workspace: undefined, path: 'core-entities/keys' },
    ]

    searchCases.forEach(({ title, workspace, path }) => {
      it(`uses the search URL when filtering ${title}`, () => {
        const baseUrl = `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/${path}`

        cy.intercept(
          { method: 'GET', url: `${baseUrl}*` },
          (req) => {
            if (!req.url.includes('/keys/search')) {
              req.reply({ statusCode: 200, body: keys })
            }
          },
        ).as('getList')

        cy.intercept(
          { method: 'GET', url: `${baseUrl}/search*` },
          { statusCode: 200, body: { data: [{ id: 'search-hit-id', name: 'search-hit' }], offset: null } },
        ).as('search')

        cy.mount(KeyList, {
          props: {
            cacheIdentifier: `key-list-${uuidv4()}`,
            config: { ...baseConfigKonnect, workspace },
            canCreate: () => false,
            canEdit: () => false,
            canDelete: () => false,
            canRetrieve: () => false,
          },
        })

        cy.wait('@getList')
        cy.get('.kong-ui-entity-filter-input input')
          .should('have.attr', 'placeholder', 'Filter by name or exact ID')
          .type('search-hit')
        cy.wait('@search').its('request.url').should((url: string) => {
          // Parse instead of matching the raw string: the url builder re-serializes
          // the url, so `filter[name][contains]` arrives percent-encoded
          const { pathname, searchParams } = new URL(url)
          expect(pathname.endsWith(`${path}/search`)).to.equal(true)
          expect(searchParams.get('filter[name][contains]')).to.equal('search-hit')
        })
        cy.get('.kong-ui-entities-keys-list tbody').should('contain.text', 'search-hit')
      })
    })

    it('keeps the exact lookup when isExactMatch is set', () => {
      const baseUrl = `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/keys`

      cy.intercept(
        { method: 'GET', url: `${baseUrl}*` },
        (req) => {
          if (req.url.includes('/keys/search')) {
            throw new Error(`unexpected search request: ${req.url}`)
          }
          req.reply({ statusCode: 200, body: keys })
        },
      ).as('getList')

      cy.intercept(
        { method: 'GET', url: `${baseUrl}/search-hit*` },
        { statusCode: 200, body: { id: 'search-hit-id', name: 'search-hit' } },
      ).as('getExact')

      cy.mount(KeyList, {
        props: {
          cacheIdentifier: `key-list-${uuidv4()}`,
          config: { ...baseConfigKonnect, isExactMatch: true },
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getList')
      cy.get('.kong-ui-entity-filter-input input')
        .should('have.attr', 'placeholder', 'Filter by exact name or ID')
        .type('search-hit')
      cy.wait('@getExact').its('request.url').should('match', /\/core-entities\/keys\/search-hit(\?|$)/)
    })

    it('does not search the keys of a key set', () => {
      const keySetId = 'key-set-1'
      const baseUrl = `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities`

      cy.intercept({ method: 'GET', url: `${baseUrl}/keys/search*` }, () => {
        throw new Error('unexpected search request')
      })
      cy.intercept(
        { method: 'GET', url: `${baseUrl}/key-sets/${keySetId}/keys*` },
        { statusCode: 200, body: keys },
      ).as('getKeySetKeys')

      cy.mount(KeyList, {
        props: {
          cacheIdentifier: `key-list-${uuidv4()}`,
          config: { ...baseConfigKonnect, keySetId },
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getKeySetKeys')
      cy.get('.kong-ui-entity-filter-input input').type('search-hit')
      cy.wait('@getKeySetKeys').its('request.url').should('include', `/key-sets/${keySetId}/keys`)
    })
  })
})

describe('<KeyList /> - managed_by column', () => {
  const managedByColumnClass = '.kong-ui-entities-keys-list'

  const keysWithManagedBy: FetcherRawResponse = {
    ...keys,
    data: keys.data.map(row => ({
      ...row,
      managed_by: { service: 'gw-manager' },
    })),
  }

  const mountList = (options: { managedByEnabled?: boolean } = {}) => {
    cy.mount(KeyList, {
      props: {
        cacheIdentifier: `key-list-managed-by-${uuidv4()}`,
        config: baseConfigKonnect,
        canCreate: () => false,
        canEdit: () => false,
        canDelete: () => false,
        canRetrieve: () => false,
      },
      global: options.managedByEnabled
        ? {
          plugins: [{
            install: (app: App) => app.provide(ENTITIES_FEATURE_FLAGS.MANAGED_BY, true),
          }],
        }
        : undefined,
    })
  }

  beforeEach(() => {
    cy.on('uncaught:exception', err => !err.message.includes('ResizeObserver loop limit exceeded'))
    cy.intercept(
      {
        method: 'GET',
        url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/keys*`,
      },
      {
        statusCode: 200,
        body: keysWithManagedBy,
      },
    )
  })

  it('omits the managed_by column entirely while the flag is off', () => {
    mountList()

    cy.get(`${managedByColumnClass} thead th`).should('contain.text', 'Name')
    cy.get(`${managedByColumnClass} thead th`).should('not.contain.text', 'Managed By')
    cy.getTestId('column-visibility-menu-button').click()
    cy.getTestId('column-visibility-menu-item-managed_by').should('not.exist')
  })

  it('offers managed_by in the visibility menu but keeps it hidden while the flag is on', () => {
    mountList({ managedByEnabled: true })

    cy.get(`${managedByColumnClass} thead th`).should('contain.text', 'Name')
    cy.get(`${managedByColumnClass} thead th`).should('not.contain.text', 'Managed By')
    cy.getTestId('column-visibility-menu-button').click()
    cy.getTestId('column-visibility-menu-item-managed_by').should('exist').and('contain.text', 'Managed By')
  })

  it('shows the managed_by label once the column is toggled on', () => {
    mountList({ managedByEnabled: true })

    cy.getTestId('column-visibility-menu-button').click()
    cy.getTestId('column-visibility-menu-item-managed_by').click()
    cy.getTestId('apply-button').click()
    cy.get(`${managedByColumnClass} thead th`).should('contain.text', 'Managed By')
    cy.getTestId('managed_by').should('contain.text', 'Konnect UI')
  })
})