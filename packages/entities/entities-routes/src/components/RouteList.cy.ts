// Cypress component test spec file
import type { FetcherResponse } from '@kong-ui-public/entities-shared'
import { ENTITIES_FEATURE_FLAGS } from '@kong-ui-public/entities-shared'
import type { App } from 'vue'
import { v4 as uuidv4 } from 'uuid'
import type { Router } from 'vue-router'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { FetcherRawResponse } from '../../fixtures/mockData'
import {
  paginate,
  route,
  routes,
  routesTraditional100,
  routesTraditionalExpressionsMixed,
} from '../../fixtures/mockData'
import type { KongManagerRouteListConfig, KonnectRouteListConfig } from '../types'
import RouteList from './RouteList.vue'

const viewRoute = 'view-route'
const editRoute = 'edit-route'
const createRoute = 'create-route'
const debugRoute = 'debug-route'

const baseConfigKonnect: KonnectRouteListConfig = {
  app: 'konnect',
  controlPlaneId: '1234-abcd-ilove-cats',
  apiBaseUrl: '/us/kong-api',
  createRoute,
  getViewRoute: () => viewRoute,
  getEditRoute: () => editRoute,
  getDebugRoute: () => debugRoute,
}

const baseConfigKM: KongManagerRouteListConfig = {
  app: 'kongManager',
  workspace: 'default',
  apiBaseUrl: '/kong-manager',
  isExactMatch: false,
  filterSchema: {},
  createRoute,
  getViewRoute: () => viewRoute,
  getEditRoute: () => editRoute,
}

describe('<RouteList />', () => {
  beforeEach(() => {
    cy.on('uncaught:exception', err => !err.message.includes('ResizeObserver loop limit exceeded'))
  })

  describe('actions', () => {
    // Create a new router instance for each test
    let router: Router

    beforeEach(() => {
      // Initialize a new router before each test
      router = createRouter({
        routes: [
          { path: '/', name: 'list-route', component: { template: '<div>ListPage</div>' } },
          { path: `/${viewRoute}`, name: viewRoute, component: { template: '<div>DetailPage</div>' } },
        ],
        history: createMemoryHistory(),
      })

      // Mock data for each test in this block; doesn't matter if we use KM or Konnect
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/routes*`,
        },
        {
          statusCode: 200,
          body: routes,
        },
      )
    })

    it('should not show the Copy as cURL action by default', () => {
      cy.mount(RouteList, {
        props: {
          cacheIdentifier: `route-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.getTestId('row-actions-dropdown-trigger').eq(0).click()
      cy.getTestId('action-entity-copy-curl').should('not.exist')
    })

    it('should show the Copy as cURL action when copyCurlEnabled is true', () => {
      cy.mount(RouteList, {
        props: {
          cacheIdentifier: `route-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
          copyCurlEnabled: true,
        },
      })

      cy.getTestId('row-actions-dropdown-trigger').eq(0).click()
      cy.getTestId('action-entity-copy-curl').should('be.visible')
    })

    it('should emit click:copy-as-curl with the row data when Copy as cURL is clicked', () => {
      const onClickCopyAsCurl = cy.spy().as('onClickCopyAsCurl')

      cy.mount(RouteList, {
        props: {
          cacheIdentifier: `route-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
          copyCurlEnabled: true,
          'onClick:copy-as-curl': onClickCopyAsCurl,
        },
      })

      cy.getTestId('row-actions-dropdown-trigger').eq(0).click()
      cy.getTestId('action-entity-copy-curl').eq(0).click()
      cy.get('@onClickCopyAsCurl').should('have.been.calledOnce')
    })

    it('should always show the Copy ID action', () => {
      cy.mount(RouteList, {
        props: {
          cacheIdentifier: `route-list-${uuidv4()}`,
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

          cy.mount(RouteList, {
            props: {
              cacheIdentifier: `route-list-${uuidv4()}`,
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
          cy.mount(RouteList, {
            props: {
              cacheIdentifier: `route-list-${uuidv4()}`,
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
          cy.mount(RouteList, {
            props: {
              cacheIdentifier: `route-list-${uuidv4()}`,
              config: baseConfigKonnect,
              canCreate: () => false,
              canEdit: () => expected,
              canDelete: () => false,
              canDebug: () => false,
              canRetrieve: () => false,
            },
          })

          cy.getTestId('dropdown-trigger').eq(0).click()
          cy.getTestId('action-entity-edit').should(`${expected ? '' : 'not.'}exist`)
        })

        it(`should ${expected ? '' : 'not'} include the Debug action if canDebug evaluates to ${expected}`, () => {
          cy.mount(RouteList, {
            props: {
              cacheIdentifier: `route-list-${uuidv4()}`,
              config: baseConfigKonnect,
              canCreate: () => false,
              canEdit: () => false,
              canDelete: () => false,
              canDebug: () => expected,
              canRetrieve: () => false,
            },
          })

          cy.getTestId('dropdown-trigger').eq(0).click()
          cy.getTestId('action-entity-debug').should(`${expected ? '' : 'not.'}exist`)
        })

        it(`should ${expected ? '' : 'not'} include the Delete action if canDelete evaluates to ${expected}`, () => {
          cy.mount(RouteList, {
            props: {
              cacheIdentifier: `route-list-${uuidv4()}`,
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

  describe('the Expression column', () => {
    beforeEach(() => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/routes*`,
        },
        {
          statusCode: 200,
          body: routesTraditionalExpressionsMixed,
        },
      )
    })

    it('should not show the expressions column if hasExpressionsColumn is unset', () => {
      cy.mount(RouteList, {
        props: {
          cacheIdentifier: `route-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.get('table thead th').contains('Expression').should('not.exist')

      cy.get('tbody tr[data-testid="route-trad"]').should('exist').as('routeTrad')
      for (const path of route.paths) {
        cy.get('@routeTrad').findTestId('paths').should('contain.text', path)
      }

      cy.get('tbody tr[data-testid="route-expr"]').should('exist').as('routeExpr')
      cy.get('@routeExpr').findTestId('paths').should('have.text', '-')
    })

    it('should not show the expressions column if hasExpressionsColumn is unset/false', () => {
      cy.mount(RouteList, {
        props: {
          cacheIdentifier: `route-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
          hasExpressionColumn: false,
        },
      })

      cy.get('table thead th').contains('Expression').should('not.exist')

      cy.get('tbody tr[data-testid="route-trad"]').should('exist').as('routeTrad')
      for (const path of route.paths) {
        cy.get('@routeTrad').findTestId('paths').should('contain.text', path)
      }

      cy.get('tbody tr[data-testid="route-expr"]').should('exist').as('routeExpr')
      cy.get('@routeExpr').findTestId('paths').should('have.text', '-')
    })

    it('should show the expressions column if hasExpressionsColumn is true', () => {
      cy.mount(RouteList, {
        props: {
          cacheIdentifier: `route-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
          hasExpressionColumn: true,
        },
      })

      cy.get('table thead th').contains('Expression').should('exist')

      cy.get('tbody tr[data-testid="route-trad"]').should('exist').as('routeTrad')
      for (const path of route.paths) {
        cy.get('@routeTrad').findTestId('paths').should('contain.text', path)
      }
      cy.get('@routeTrad').findTestId('expression').should('have.text', '-')

      cy.get('tbody tr[data-testid="route-expr"]').should('exist').as('routeExpr')
      cy.get('@routeExpr').findTestId('paths').should('have.text', '-')
      cy.get('@routeExpr').findTestId('expression').should('have.text', 'http.path == "/kong"')
    })
  })

  describe('Kong Manager', () => {
    const interceptKM = (params?: {
      mockData?: FetcherRawResponse
      alias?: string
    }) => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/routes*`,
        },
        {
          statusCode: 200,
          body: params?.mockData ?? {
            data: [],
            total: 0,
          },
        },
      ).as(params?.alias ?? 'getRoutes')
    }

    const interceptKMMultiPage = (params?: {
      mockData?: FetcherRawResponse[]
      alias?: string
    }) => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/routes*`,
        },
        (req) => {
          const size = req.query.size ? Number(req.query.size) : 30
          const offset = req.query.offset ? Number(req.query.offset) : 0

          req.reply({
            statusCode: 200,
            body: paginate(params?.mockData ?? [], size, offset),
          })
        },
      ).as(params?.alias ?? 'getRoutesMultiPage')
    }

    it('should show empty state and create route cta', () => {
      interceptKM()

      cy.mount(RouteList, {
        props: {
          cacheIdentifier: `route-list-${uuidv4()}`,
          config: baseConfigKM,
          canCreate: () => true,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getRoutes')
      cy.get('.kong-ui-entities-routes-list').should('be.visible')
      cy.get('.table-empty-state').should('be.visible')
      cy.get('.table-empty-state .empty-state-action .k-button').should('be.visible')
    })

    it('should hide empty state and create route cta if user can not create', () => {
      interceptKM()

      cy.mount(RouteList, {
        props: {
          cacheIdentifier: `route-list-${uuidv4()}`,
          config: baseConfigKM,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getRoutes')
      cy.get('.kong-ui-entities-routes-list').should('be.visible')
      cy.get('.table-empty-state').should('be.visible')
      cy.get('.table-empty-state .empty-state-action .k-button').should('not.exist')
    })

    it('should handle error state', () => {
      const testHandleErrorRequest = (message?: string) => {
        cy.intercept(
          {
            method: 'GET',
            url: `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/routes*`,
          },
          {
            statusCode: 500,
            body: message ? { message } : {},
          },
        ).as('getRoutes')

        cy.mount(RouteList, {
          props: {
            cacheIdentifier: `route-list-${uuidv4()}`,
            config: baseConfigKM,
            canCreate: () => false,
            canEdit: () => false,
            canDelete: () => false,
            canRetrieve: () => false,
          },
        })

        cy.wait('@getRoutes')
        cy.get('.kong-ui-entities-routes-list').should('be.visible')
        cy.get('.table-error-state').should('be.visible')
        if (message) {
          cy.get('.table-error-state .empty-state-message').should('contain.text', message)
        }
      }

      testHandleErrorRequest()
      testHandleErrorRequest('Custom error message')
    })

    it('should show route items', () => {
      interceptKM({
        mockData: routes,
      })

      cy.mount(RouteList, {
        props: {
          cacheIdentifier: `route-list-${uuidv4()}`,
          config: baseConfigKM,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getRoutes')
      cy.get('.kong-ui-entities-routes-list tr[data-testid="route-1"]').should(
        'exist',
      )
      cy.get('.kong-ui-entities-routes-list tr[data-testid="route-2"]').should(
        'exist',
      )
    })

    it('should allow switching between pages', () => {
      interceptKMMultiPage({
        mockData: routesTraditional100,
      })

      cy.mount(RouteList, {
        props: {
          cacheIdentifier: `route-list-${uuidv4()}`,
          config: baseConfigKM,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      const l = '.kong-ui-entities-routes-list'
      const p = '[data-testid="table-pagination"]'

      cy.wait('@getRoutesMultiPage')

      // Page #1
      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="route-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-29"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-30"]`).should('exist')

      cy.get(`${l} ${p}`).should('exist')
      cy.get(`${l} ${p} [data-testid="previous-button"]`).should(
        'have.attr',
        'disabled',
      )
      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      cy.wait('@getRoutesMultiPage')

      // Page #2
      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="route-31"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-32"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-59"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-60"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="previous-button"]`).should(
        'not.have.attr',
        'disabled',
      )
      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      cy.wait('@getRoutesMultiPage')

      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      // Page #4
      cy.get(`${l} tbody tr`).should('have.length', 10)
      cy.get(`${l} tbody tr[data-testid="route-91"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-92"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-99"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-100"]`).should('exist')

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
      const cacheIdentifier = `route-list-${uuidv4()}`

      interceptKMMultiPage({
        mockData: routesTraditional100,
      })

      cy.mount(RouteList, {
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

      const l = '.kong-ui-entities-routes-list'
      const p = '[data-testid="table-pagination"]'

      cy.wait('@getRoutesMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="route-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-29"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-30"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).contains('30 items per page')
      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).click()
      cy.get(
        `${l} ${p} [data-testid="page-size-dropdown"] [value="15"]`,
      ).last().click()

      cy.wait('@getRoutesMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 15)
      cy.get(`${l} tbody tr[data-testid="route-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-14"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-15"]`).should('exist')

      // Unmount and mount
      cy.get('@vueWrapper').then(wrapper => wrapper.unmount())
      cy.get(l).should('not.exist')
      cy.mount(RouteList, {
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
      cy.get(`${l} tbody tr[data-testid="route-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-14"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-15"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).contains('15 items per page')
      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).click()
      cy.get(
        `${l} ${p} [data-testid="page-size-dropdown"] [value="50"]`,
      ).last().click()

      cy.wait('@getRoutesMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 50)
      cy.get(`${l} tbody tr[data-testid="route-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-49"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-50"]`).should('exist')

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
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/routes*`,
        },
        {
          statusCode: 200,
          body: params?.mockData ?? {
            data: [],
            total: 0,
          },
        },
      ).as(params?.alias ?? 'getRoutes')
    }

    const interceptKonnectMultiPage = (params?: {
      mockData?: FetcherRawResponse[]
      alias?: string
    }) => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/routes*`,
        },
        (req) => {
          const size = req.query.size ? Number(req.query.size) : 30
          const offset = req.query.offset ? Number(req.query.offset) : 0

          req.reply({
            statusCode: 200,
            body: paginate(params?.mockData ?? [], size, offset),
          })
        },
      ).as(params?.alias ?? 'getRoutesMultiPage')
    }

    it('should show empty state and create route cta', () => {
      interceptKonnect()

      cy.mount(RouteList, {
        props: {
          cacheIdentifier: `route-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => true,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getRoutes')
      cy.get('.kong-ui-entities-routes-list').should('be.visible')
      cy.getTestId('routes-entity-empty-state').should('be.visible')
      cy.getTestId('entity-create-button').should('be.visible')
    })

    it('should hide empty state and create route cta if user can not create', () => {
      interceptKonnect()

      cy.mount(RouteList, {
        props: {
          cacheIdentifier: `route-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getRoutes')
      cy.get('.kong-ui-entities-routes-list').should('be.visible')
      cy.getTestId('routes-entity-empty-state').should('be.visible')
      cy.getTestId('entity-create-button').should('not.exist')
    })

    it('should handle error state', () => {
      const testHandleErrorRequest = (message?: string) => {
        cy.intercept(
          {
            method: 'GET',
            url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/routes*`,
          },
          {
            statusCode: 500,
            body: message ? { message } : {},
          },
        ).as('getRoutes')

        cy.mount(RouteList, {
          props: {
            cacheIdentifier: `route-list-${uuidv4()}`,
            config: baseConfigKonnect,
            canCreate: () => false,
            canEdit: () => false,
            canDelete: () => false,
            canRetrieve: () => false,
          },
        })

        cy.wait('@getRoutes')
        cy.get('.kong-ui-entities-routes-list').should('be.visible')
        cy.get('.table-error-state').should('be.visible')
        if (message) {
          cy.get('.table-error-state .empty-state-message').should('contain.text', message)
        }
      }

      testHandleErrorRequest()
      testHandleErrorRequest('Custom error message')
    })

    it('should show route items', () => {
      interceptKonnect({
        mockData: routes,
      })

      cy.mount(RouteList, {
        props: {
          cacheIdentifier: `route-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getRoutes')
      cy.get('.kong-ui-entities-routes-list tr[data-testid="route-1"]').should(
        'exist',
      )
      cy.get('.kong-ui-entities-routes-list tr[data-testid="route-2"]').should(
        'exist',
      )
    })

    it('should allow switching between pages', () => {
      interceptKonnectMultiPage({
        mockData: routesTraditional100,
      })

      cy.mount(RouteList, {
        props: {
          cacheIdentifier: `route-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      const l = '.kong-ui-entities-routes-list'
      const p = '[data-testid="table-pagination"]'

      cy.wait('@getRoutesMultiPage')

      // Page #1
      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="route-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-29"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-30"]`).should('exist')

      cy.get(`${l} ${p}`).should('exist')
      cy.get(`${l} ${p} [data-testid="previous-button"]`).should(
        'have.attr',
        'disabled',
      )
      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      cy.wait('@getRoutesMultiPage')

      // Page #2
      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="route-31"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-32"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-59"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-60"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="previous-button"]`).should(
        'not.have.attr',
        'disabled',
      )
      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      cy.wait('@getRoutesMultiPage')

      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      // Page #4
      cy.get(`${l} tbody tr`).should('have.length', 10)
      cy.get(`${l} tbody tr[data-testid="route-91"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-92"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-99"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-100"]`).should('exist')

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
      const cacheIdentifier = `route-list-${uuidv4()}`

      interceptKonnectMultiPage({
        mockData: routesTraditional100,
      })

      cy.mount(RouteList, {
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

      const l = '.kong-ui-entities-routes-list'
      const p = '[data-testid="table-pagination"]'

      cy.wait('@getRoutesMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="route-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-29"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-30"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).contains('30 items per page')
      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).click()
      cy.get(
        `${l} ${p} [data-testid="page-size-dropdown"] [value="15"]`,
      ).last().click()

      cy.wait('@getRoutesMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 15)
      cy.get(`${l} tbody tr[data-testid="route-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-14"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-15"]`).should('exist')

      // Unmount and mount
      cy.get('@vueWrapper').then(wrapper => wrapper.unmount())
      cy.get(l).should('not.exist')
      cy.mount(RouteList, {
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
      cy.get(`${l} tbody tr[data-testid="route-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-14"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-15"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).contains('15 items per page')
      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).click()
      cy.get(
        `${l} ${p} [data-testid="page-size-dropdown"] [value="50"]`,
      ).last().click()

      cy.wait('@getRoutesMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 50)
      cy.get(`${l} tbody tr[data-testid="route-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-49"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="route-50"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).contains('50 items per page')
    })
  })

  describe('Konnect - workspace URL building', () => {
    describe('ID lookup', () => {
      const id = '00d6b886-e8a9-445e-bab3-ecf6db908d8f'
      const baseUrl = `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/default/routes`

      // Register before the ID intercept: Cypress runs the most recently added match first
      const interceptList = () => {
        cy.intercept({ method: 'GET', url: `${baseUrl}*` }, (req) => {
          if (req.url.includes('/routes/search')) {
            throw new Error(`unexpected search request: ${req.url}`)
          }
          req.reply({ statusCode: 200, body: { data: [{
            id: 'listed-entity-id',
            name: 'listed-entity',
            protocols: [
              'http',
            ],
            paths: [
              '/',
            ],
            hosts: [],
            methods: [
              'GET',
            ],
            tags: [],
          }], offset: null } })
        }).as('getList')
      }

      const mountList = () => {
        cy.mount(RouteList, {
          props: {
            cacheIdentifier: `route-list-${uuidv4()}`,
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
            protocols: [
              'http',
            ],
            paths: [
              '/',
            ],
            hosts: [],
            methods: [
              'GET',
            ],
            tags: [],
          } },
        ).as('getById')
        mountList()

        cy.get('.kong-ui-entity-filter-input input')
          .should('have.attr', 'placeholder', 'Filter by name or exact ID')
          .type(id)
        cy.wait('@getById').its('request.url').should((url: string) => {
          const { pathname, searchParams } = new URL(url)
          expect(pathname.endsWith(`/core-entities/default/routes/${id}`)).to.equal(true)
          expect(searchParams.has('filter[name][contains]')).to.equal(false)
        })
        cy.get('.kong-ui-entities-routes-list tbody').should('contain.text', 'looked-up-entity')
        cy.get('.kong-ui-entities-routes-list tbody').should('not.contain.text', 'listed-entity')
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
        cy.get('.kong-ui-entities-routes-list').should('contain.text', 'No results found')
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
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/default/routes*`,
        },
        { statusCode: 200, body: { data: [], total: 0 } },
      ).as('getWithWorkspace')

      cy.mount(RouteList, {
        props: {
          cacheIdentifier: `route-list-${uuidv4()}`,
          config: configWithWorkspace,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getWithWorkspace')
      cy.get('.kong-ui-entities-routes-list').should('be.visible')
    })

    it('uses workspace-scoped search URL when filtering with workspace', () => {
      const configWithWorkspace = { ...baseConfigKonnect, workspace: 'default' }
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/default/routes*`,
        },
        (req) => {
          if (!req.url.includes('/routes/search')) {
            req.reply({ statusCode: 200, body: routes })
          }
        },
      ).as('getWithWorkspace')

      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/default/routes/search*`,
        },
        { statusCode: 200, body: { data: [], total: 0 } },
      ).as('searchWithWorkspace')

      cy.mount(RouteList, {
        props: {
          cacheIdentifier: `route-list-${uuidv4()}`,
          config: configWithWorkspace,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getWithWorkspace')
      cy.get('.kong-ui-entity-filter-input input').type('route-1')
      cy.wait('@searchWithWorkspace').its('request.url').then((url) => {
        // KSearch pages with `size` + `offset`; it ignores `page[size]`/`page[number]`
        const { pathname, searchParams } = new URL(url)
        expect(pathname.endsWith('/routes/search')).to.equal(true)
        expect(searchParams.has('filter[name][contains]')).to.equal(true)
        expect(Number(searchParams.get('size'))).to.be.greaterThan(0)
        expect(searchParams.has('page[size]')).to.equal(false)
        expect(searchParams.has('page[number]')).to.equal(false)
      })
    })

    it('uses non-default workspace name in fetch URL', () => {
      const configWithWorkspace = { ...baseConfigKonnect, workspace: 'my-workspace' }
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/my-workspace/routes*`,
        },
        { statusCode: 200, body: { data: [], total: 0 } },
      ).as('getWithMyWorkspace')

      cy.mount(RouteList, {
        props: {
          cacheIdentifier: `route-list-${uuidv4()}`,
          config: configWithWorkspace,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getWithMyWorkspace')
      cy.get('.kong-ui-entities-routes-list').should('be.visible')
    })

    it('omits workspace segment when workspace is not provided', () => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/routes*`,
        },
        { statusCode: 200, body: { data: [], total: 0 } },
      ).as('getNoWorkspace')

      cy.mount(RouteList, {
        props: {
          cacheIdentifier: `route-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getNoWorkspace')
      cy.get('.kong-ui-entities-routes-list').should('be.visible')
    })

    it('keeps the exact lookup when isExactMatch is set in a workspace', () => {
      const baseUrl = `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/default/routes`

      cy.intercept({ method: 'GET', url: `${baseUrl}*` }, (req) => {
        if (req.url.includes('/routes/search')) {
          throw new Error(`unexpected search request: ${req.url}`)
        }
        req.reply({ statusCode: 200, body: routes })
      }).as('getList')
      cy.intercept(
        { method: 'GET', url: `${baseUrl}/route-1*` },
        { statusCode: 200, body: route },
      ).as('getExact')

      cy.mount(RouteList, {
        props: {
          cacheIdentifier: `route-list-${uuidv4()}`,
          config: { ...baseConfigKonnect, workspace: 'default', isExactMatch: true },
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getList')
      cy.get('.kong-ui-entity-filter-input input').type('route-1')
      cy.wait('@getExact').its('request.url').should('match', /\/core-entities\/default\/routes\/route-1(\?|$)/)
    })

    it('looks up the exact name or ID in the service\'s routes in a workspace', () => {
      const coreEntitiesUrl = `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/default`
      const serviceRoutesUrl = `${coreEntitiesUrl}/services/service-1/routes`

      cy.intercept({ method: 'GET', url: `${coreEntitiesUrl}/routes/search*` }, (req) => {
        throw new Error(`unexpected search request: ${req.url}`)
      })
      cy.intercept(
        { method: 'GET', url: `${serviceRoutesUrl}*` },
        { statusCode: 200, body: routes },
      ).as('getServiceRoutes')
      cy.intercept(
        { method: 'GET', url: `${serviceRoutesUrl}/route-1*` },
        { statusCode: 200, body: route },
      ).as('getExact')

      cy.mount(RouteList, {
        props: {
          cacheIdentifier: `route-list-${uuidv4()}`,
          // As the Gateway Manager service page configures it
          config: { ...baseConfigKonnect, workspace: 'default', serviceId: 'service-1', isExactMatch: true },
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getServiceRoutes')
      cy.get('.kong-ui-entity-filter-input input')
        .should('have.attr', 'placeholder', 'Filter by exact name or ID')
        .type('route-1')
      cy.wait('@getExact').its('request.url').should('match', /\/core-entities\/default\/services\/service-1\/routes\/route-1(\?|$)/)
    })

    it('keeps the service routes when searching without isExactMatch in a workspace', () => {
      const coreEntitiesUrl = `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/default`
      const serviceRoutesUrl = `${coreEntitiesUrl}/services/service-1/routes`

      cy.intercept({ method: 'GET', url: `${coreEntitiesUrl}/routes/search*` }, (req) => {
        throw new Error(`unexpected search request: ${req.url}`)
      })
      cy.intercept({ method: 'GET', url: `${serviceRoutesUrl}*` }, (req) => {
        if (new URL(req.url).searchParams.has('filter[name][contains]')) {
          req.alias = 'getFilteredRoutes'
        }
        req.reply({ statusCode: 200, body: routes })
      }).as('getServiceRoutes')

      cy.mount(RouteList, {
        props: {
          cacheIdentifier: `route-list-${uuidv4()}`,
          config: { ...baseConfigKonnect, workspace: 'default', serviceId: 'service-1' },
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getServiceRoutes')
      cy.get('.kong-ui-entity-filter-input input').type('route-1')
      cy.wait('@getFilteredRoutes').its('request.url').should((url: string) => {
        const { pathname, searchParams } = new URL(url)
        expect(pathname.endsWith('/services/service-1/routes')).to.equal(true)
        expect(searchParams.get('filter[name][contains]')).to.equal('route-1')
      })
    })
  })
})

describe('<RouteList /> - managed_by column', () => {
  const managedByColumnClass = '.kong-ui-entities-routes-list'

  const routesWithManagedBy: FetcherRawResponse = {
    ...routes,
    data: routes.data.map(row => ({
      ...row,
      managed_by: { service: 'gw-manager' },
    })),
  }

  const mountList = (options: { managedByEnabled?: boolean } = {}) => {
    cy.mount(RouteList, {
      props: {
        cacheIdentifier: `route-list-managed-by-${uuidv4()}`,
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
        url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/routes*`,
      },
      {
        statusCode: 200,
        body: routesWithManagedBy,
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
