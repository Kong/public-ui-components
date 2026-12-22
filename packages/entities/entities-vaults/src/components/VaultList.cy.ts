// Cypress component test spec file
import VaultList from './VaultList.vue'
import type { FetcherResponse } from '@kong-ui-public/entities-shared'
import { ENTITIES_FEATURE_FLAGS } from '@kong-ui-public/entities-shared'
import type { FetcherRawResponse } from '../../fixtures/mockData'
import {
  paginate,
  vaults,
  vaults100,
  aiGatewayVaultsResponse,
} from '../../fixtures/mockData'
import type { KongManagerVaultListConfig, KonnectVaultListConfig } from '../types'
import type { App } from 'vue'
import type { Router } from 'vue-router'
import { createMemoryHistory, createRouter } from 'vue-router'
import { v4 as uuidv4 } from 'uuid'

const viewRoute = 'view-route'
const editRoute = 'edit-route'
const createRoute = 'create-route'

const baseConfigKonnect: KonnectVaultListConfig = {
  app: 'konnect',
  controlPlaneId: '1234-abcd-ilove-cats',
  apiBaseUrl: '/us/kong-api',
  createRoute,
  getViewRoute: () => viewRoute,
  getEditRoute: () => editRoute,
}

const baseConfigKM: KongManagerVaultListConfig = {
  app: 'kongManager',
  workspace: 'default',
  apiBaseUrl: '/kong-manager',
  isExactMatch: false,
  filterSchema: {},
  createRoute,
  getViewRoute: () => viewRoute,
  getEditRoute: () => editRoute,
}

describe('<VaultList />', () => {
  describe('actions', () => {
    // Create a new router instance for each test
    let router: Router

    beforeEach(() => {
      // Initialize a new router before each test
      router = createRouter({
        routes: [
          { path: '/', name: 'list-vault', component: { template: '<div>ListPage</div>' } },
          { path: `/${viewRoute}`, name: viewRoute, component: { template: '<div>DetailPage</div>' } },
        ],
        history: createMemoryHistory(),
      })

      // Mock data for each test in this block; doesn't matter if we use KM or Konnect
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/vaults*`,
        },
        {
          statusCode: 200,
          body: vaults,
        },
      )
    })

    it('should always show the Copy ID action', () => {
      cy.mount(VaultList, {
        props: {
          cacheIdentifier: `vault-list-${uuidv4()}`,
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

          cy.mount(VaultList, {
            props: {
              cacheIdentifier: `vault-list-${uuidv4()}`,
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
          cy.mount(VaultList, {
            props: {
              cacheIdentifier: `vault-list-${uuidv4()}`,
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
          cy.mount(VaultList, {
            props: {
              cacheIdentifier: `vault-list-${uuidv4()}`,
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
          cy.mount(VaultList, {
            props: {
              cacheIdentifier: `vault-list-${uuidv4()}`,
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
          url: `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/vaults*`,
        },
        {
          statusCode: 200,
          body: params?.mockData ?? {
            data: [],
            total: 0,
          },
        },
      ).as(params?.alias ?? 'getVaults')
    }

    const interceptKMMultiPage = (params?: {
      mockData?: FetcherRawResponse[]
      alias?: string
    }) => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/vaults*`,
        },
        (req) => {
          const size = req.query.size ? Number(req.query.size) : 30
          const offset = req.query.offset ? Number(req.query.offset) : 0

          req.reply({
            statusCode: 200,
            body: paginate(params?.mockData ?? [], size, offset),
          })
        },
      ).as(params?.alias ?? 'getVaultsMultiPage')
    }

    it('should show empty state and create vault cta', () => {
      interceptKM()

      cy.mount(VaultList, {
        props: {
          cacheIdentifier: `vault-list-${uuidv4()}`,
          config: baseConfigKM,
          canCreate: () => true,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getVaults')
      cy.get('.kong-ui-entities-vaults-list').should('be.visible')
      cy.get('.table-empty-state').should('be.visible')
      cy.getTestId('empty-state-action').should('be.visible')
    })

    it('should hide empty state and create vault cta if user can not create', () => {
      interceptKM()

      cy.mount(VaultList, {
        props: {
          cacheIdentifier: `vault-list-${uuidv4()}`,
          config: baseConfigKM,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getVaults')
      cy.get('.kong-ui-entities-vaults-list').should('be.visible')
      cy.get('.table-empty-state').should('be.visible')
      cy.getTestId('empty-state-action').should('not.exist')
    })

    it('should handle error state', () => {
      const testHandleErrorRequest = (message?: string) => {
        cy.intercept(
          {
            method: 'GET',
            url: `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/vaults*`,
          },
          {
            statusCode: 500,
            body: message ? { message } : {},
          },
        ).as('getVaults')

        cy.mount(VaultList, {
          props: {
            cacheIdentifier: `vault-list-${uuidv4()}`,
            config: baseConfigKM,
            canCreate: () => false,
            canEdit: () => false,
            canDelete: () => false,
            canRetrieve: () => false,
          },
        })

        cy.wait('@getVaults')
        cy.get('.kong-ui-entities-vaults-list').should('be.visible')
        cy.get('.table-error-state').should('be.visible')
        if (message) {
          cy.get('.table-error-state .empty-state-message').should('contain.text', message)
        }
      }

      testHandleErrorRequest()
      testHandleErrorRequest('Custom error message')
    })

    it('should show vault items', () => {
      interceptKM({
        mockData: vaults,
      })

      cy.mount(VaultList, {
        props: {
          cacheIdentifier: `vault-list-${uuidv4()}`,
          config: baseConfigKM,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getVaults')
      cy.get('.kong-ui-entities-vaults-list tr[data-testid="vault-1"]').should(
        'exist',
      )
      cy.get('.kong-ui-entities-vaults-list tr[data-testid="vault-2"]').should(
        'exist',
      )
    })

    it('should allow switching between pages', () => {
      interceptKMMultiPage({
        mockData: vaults100,
      })

      cy.mount(VaultList, {
        props: {
          cacheIdentifier: `vault-list-${uuidv4()}`,
          config: baseConfigKM,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      const l = '.kong-ui-entities-vaults-list'
      const p = '[data-testid="table-pagination"]'

      cy.wait('@getVaultsMultiPage')

      // Page #1
      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="vault-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-29"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-30"]`).should('exist')

      cy.get(`${l} ${p}`).should('exist')
      cy.get(`${l} ${p} [data-testid="previous-button"]`).should(
        'have.attr',
        'disabled',
      )
      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      cy.wait('@getVaultsMultiPage')

      // Page #2
      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="vault-31"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-32"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-59"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-60"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="previous-button"]`).should(
        'not.have.attr',
        'disabled',
      )
      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      cy.wait('@getVaultsMultiPage')

      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      // Page #4
      cy.get(`${l} tbody tr`).should('have.length', 10)
      cy.get(`${l} tbody tr[data-testid="vault-91"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-92"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-99"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-100"]`).should('exist')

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
      const cacheIdentifier = `vault-list-${uuidv4()}`

      interceptKMMultiPage({
        mockData: vaults100,
      })

      cy.mount(VaultList, {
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

      const l = '.kong-ui-entities-vaults-list'
      const p = '[data-testid="table-pagination"]'

      cy.wait('@getVaultsMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="vault-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-29"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-30"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).contains('30 items per page')
      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).click()
      cy.get(
        `${l} ${p} [data-testid="page-size-dropdown"] [value="15"]`,
      ).last().click()

      cy.wait('@getVaultsMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 15)
      cy.get(`${l} tbody tr[data-testid="vault-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-14"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-15"]`).should('exist')

      // Unmount and mount
      cy.get('@vueWrapper').then(wrapper => wrapper.unmount())
      cy.get(l).should('not.exist')
      cy.mount(VaultList, {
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
      cy.get(`${l} tbody tr[data-testid="vault-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-14"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-15"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).contains('15 items per page')
      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).click()
      cy.get(
        `${l} ${p} [data-testid="page-size-dropdown"] [value="50"]`,
      ).last().click()

      cy.wait('@getVaultsMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 50)
      cy.get(`${l} tbody tr[data-testid="vault-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-49"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-50"]`).should('exist')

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
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/vaults*`,
        },
        {
          statusCode: 200,
          body: params?.mockData ?? {
            data: [],
            total: 0,
          },
        },
      ).as(params?.alias ?? 'getVaults')
    }

    const interceptKonnectMultiPage = (params?: {
      mockData?: FetcherRawResponse[]
      alias?: string
    }) => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/vaults*`,
        },
        (req) => {
          const size = req.query.size ? Number(req.query.size) : 30
          const offset = req.query.offset ? Number(req.query.offset) : 0

          req.reply({
            statusCode: 200,
            body: paginate(params?.mockData ?? [], size, offset),
          })
        },
      ).as(params?.alias ?? 'getVaultsMultiPage')
    }

    it('should show empty state and create vault cta', () => {
      interceptKonnect()

      cy.mount(VaultList, {
        props: {
          cacheIdentifier: `vault-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => true,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getVaults')
      cy.get('.kong-ui-entities-vaults-list').should('be.visible')
      cy.getTestId('vaults-entity-empty-state').should('be.visible')
      cy.getTestId('entity-create-button').should('be.visible')
    })

    it('should hide empty state and create vault cta if user can not create', () => {
      interceptKonnect()

      cy.mount(VaultList, {
        props: {
          cacheIdentifier: `vault-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getVaults')
      cy.get('.kong-ui-entities-vaults-list').should('be.visible')
      cy.getTestId('vaults-entity-empty-state').should('be.visible')
      cy.getTestId('entity-create-button').should('not.exist')
    })

    it('should handle error state', () => {
      const testHandleErrorRequest = (message?: string) => {
        cy.intercept(
          {
            method: 'GET',
            url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/vaults*`,
          },
          {
            statusCode: 500,
            body: message ? { message } : {},
          },
        ).as('getVaults')

        cy.mount(VaultList, {
          props: {
            cacheIdentifier: `vault-list-${uuidv4()}`,
            config: baseConfigKonnect,
            canCreate: () => false,
            canEdit: () => false,
            canDelete: () => false,
            canRetrieve: () => false,
          },
        })

        cy.wait('@getVaults')
        cy.get('.kong-ui-entities-vaults-list').should('be.visible')
        cy.get('.table-error-state').should('be.visible')
        if (message) {
          cy.get('.table-error-state .empty-state-message').should('contain.text', message)
        }
      }

      testHandleErrorRequest()
      testHandleErrorRequest('Custom error message')
    })

    it('should show vault items', () => {
      interceptKonnect({
        mockData: vaults,
      })

      cy.mount(VaultList, {
        props: {
          cacheIdentifier: `vault-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getVaults')
      cy.get('.kong-ui-entities-vaults-list tr[data-testid="vault-1"]').should(
        'exist',
      )
      cy.get('.kong-ui-entities-vaults-list tr[data-testid="vault-2"]').should(
        'exist',
      )
    })

    it('should allow switching between pages', () => {
      interceptKonnectMultiPage({
        mockData: vaults100,
      })

      cy.mount(VaultList, {
        props: {
          cacheIdentifier: `vault-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      const l = '.kong-ui-entities-vaults-list'
      const p = '[data-testid="table-pagination"]'

      cy.wait('@getVaultsMultiPage')

      // Page #1
      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="vault-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-29"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-30"]`).should('exist')

      cy.get(`${l} ${p}`).should('exist')
      cy.get(`${l} ${p} [data-testid="previous-button"]`).should(
        'have.attr',
        'disabled',
      )
      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      cy.wait('@getVaultsMultiPage')

      // Page #2
      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="vault-31"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-32"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-59"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-60"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="previous-button"]`).should(
        'not.have.attr',
        'disabled',
      )
      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      cy.wait('@getVaultsMultiPage')

      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      // Page #4
      cy.get(`${l} tbody tr`).should('have.length', 10)
      cy.get(`${l} tbody tr[data-testid="vault-91"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-92"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-99"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-100"]`).should('exist')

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
      const cacheIdentifier = `vault-list-${uuidv4()}`

      interceptKonnectMultiPage({
        mockData: vaults100,
      })

      cy.mount(VaultList, {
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

      const l = '.kong-ui-entities-vaults-list'
      const p = '[data-testid="table-pagination"]'

      cy.wait('@getVaultsMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="vault-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-29"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-30"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).contains('30 items per page')
      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).click()
      cy.get(
        `${l} ${p} [data-testid="page-size-dropdown"] [value="15"]`,
      ).last().click()

      cy.wait('@getVaultsMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 15)
      cy.get(`${l} tbody tr[data-testid="vault-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-14"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-15"]`).should('exist')

      // Unmount and mount
      cy.get('@vueWrapper').then(wrapper => wrapper.unmount())
      cy.get(l).should('not.exist')
      cy.mount(VaultList, {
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
      cy.get(`${l} tbody tr[data-testid="vault-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-14"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-15"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).contains('15 items per page')
      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).click()
      cy.get(
        `${l} ${p} [data-testid="page-size-dropdown"] [value="50"]`,
      ).last().click()

      cy.wait('@getVaultsMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 50)
      cy.get(`${l} tbody tr[data-testid="vault-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-49"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="vault-50"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).contains('50 items per page')
    })
  })

  describe('Konnect - workspace URL building', () => {
    describe('ID lookup', () => {
      const id = '00d6b886-e8a9-445e-bab3-ecf6db908d8f'
      const baseUrl = `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/default/vaults`

      // Register before the ID intercept: Cypress runs the most recently added match first
      const interceptList = () => {
        cy.intercept({ method: 'GET', url: `${baseUrl}*` }, (req) => {
          if (req.url.includes('/vaults/search')) {
            throw new Error(`unexpected search request: ${req.url}`)
          }
          req.reply({ statusCode: 200, body: { data: [{
            id: 'listed-entity-id',
            name: 'env',
            prefix: 'listed-entity',
            config: {},
            tags: [],
          }], offset: null } })
        }).as('getList')
      }

      const mountList = () => {
        cy.mount(VaultList, {
          props: {
            cacheIdentifier: `vault-list-${uuidv4()}`,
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
            name: 'env',
            prefix: 'looked-up-entity',
            config: {},
            tags: [],
          } },
        ).as('getById')
        mountList()

        cy.get('.kong-ui-entity-filter-input input')
          .should('have.attr', 'placeholder', 'Filter by prefix or exact ID')
          .type(id)
        cy.wait('@getById').its('request.url').should((url: string) => {
          const { pathname, searchParams } = new URL(url)
          expect(pathname.endsWith(`/core-entities/default/vaults/${id}`)).to.equal(true)
          expect(searchParams.has('filter[name][contains]')).to.equal(false)
        })
        cy.get('.kong-ui-entities-vaults-list tbody').should('contain.text', 'looked-up-entity')
        cy.get('.kong-ui-entities-vaults-list tbody').should('not.contain.text', 'listed-entity')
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
        cy.get('.kong-ui-entities-vaults-list').should('contain.text', 'No results found')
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
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/default/vaults*`,
        },
        { statusCode: 200, body: { data: [], total: 0 } },
      ).as('getWithWorkspace')

      cy.mount(VaultList, {
        props: {
          cacheIdentifier: `vault-list-${uuidv4()}`,
          config: configWithWorkspace,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getWithWorkspace')
      cy.get('.kong-ui-entities-vaults-list').should('be.visible')
    })

    it('uses non-default workspace name in fetch URL', () => {
      const configWithWorkspace = { ...baseConfigKonnect, workspace: 'my-workspace' }
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/my-workspace/vaults*`,
        },
        { statusCode: 200, body: { data: [], total: 0 } },
      ).as('getWithMyWorkspace')

      cy.mount(VaultList, {
        props: {
          cacheIdentifier: `vault-list-${uuidv4()}`,
          config: configWithWorkspace,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getWithMyWorkspace')
      cy.get('.kong-ui-entities-vaults-list').should('be.visible')
    })

    it('omits workspace segment when workspace is not provided', () => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/vaults*`,
        },
        { statusCode: 200, body: { data: [], total: 0 } },
      ).as('getNoWorkspace')

      cy.mount(VaultList, {
        props: {
          cacheIdentifier: `vault-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getNoWorkspace')
      cy.get('.kong-ui-entities-vaults-list').should('be.visible')
    })

    it('includes workspace in config-store DELETE URL when deleting a Konnect vault', () => {
      const konnectConfigStoreId = 'test-config-store-id'
      const configWithWorkspace = { ...baseConfigKonnect, workspace: 'default' }
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/default/vaults*`,
        },
        {
          statusCode: 200,
          body: {
            data: [{
              id: '1',
              name: 'konnect',
              prefix: 'konnect-vault',
              config: { config_store_id: konnectConfigStoreId },
            }],
            total: 1,
          },
        },
      ).as('getVaultsWithWorkspace')
      cy.intercept(
        {
          method: 'DELETE',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/default/vaults/1`,
        },
        { statusCode: 204 },
      ).as('deleteVaultWithWorkspace')
      cy.intercept(
        {
          method: 'DELETE',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/default/config-stores/${konnectConfigStoreId}*`,
        },
        { statusCode: 204 },
      ).as('deleteConfigStoreWithWorkspace')

      cy.mount(VaultList, {
        props: {
          cacheIdentifier: `vault-list-${uuidv4()}`,
          config: configWithWorkspace,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => true,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getVaultsWithWorkspace')
      cy.getTestId('row-actions-dropdown-trigger').eq(0).click()
      cy.getTestId('action-entity-delete').click()
      cy.getTestId('confirmation-input').type('konnect-vault')
      cy.getTestId('modal-action-button').click()
      cy.wait('@deleteVaultWithWorkspace')
      cy.wait('@deleteConfigStoreWithWorkspace')
    })

    it('omits workspace in config-store DELETE URL when workspace is not provided', () => {
      const konnectConfigStoreId = 'test-config-store-id'
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/vaults*`,
        },
        {
          statusCode: 200,
          body: {
            data: [{
              id: '1',
              name: 'konnect',
              prefix: 'konnect-vault',
              config: { config_store_id: konnectConfigStoreId },
            }],
            total: 1,
          },
        },
      ).as('getVaultsNoWorkspace')
      cy.intercept(
        {
          method: 'DELETE',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/vaults/1`,
        },
        { statusCode: 204 },
      ).as('deleteVaultNoWorkspace')
      cy.intercept(
        {
          method: 'DELETE',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/config-stores/${konnectConfigStoreId}*`,
        },
        { statusCode: 204 },
      ).as('deleteConfigStoreNoWorkspace')

      cy.mount(VaultList, {
        props: {
          cacheIdentifier: `vault-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => true,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getVaultsNoWorkspace')
      cy.getTestId('row-actions-dropdown-trigger').eq(0).click()
      cy.getTestId('action-entity-delete').click()
      cy.getTestId('confirmation-input').type('konnect-vault')
      cy.getTestId('modal-action-button').click()
      cy.wait('@deleteVaultNoWorkspace')
      cy.wait('@deleteConfigStoreNoWorkspace')
    })

    const searchCases = [
      { title: 'with workspace', workspace: 'default', path: 'core-entities/default/vaults' },
      { title: 'without workspace', workspace: undefined, path: 'core-entities/vaults' },
    ]

    searchCases.forEach(({ title, workspace, path }) => {
      it(`uses the search URL when filtering ${title}`, () => {
        const baseUrl = `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/${path}`

        cy.intercept(
          { method: 'GET', url: `${baseUrl}*` },
          (req) => {
            if (!req.url.includes('/vaults/search')) {
              req.reply({ statusCode: 200, body: vaults })
            }
          },
        ).as('getList')

        cy.intercept(
          { method: 'GET', url: `${baseUrl}/search*` },
          { statusCode: 200, body: { data: [{ id: 'search-hit-id', prefix: 'search-hit' }], offset: null } },
        ).as('search')

        cy.mount(VaultList, {
          props: {
            cacheIdentifier: `vault-list-${uuidv4()}`,
            config: { ...baseConfigKonnect, workspace },
            canCreate: () => false,
            canEdit: () => false,
            canDelete: () => false,
            canRetrieve: () => false,
          },
        })

        cy.wait('@getList')
        cy.get('.kong-ui-entity-filter-input input')
          .should('have.attr', 'placeholder', 'Filter by prefix or exact ID')
          .type('search-hit')
        cy.wait('@search').its('request.url').should((url: string) => {
          // Parse instead of matching the raw string: the url builder re-serializes
          // the url, so `filter[name][contains]` arrives percent-encoded
          const { pathname, searchParams } = new URL(url)
          expect(pathname.endsWith(`${path}/search`)).to.equal(true)
          expect(searchParams.get('filter[name][contains]')).to.equal('search-hit')
        })
        cy.get('.kong-ui-entities-vaults-list tbody').should('contain.text', 'search-hit')
      })
    })

    it('keeps the exact lookup when isExactMatch is set', () => {
      const baseUrl = `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/vaults`

      cy.intercept(
        { method: 'GET', url: `${baseUrl}*` },
        (req) => {
          if (req.url.includes('/vaults/search')) {
            throw new Error(`unexpected search request: ${req.url}`)
          }
          req.reply({ statusCode: 200, body: vaults })
        },
      ).as('getList')

      cy.intercept(
        { method: 'GET', url: `${baseUrl}/search-hit*` },
        { statusCode: 200, body: { id: 'search-hit-id', name: 'env', prefix: 'search-hit' } },
      ).as('getExact')

      cy.mount(VaultList, {
        props: {
          cacheIdentifier: `vault-list-${uuidv4()}`,
          config: { ...baseConfigKonnect, isExactMatch: true },
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getList')
      cy.get('.kong-ui-entity-filter-input input')
        .should('have.attr', 'placeholder', 'Filter by exact prefix or ID')
        .type('search-hit')
      cy.wait('@getExact').its('request.url').should('match', /\/core-entities\/vaults\/search-hit(\?|$)/)
    })
  })

  describe('Konnect - config store deletion', () => {
    const baseUrl = `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}`
    const konnectVault = (id: string) => ({
      id,
      name: 'konnect',
      prefix: `konnect-vault-${id}`,
      config: { config_store_id: 'store-1' },
    })

    const deleteFirstVault = ({ allVaults = {}, deleteConfigStoreStatus = 204 }: {
      allVaults?: { statusCode?: number, body?: object }
      deleteConfigStoreStatus?: number
    }) => {
      cy.intercept('GET', `${baseUrl}/core-entities/vaults*`, { body: { data: [konnectVault('1')] } }).as('getVaults')
      cy.intercept(
        { method: 'GET', pathname: `${baseUrl}/core-entities/vaults`, query: { size: '1000' } },
        { body: { data: [konnectVault('1')] }, ...allVaults },
      ).as('getAllVaults')
      cy.intercept('DELETE', `${baseUrl}/core-entities/vaults/1`, { statusCode: 204 }).as('deleteVault')
      cy.intercept('DELETE', `${baseUrl}/config-stores/store-1*`, { statusCode: deleteConfigStoreStatus }).as('deleteConfigStore')

      cy.mount(VaultList, {
        props: {
          cacheIdentifier: `vault-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => true,
          canRetrieve: () => false,
          'onDelete:success': cy.spy().as('onDeleteSuccess'),
          onError: cy.spy().as('onError'),
        },
      })

      cy.wait('@getVaults')
      cy.getTestId('row-actions-dropdown-trigger').eq(0).click()
      cy.getTestId('action-entity-delete').click()
      cy.getTestId('confirmation-input').type('konnect-vault-1')
      cy.getTestId('modal-action-button').click()
      cy.wait('@getAllVaults')
    }

    it('keeps the config store when another vault shares it', () => {
      deleteFirstVault({ allVaults: { body: { data: [konnectVault('1'), konnectVault('2')] } } })

      cy.wait('@deleteVault')
      cy.get('@onDeleteSuccess').should('have.been.calledOnceWith', Cypress.sinon.match({ id: '1' }), undefined)
      cy.get('@deleteConfigStore.all').should('have.length', 0)
    })

    it('deletes nothing when it cannot check if the config store is shared', () => {
      deleteFirstVault({ allVaults: { statusCode: 500, body: { message: 'list failed' } } })

      cy.get('.kong-ui-entity-delete-error').should('contain.text', 'list failed')
      cy.get('@onError').should('have.been.calledOnce')
      cy.get('@onDeleteSuccess').should('not.have.been.called')
      cy.get('@deleteVault.all').should('have.length', 0)
      cy.get('@deleteConfigStore.all').should('have.length', 0)
    })

    it('reports a config store that could not be deleted', () => {
      deleteFirstVault({ deleteConfigStoreStatus: 500 })

      cy.wait('@deleteConfigStore')
      cy.get('@onDeleteSuccess').should('have.been.calledOnceWith', Cypress.sinon.match({ id: '1' }), 'store-1')
      cy.get('@onError').should('not.have.been.called')
    })
  })

  describe('Kong AI Gateway', () => {
    const aiGatewayId = 'ai-gw-1234'
    const baseConfigAiGateway: KonnectVaultListConfig = {
      ...baseConfigKonnect,
      apiType: 'aiGateway',
      aiGatewayId,
    }
    const aiVaultsUrl = `${baseConfigAiGateway.apiBaseUrl}/v1/ai-gateways/${aiGatewayId}/vaults`

    it('fetches from the AI Gateway URL and renders normalized rows (prefix from name, type as vault type)', () => {
      cy.intercept(
        { method: 'GET', url: `${aiVaultsUrl}*` },
        { statusCode: 200, body: aiGatewayVaultsResponse },
      ).as('getAiVaults')

      cy.mount(VaultList, {
        props: {
          cacheIdentifier: `vault-list-${uuidv4()}`,
          config: baseConfigAiGateway,
          canCreate: () => true,
          canEdit: () => true,
          canDelete: () => true,
          canRetrieve: () => true,
        },
      })

      cy.wait('@getAiVaults')
      // identifier (API `name`) shown in the prefix column
      cy.get('td').contains('hcv-1').should('be.visible')
      cy.get('td').contains('kv-1').should('be.visible')
      // provider (API `type`) shown in the vault-type ("name") column
      cy.get('td').contains('konnect').should('be.visible')
      // tags column is hidden in AI Gateway mode
      cy.get('th').contains('Tags').should('not.exist')
    })

    it('deletes a vault via the AI Gateway URL (and its config store for konnect vaults)', () => {
      cy.intercept(
        { method: 'GET', url: `${aiVaultsUrl}*` },
        { statusCode: 200, body: aiGatewayVaultsResponse },
      ).as('getAiVaults')
      cy.intercept(
        { method: 'DELETE', url: `${aiVaultsUrl}/*` },
        { statusCode: 204 },
      ).as('deleteAiVault')
      cy.intercept(
        { method: 'DELETE', url: `${baseConfigAiGateway.apiBaseUrl}/v1/ai-gateways/${aiGatewayId}/config-stores/*` },
        { statusCode: 204 },
      ).as('deleteConfigStore')

      cy.mount(VaultList, {
        props: {
          cacheIdentifier: `vault-list-${uuidv4()}`,
          config: baseConfigAiGateway,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => true,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getAiVaults')
      // The konnect-provider vault (kv-1) is the 3rd row; delete it to also hit the config store
      cy.getTestId('row-actions-dropdown-trigger').eq(2).click()
      cy.getTestId('action-entity-delete').filter(':visible').click()
      cy.getTestId('confirmation-input').type('kv-1')
      cy.getTestId('modal-action-button').click()
      cy.wait('@deleteAiVault')
      cy.wait('@deleteConfigStore')
    })
  })
})

describe('<VaultList /> - managed_by column', () => {
  const managedByColumnClass = '.kong-ui-entities-vaults-list'

  const vaultsWithManagedBy: FetcherRawResponse = {
    ...vaults,
    data: vaults.data.map(row => ({
      ...row,
      managed_by: { service: 'gw-manager' },
    })),
  }

  const mountList = (options: { managedByEnabled?: boolean } = {}) => {
    cy.mount(VaultList, {
      props: {
        cacheIdentifier: `vault-list-managed-by-${uuidv4()}`,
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
        url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/vaults*`,
      },
      {
        statusCode: 200,
        body: vaultsWithManagedBy,
      },
    )
  })

  it('omits the managed_by column entirely while the flag is off', () => {
    mountList()

    cy.get(`${managedByColumnClass} thead th`).should('contain.text', 'Prefix')
    cy.get(`${managedByColumnClass} thead th`).should('not.contain.text', 'Managed By')
    cy.getTestId('column-visibility-menu-button').click()
    cy.getTestId('column-visibility-menu-item-managed_by').should('not.exist')
  })

  it('offers managed_by in the visibility menu but keeps it hidden while the flag is on', () => {
    mountList({ managedByEnabled: true })

    cy.get(`${managedByColumnClass} thead th`).should('contain.text', 'Prefix')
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
