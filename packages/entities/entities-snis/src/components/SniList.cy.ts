// Cypress component test spec file
import type { App } from 'vue'
import SniList from './SniList.vue'
import { ENTITIES_FEATURE_FLAGS } from '@kong-ui-public/entities-shared'
import type { FetcherResponse } from '@kong-ui-public/entities-shared'
import type { FetcherRawResponse } from '../../fixtures/mockData'
import {
  paginate,
  snis,
  snis100,
} from '../../fixtures/mockData'
import type { KongManagerSniListConfig, KonnectSniListConfig } from '../types'
import { v4 as uuidv4 } from 'uuid'

const viewRoute = 'view-sni'
const editRoute = 'edit-sni'
const createRoute = 'create-sni'

const baseConfigKonnect: KonnectSniListConfig = {
  app: 'konnect',
  controlPlaneId: '1234-abcd-ilove-cats',
  apiBaseUrl: '/us/kong-api',
  createRoute,
  getViewRoute: () => viewRoute,
  getEditRoute: () => editRoute,
}

const baseConfigKM: KongManagerSniListConfig = {
  app: 'kongManager',
  workspace: 'default',
  apiBaseUrl: '/kong-manager',
  isExactMatch: false,
  filterSchema: {},
  createRoute,
  getViewRoute: () => viewRoute,
  getEditRoute: () => editRoute,
}

describe('<SniList />', () => {
  beforeEach(() => {
    const resizeObserverErrors = [
      'ResizeObserver loop limit exceeded',
      'ResizeObserver loop completed with undelivered notifications',
    ]
    cy.on('uncaught:exception', err => !resizeObserverErrors.some(roe => err.message.includes(roe)))
  })

  describe('actions', () => {
    beforeEach(() => {
      // Mock data for each test in this block; doesn't matter if we use KM or Konnect
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/snis*`,
        },
        {
          statusCode: 200,
          body: snis,
        },
      )
    })

    it('should always show the Copy ID action', () => {
      cy.mount(SniList, {
        props: {
          cacheIdentifier: `sni-list-${uuidv4()}`,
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

    it('should always show the Copy Certificate ID action', () => {
      cy.mount(SniList, {
        props: {
          cacheIdentifier: `sni-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.getTestId('copy-certificate-uuid').should('be.visible')
    })

    for (const expected of [false, true]) {
      describe(`${expected ? 'allowed' : 'denied'}`, () => {
        it(`should ${expected ? '' : 'not'} include the Edit action if canEdit evaluates to ${expected}`, () => {
          cy.mount(SniList, {
            props: {
              cacheIdentifier: `sni-list-${uuidv4()}`,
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
          cy.mount(SniList, {
            props: {
              cacheIdentifier: `sni-list-${uuidv4()}`,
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
          url: `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/snis*`,
        },
        {
          statusCode: 200,
          body: params?.mockData ?? {
            data: [],
            total: 0,
          },
        },
      ).as(params?.alias ?? 'getSnis')
    }

    const interceptKMMultiPage = (params?: {
      mockData?: FetcherRawResponse[]
      alias?: string
    }) => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/snis*`,
        },
        (req) => {
          const size = req.query.size ? Number(req.query.size) : 30
          const offset = req.query.offset ? Number(req.query.offset) : 0

          req.reply({
            statusCode: 200,
            body: paginate(params?.mockData ?? [], size, offset),
          })
        },
      ).as(params?.alias ?? 'getSnisMultiPage')
    }

    it('should show empty state and create sni cta', () => {
      interceptKM()

      cy.mount(SniList, {
        props: {
          cacheIdentifier: `sni-list-${uuidv4()}`,
          config: baseConfigKM,
          canCreate: () => true,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getSnis')
      cy.get('.kong-ui-entities-snis-list').should('be.visible')
      cy.get('.table-empty-state').should('be.visible')
      cy.get('.table-empty-state .empty-state-action .k-button').should('be.visible')
    })

    it('should hide empty state and create sni cta if user can not create', () => {
      interceptKM()

      cy.mount(SniList, {
        props: {
          cacheIdentifier: `sni-list-${uuidv4()}`,
          config: baseConfigKM,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getSnis')
      cy.get('.kong-ui-entities-snis-list').should('be.visible')
      cy.get('.table-empty-state').should('be.visible')
      cy.get('.table-empty-state .empty-state-action .k-button').should('not.exist')
    })

    it('should handle error state', () => {
      const testHandleErrorRequest = (message?: string) => {
        cy.intercept(
          {
            method: 'GET',
            url: `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/snis*`,
          },
          {
            statusCode: 500,
            body: message ? { message } : {},
          },
        ).as('getSnis')

        cy.mount(SniList, {
          props: {
            cacheIdentifier: `sni-list-${uuidv4()}`,
            config: baseConfigKM,
            canCreate: () => false,
            canEdit: () => false,
            canDelete: () => false,
            canRetrieve: () => false,
          },
        })

        cy.wait('@getSnis')
        cy.get('.kong-ui-entities-snis-list').should('be.visible')
        cy.get('.table-error-state').should('be.visible')
        if (message) {
          cy.get('.table-error-state .empty-state-message').should('contain.text', message)
        }
      }

      testHandleErrorRequest()
      testHandleErrorRequest('Custom error message')
    })

    it('should show SNI items', () => {
      interceptKM({
        mockData: snis,
      })

      cy.mount(SniList, {
        props: {
          cacheIdentifier: `sni-list-${uuidv4()}`,
          config: baseConfigKM,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getSnis')
      cy.get(`.kong-ui-entities-snis-list tr[data-testid="${snis.data[0].name}"]`).should('exist')
      cy.get(`.kong-ui-entities-snis-list tr[data-testid="${snis.data[1].name}"]`).should('exist')
    })

    it('should allow switching between pages', () => {
      interceptKMMultiPage({
        mockData: snis100,
      })

      cy.mount(SniList, {
        props: {
          cacheIdentifier: `sni-list-${uuidv4()}`,
          config: baseConfigKM,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      const l = '.kong-ui-entities-snis-list'
      const p = '[data-testid="table-pagination"]'

      cy.wait('@getSnisMultiPage')

      // Page #1
      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="sni-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-29"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-30"]`).should('exist')

      cy.get(`${l} ${p}`).should('exist')
      cy.get(`${l} ${p} [data-testid="previous-button"]`).should(
        'have.attr',
        'disabled',
      )
      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      cy.wait('@getSnisMultiPage')

      // Page #2
      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="sni-31"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-32"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-59"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-60"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="previous-button"]`).should(
        'not.have.attr',
        'disabled',
      )
      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      cy.wait('@getSnisMultiPage')

      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      // Page #4
      cy.get(`${l} tbody tr`).should('have.length', 10)
      cy.get(`${l} tbody tr[data-testid="sni-91"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-92"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-99"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-100"]`).should('exist')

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
      const cacheIdentifier = `sni-list-${uuidv4()}`

      interceptKMMultiPage({
        mockData: snis100,
      })

      cy.mount(SniList, {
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

      const l = '.kong-ui-entities-snis-list'
      const p = '[data-testid="table-pagination"]'

      cy.wait('@getSnisMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="sni-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-29"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-30"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).contains('30 items per page')
      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).click()
      cy.get(
        `${l} ${p} [data-testid="page-size-dropdown"] [value="15"]`,
      ).last().click()

      cy.wait('@getSnisMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 15)
      cy.get(`${l} tbody tr[data-testid="sni-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-14"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-15"]`).should('exist')

      // Unmount and mount
      cy.get('@vueWrapper').then(wrapper => wrapper.unmount())
      cy.get(l).should('not.exist')
      cy.mount(SniList, {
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
      cy.get(`${l} tbody tr[data-testid="sni-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-14"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-15"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).contains('15 items per page')
      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).click()
      cy.get(
        `${l} ${p} [data-testid="page-size-dropdown"] [value="50"]`,
      ).last().click()

      cy.wait('@getSnisMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 50)
      cy.get(`${l} tbody tr[data-testid="sni-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-49"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-50"]`).should('exist')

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
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/snis*`,
        },
        {
          statusCode: 200,
          body: params?.mockData ?? {
            data: [],
            total: 0,
          },
        },
      ).as(params?.alias ?? 'getSnis')
    }

    const interceptKonnectMultiPage = (params?: {
      mockData?: FetcherRawResponse[]
      alias?: string
    }) => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/snis*`,
        },
        (req) => {
          const size = req.query.size ? Number(req.query.size) : 30
          const offset = req.query.offset ? Number(req.query.offset) : 0

          req.reply({
            statusCode: 200,
            body: paginate(params?.mockData ?? [], size, offset),
          })
        },
      ).as(params?.alias ?? 'getSnisMultiPage')
    }

    it('should show empty state and create sni cta', () => {
      interceptKonnect()

      cy.mount(SniList, {
        props: {
          cacheIdentifier: `sni-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => true,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getSnis')
      cy.get('.kong-ui-entities-snis-list').should('be.visible')
      cy.getTestId('snis-entity-empty-state').should('be.visible')
      cy.getTestId('entity-create-button').should('be.visible')
    })

    it('should hide empty state and create sni cta if user can not create', () => {
      interceptKonnect()

      cy.mount(SniList, {
        props: {
          cacheIdentifier: `sni-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getSnis')
      cy.get('.kong-ui-entities-snis-list').should('be.visible')
      cy.getTestId('snis-entity-empty-state').should('be.visible')
      cy.getTestId('entity-create-button').should('not.exist')
    })

    it('should handle error state', () => {
      const testHandleErrorRequest = (message?: string) => {
        cy.intercept(
          {
            method: 'GET',
            url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/snis*`,
          },
          {
            statusCode: 500,
            body: message ? { message } : {},
          },
        ).as('getSnis')

        cy.mount(SniList, {
          props: {
            cacheIdentifier: `sni-list-${uuidv4()}`,
            config: baseConfigKonnect,
            canCreate: () => false,
            canEdit: () => false,
            canDelete: () => false,
            canRetrieve: () => false,
          },
        })

        cy.wait('@getSnis')
        cy.get('.kong-ui-entities-snis-list').should('be.visible')
        cy.get('.table-error-state').should('be.visible')
        if (message) {
          cy.get('.table-error-state .empty-state-message').should('contain.text', message)
        }
      }

      testHandleErrorRequest()
      testHandleErrorRequest('Custom error message')
    })

    it('should show SNI items', () => {
      interceptKonnect({
        mockData: snis,
      })

      cy.mount(SniList, {
        props: {
          cacheIdentifier: `sni-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getSnis')
      cy.get(`.kong-ui-entities-snis-list tr[data-testid="${snis.data[0].name}"]`).should('exist')
      cy.get(`.kong-ui-entities-snis-list tr[data-testid="${snis.data[1].name}"]`).should('exist')
    })

    it('should allow switching between pages', () => {
      interceptKonnectMultiPage({
        mockData: snis100,
      })

      cy.mount(SniList, {
        props: {
          cacheIdentifier: `sni-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      const l = '.kong-ui-entities-snis-list'
      const p = '[data-testid="table-pagination"]'

      cy.wait('@getSnisMultiPage')

      // Page #1
      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="sni-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-29"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-30"]`).should('exist')

      cy.get(`${l} ${p}`).should('exist')
      cy.get(`${l} ${p} [data-testid="previous-button"]`).should(
        'have.attr',
        'disabled',
      )
      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      cy.wait('@getSnisMultiPage')

      // Page #2
      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="sni-31"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-32"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-59"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-60"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="previous-button"]`).should(
        'not.have.attr',
        'disabled',
      )
      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      cy.wait('@getSnisMultiPage')

      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      // Page #4
      cy.get(`${l} tbody tr`).should('have.length', 10)
      cy.get(`${l} tbody tr[data-testid="sni-91"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-92"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-99"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-100"]`).should('exist')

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
      const cacheIdentifier = `sni-list-${uuidv4()}`

      interceptKonnectMultiPage({
        mockData: snis100,
      })

      cy.mount(SniList, {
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

      const l = '.kong-ui-entities-snis-list'
      const p = '[data-testid="table-pagination"]'

      cy.wait('@getSnisMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="sni-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-29"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-30"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).contains('30 items per page')
      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).click()
      cy.get(
        `${l} ${p} [data-testid="page-size-dropdown"] [value="15"]`,
      ).last().click()

      cy.wait('@getSnisMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 15)
      cy.get(`${l} tbody tr[data-testid="sni-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-14"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-15"]`).should('exist')

      // Unmount and mount
      cy.get('@vueWrapper').then(wrapper => wrapper.unmount())
      cy.get(l).should('not.exist')
      cy.mount(SniList, {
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
      cy.get(`${l} tbody tr[data-testid="sni-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-14"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-15"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).contains('15 items per page')
      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).click()
      cy.get(
        `${l} ${p} [data-testid="page-size-dropdown"] [value="50"]`,
      ).last().click()

      cy.wait('@getSnisMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 50)
      cy.get(`${l} tbody tr[data-testid="sni-1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-49"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="sni-50"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).contains('50 items per page')
    })

    it('should refetch after deleting an SNI', () => {
      const interceptKonnectRefetch = (params: {
        expectedOffset: number
      }) => {
        cy.intercept(
          {
            method: 'GET',
            url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/snis*`,
          },
          (req) => {
            const size = req.query.size ? Number(req.query.size) : 30
            const offset = req.query.offset ? Number(req.query.offset) : 0

            expect(offset).to.equal(params.expectedOffset)

            req.reply({
              statusCode: 200,
              body: paginate(snis100, size, offset),
            })
          },
        ).as('getSnisRefetch')
      }

      const interceptKonnectDelete = () => {
        cy.intercept(
          {
            method: 'DELETE',
            url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/snis/*`,
          },
          {
            statusCode: 200,
            body: {},
          },
        ).as('deleteSni')
      }

      interceptKonnectDelete()
      interceptKonnectRefetch({
        expectedOffset: 0, // initial offset should be 0
      })

      cy.mount(SniList, {
        props: {
          cacheIdentifier: `sni-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => true,
          canRetrieve: () => false,
        },
      })

      const l = '.kong-ui-entities-snis-list'
      const p = '[data-testid="table-pagination"]'

      cy.wait('@getSnisRefetch')
      cy.get(`${l} tbody tr[data-testid="sni-20"] td[data-testid="actions"] button[data-testid="row-actions-dropdown-trigger"]`).click()
      cy.get('[data-testid="sni-20-actions-dropdown-popover"] [data-testid="action-entity-delete"]').click()
      interceptKonnectRefetch({
        expectedOffset: 0, // after deletion, refetch should be triggered with offset 0
      })
      cy.get('.kong-ui-entity-delete-modal [data-testid="modal-action-button"]').click()
      cy.wait('@deleteSni')
      cy.wait('@getSnisRefetch')

      interceptKonnectRefetch({
        expectedOffset: 30, // on the 2nd page, refetch should be triggered with offset 30
      })
      cy.get(`${l} ${p} [data-testid="next-button"]`).click() // next page
      cy.wait('@getSnisRefetch')

      cy.get(`${l} tbody tr[data-testid="sni-50"] td[data-testid="actions"] button[data-testid="row-actions-dropdown-trigger"]`).click()
      cy.get('[data-testid="sni-50-actions-dropdown-popover"] [data-testid="action-entity-delete"]').click()
      interceptKonnectRefetch({
        expectedOffset: 30, // after deletion, refetch should be triggered with offset 30
      })
      cy.get('.kong-ui-entity-delete-modal [data-testid="modal-action-button"]').click()
      cy.wait('@deleteSni')
      cy.wait('@getSnisRefetch')

      interceptKonnectRefetch({
        expectedOffset: 60, // on the 3rd page, refetch should be triggered with offset 60
      })
      cy.get(`${l} ${p} [data-testid="next-button"]`).click() // next page
      cy.wait('@getSnisRefetch')

      interceptKonnectRefetch({
        expectedOffset: 90, // on the last page, refetch should be triggered with offset 90
      })
      cy.get(`${l} ${p} [data-testid="next-button"]`).click() // next page
      cy.wait('@getSnisRefetch')

      cy.get(`${l} tbody tr[data-testid="sni-99"] td[data-testid="actions"] button[data-testid="row-actions-dropdown-trigger"]`).click()
      cy.get('[data-testid="sni-99-actions-dropdown-popover"] [data-testid="action-entity-delete"]').click()
      interceptKonnectRefetch({
        expectedOffset: 90, // after deletion, refetch should be triggered with offset 90
      })
      cy.get('.kong-ui-entity-delete-modal [data-testid="modal-action-button"]').click()
      cy.wait('@deleteSni')
      cy.wait('@getSnisRefetch')
    })
  })

  describe('Konnect - workspace URL building', () => {
    describe('ID lookup', () => {
      const id = '00d6b886-e8a9-445e-bab3-ecf6db908d8f'
      const baseUrl = `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/default/snis`

      // Register before the ID intercept: Cypress runs the most recently added match first
      const interceptList = () => {
        cy.intercept({ method: 'GET', url: `${baseUrl}*` }, (req) => {
          if (req.url.includes('/snis/search')) {
            throw new Error(`unexpected search request: ${req.url}`)
          }
          req.reply({ statusCode: 200, body: { data: [{
            id: 'listed-entity-id',
            name: 'listed-entity',
            certificate: {
              id: 'cert-id',
            },
            tags: [],
          }], offset: null } })
        }).as('getList')
      }

      const mountList = () => {
        cy.mount(SniList, {
          props: {
            cacheIdentifier: `sni-list-${uuidv4()}`,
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
            certificate: {
              id: 'cert-id',
            },
            tags: [],
          } },
        ).as('getById')
        mountList()

        cy.get('.kong-ui-entity-filter-input input')
          .should('have.attr', 'placeholder', 'Filter by name or exact ID')
          .type(id)
        cy.wait('@getById').its('request.url').should((url: string) => {
          const { pathname, searchParams } = new URL(url)
          expect(pathname.endsWith(`/core-entities/default/snis/${id}`)).to.equal(true)
          expect(searchParams.has('filter[name][contains]')).to.equal(false)
        })
        cy.get('.kong-ui-entities-snis-list tbody').should('contain.text', 'looked-up-entity')
        cy.get('.kong-ui-entities-snis-list tbody').should('not.contain.text', 'listed-entity')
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
        cy.get('.kong-ui-entities-snis-list').should('contain.text', 'No results found')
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
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/default/snis*`,
        },
        { statusCode: 200, body: { data: [], total: 0 } },
      ).as('getWithWorkspace')

      cy.mount(SniList, {
        props: {
          cacheIdentifier: `sni-list-${uuidv4()}`,
          config: configWithWorkspace,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getWithWorkspace')
      cy.get('.kong-ui-entities-snis-list').should('be.visible')
    })

    it('uses non-default workspace name in fetch URL', () => {
      const configWithWorkspace = { ...baseConfigKonnect, workspace: 'my-workspace' }
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/my-workspace/snis*`,
        },
        { statusCode: 200, body: { data: [], total: 0 } },
      ).as('getWithMyWorkspace')

      cy.mount(SniList, {
        props: {
          cacheIdentifier: `sni-list-${uuidv4()}`,
          config: configWithWorkspace,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getWithMyWorkspace')
      cy.get('.kong-ui-entities-snis-list').should('be.visible')
    })

    it('omits workspace segment when workspace is not provided', () => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/snis*`,
        },
        { statusCode: 200, body: { data: [], total: 0 } },
      ).as('getNoWorkspace')

      cy.mount(SniList, {
        props: {
          cacheIdentifier: `sni-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getNoWorkspace')
      cy.get('.kong-ui-entities-snis-list').should('be.visible')
    })

    const searchCases = [
      { title: 'with workspace', workspace: 'default', path: 'core-entities/default/snis' },
      { title: 'without workspace', workspace: undefined, path: 'core-entities/snis' },
    ]

    searchCases.forEach(({ title, workspace, path }) => {
      it(`uses the search URL when filtering ${title}`, () => {
        const baseUrl = `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/${path}`

        cy.intercept(
          { method: 'GET', url: `${baseUrl}*` },
          (req) => {
            if (!req.url.includes('/snis/search')) {
              req.reply({ statusCode: 200, body: snis })
            }
          },
        ).as('getList')

        cy.intercept(
          { method: 'GET', url: `${baseUrl}/search*` },
          { statusCode: 200, body: { data: [{ id: 'search-hit-id', name: 'search-hit' }], offset: null } },
        ).as('search')

        cy.mount(SniList, {
          props: {
            cacheIdentifier: `sni-list-${uuidv4()}`,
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
        cy.get('.kong-ui-entities-snis-list tbody').should('contain.text', 'search-hit')
      })
    })

    it('keeps the exact lookup when isExactMatch is set', () => {
      const baseUrl = `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/snis`

      cy.intercept(
        { method: 'GET', url: `${baseUrl}*` },
        (req) => {
          if (req.url.includes('/snis/search')) {
            throw new Error(`unexpected search request: ${req.url}`)
          }
          req.reply({ statusCode: 200, body: snis })
        },
      ).as('getList')

      cy.intercept(
        { method: 'GET', url: `${baseUrl}/search-hit*` },
        { statusCode: 200, body: { id: 'search-hit-id', name: 'search-hit', certificate: { id: 'cert-id' } } },
      ).as('getExact')

      cy.mount(SniList, {
        props: {
          cacheIdentifier: `sni-list-${uuidv4()}`,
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
      cy.wait('@getExact').its('request.url').should('match', /\/core-entities\/snis\/search-hit(\?|$)/)
    })
  })
})

describe('<SniList /> - managed_by column', () => {
  const managedByColumnClass = '.kong-ui-entities-snis-list'

  const snisWithManagedBy: FetcherRawResponse = {
    ...snis,
    data: snis.data.map(row => ({
      ...row,
      managed_by: { service: 'gw-manager' },
    })),
  }

  const mountList = (options: { managedByEnabled?: boolean } = {}) => {
    cy.mount(SniList, {
      props: {
        cacheIdentifier: `sni-list-managed-by-${uuidv4()}`,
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
        url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/snis*`,
      },
      {
        statusCode: 200,
        body: snisWithManagedBy,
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
