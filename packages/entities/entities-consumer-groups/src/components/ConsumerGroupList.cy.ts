// Cypress component test spec file
import type { App } from 'vue'
import type { ConsumerGroup } from '../../fixtures/mockData'
import {
  consumerGroups100,
  consumerGroups5,
  paginate,
} from '../../fixtures/mockData'
import type {
  KongManagerConsumerGroupListConfig,
  KonnectConsumerGroupListConfig,
} from '../types'
import { v4 as uuidv4 } from 'uuid'
import { ENTITIES_FEATURE_FLAGS } from '@kong-ui-public/entities-shared'
import ConsumerGroupList from './ConsumerGroupList.vue'
import AddToGroupModal from './AddToGroupModal.vue'

describe('<ConsumerGroupList />', () => {
  beforeEach(() => {
    cy.on('uncaught:exception', err => !err.message.includes('ResizeObserver loop limit exceeded'))
  })

  describe('Kong Manager', () => {
    const baseConfigKM: KongManagerConsumerGroupListConfig = {
      app: 'kongManager',
      workspace: 'default',
      apiBaseUrl: '/kong-manager',
      isExactMatch: false,
      filterSchema: {},
      createRoute: 'create-consumer-group',
      getViewRoute: () => 'view-consumer-group',
      getEditRoute: () => 'edit-consumer-group',
    }
    const configConsumerKM: KongManagerConsumerGroupListConfig = {
      app: 'kongManager',
      workspace: 'default',
      apiBaseUrl: '/kong-manager',
      isExactMatch: false,
      paginatedEndpoint: true,
      filterSchema: {},
      createRoute: 'create-consumer-group',
      getViewRoute: () => 'view-consumer-group',
      getEditRoute: () => 'edit-consumer-group',
      consumerId: '5921d16a-3e1d-4936-b21f-e5cae587415c',
      consumerUsername: 'Test Consumer',
    }

    const interceptKM = (params?: {
      mockData?: ConsumerGroup[]
      alias?: string
    }) => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/consumer_groups*`,
        },
        {
          statusCode: 200,
          body: {
            data: params?.mockData ?? [],
            total: params?.mockData?.length ?? 0,
          },
        },
      ).as(params?.alias ?? 'getConsumerGroups')
    }

    const interceptConsumerKM = (params?: {
      mockData?: ConsumerGroup[]
      alias?: string
    }) => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKM.apiBaseUrl}/${configConsumerKM.workspace}/consumers/${configConsumerKM.consumerId}/consumer_groups*`,
        },
        (req) => {
          const size = req.query.size ? Number(req.query.size) : 30
          const offset = req.query.offset ? Number(req.query.offset) : 0

          req.reply({
            statusCode: 200,
            body: paginate(params?.mockData ?? [], size, offset),
          })
        },
      ).as(params?.alias ?? 'getGroups')
    }

    const interceptExitGroupKM = (params?: {
      status?: number
      alias?: string
    }) => {
      cy.intercept(
        {
          method: 'DELETE',
          url: `${baseConfigKM.apiBaseUrl}/${configConsumerKM.workspace}/consumers/${configConsumerKM.consumerId}/consumer_groups/*`,
        },
        {
          statusCode: params?.status || 200,
          body: {},
        },
      ).as(params?.alias ?? 'exitGroup')
    }

    const interceptKMMultiPage = (params?: {
      mockData?: ConsumerGroup[]
      alias?: string
    }) => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/consumer_groups*`,
        },
        (req) => {
          const size = req.query.size ? Number(req.query.size) : 30
          const offset = req.query.offset ? Number(req.query.offset) : 0

          req.reply({
            statusCode: 200,
            body: paginate(params?.mockData ?? [], size, offset),
          })
        },
      ).as(params?.alias ?? 'getConsumerGroupsMultiPage')
    }

    const actionsDropdownTriggerQuery = '.kong-ui-entities-consumer-groups-list tbody tr:first-child [data-testid="dropdown-trigger"]'
    const actionsDropdownPopoverQuery = '[data-testid="1-actions-dropdown-popover"]'
    const deleteActionQuery = `${actionsDropdownPopoverQuery} [data-testid="action-entity-delete"]`
    const confirmationModalQuery = 'exit-group-modal'

    it('should show empty state and create consumer group cta', () => {
      interceptKM()

      cy.mount(ConsumerGroupList, {
        props: {
          cacheIdentifier: `consumer-group-list-${uuidv4()}`,
          config: baseConfigKM,
          canCreate: () => true,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getConsumerGroups')
      cy.get('.kong-ui-entities-consumer-groups-list').should('be.visible')
      cy.get('.table-empty-state').should('be.visible')
      cy.getTestId('empty-state-action').should('be.visible')
    })

    it('should hide empty state and create consumer group cta if user can not create', () => {
      interceptKM()

      cy.mount(ConsumerGroupList, {
        props: {
          cacheIdentifier: `consumer-group-list-${uuidv4()}`,
          config: baseConfigKM,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getConsumerGroups')
      cy.get('.kong-ui-entities-consumer-groups-list').should('be.visible')
      cy.get('.table-empty-state').should('be.visible')
      cy.getTestId('empty-state-action').should('not.exist')
    })

    it('should handle error state', () => {
      const testHandleErrorRequest = (message?: string) => {
        cy.intercept(
          {
            method: 'GET',
            url: `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/consumer_groups*`,
          },
          {
            statusCode: 500,
            body: message ? { message } : {},
          },
        ).as('getConsumerGroups')

        cy.mount(ConsumerGroupList, {
          props: {
            cacheIdentifier: `consumer-group-list-${uuidv4()}`,
            config: baseConfigKM,
            canCreate: () => false,
            canEdit: () => false,
            canDelete: () => false,
            canRetrieve: () => false,
          },
        })

        cy.wait('@getConsumerGroups')
        cy.get('.kong-ui-entities-consumer-groups-list').should('be.visible')
        cy.get('.table-error-state').should('be.visible')
        if (message) {
          cy.get('.table-error-state .empty-state-message').should('contain.text', message)
        }
      }

      testHandleErrorRequest()
      testHandleErrorRequest('Custom error message')
    })

    it('should show consumer group items', () => {
      interceptKM({
        mockData: consumerGroups5,
      })

      cy.mount(ConsumerGroupList, {
        props: {
          cacheIdentifier: `consumer-group-list-${uuidv4()}`,
          config: baseConfigKM,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getConsumerGroups')
      cy.get(
        '.kong-ui-entities-consumer-groups-list tr[data-testid="1"]',
      ).should('exist')
      cy.get(
        '.kong-ui-entities-consumer-groups-list tr[data-testid="2"]',
      ).should('exist')
    })

    it('should allow switching between pages', () => {
      interceptKMMultiPage({
        mockData: consumerGroups100,
      })

      cy.mount(ConsumerGroupList, {
        props: {
          cacheIdentifier: `consumer-group-list-${uuidv4()}`,
          config: baseConfigKM,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      const l = '.kong-ui-entities-consumer-groups-list'
      const p = '[data-testid="table-pagination"]'

      cy.wait('@getConsumerGroupsMultiPage')

      // Page #1
      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="29"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="30"]`).should('exist')

      cy.get(`${l} ${p}`).should('exist')
      cy.get(`${l} ${p} [data-testid="previous-button"]`).should(
        'have.attr',
        'disabled',
      )
      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      cy.wait('@getConsumerGroupsMultiPage')

      // Page #2
      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="31"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="32"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="59"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="60"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="previous-button"]`).should(
        'not.have.attr',
        'disabled',
      )
      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      cy.wait('@getConsumerGroupsMultiPage')

      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      // Page #4
      cy.get(`${l} tbody tr`).should('have.length', 10)
      cy.get(`${l} tbody tr[data-testid="91"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="92"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="99"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="100"]`).should('exist')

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
      const cacheIdentifier = `consumer-group-list-${uuidv4()}`

      interceptKMMultiPage({
        mockData: consumerGroups100,
      })

      cy.mount(ConsumerGroupList, {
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

      const l = '.kong-ui-entities-consumer-groups-list'
      const p = '[data-testid="table-pagination"]'

      cy.wait('@getConsumerGroupsMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="29"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="30"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).contains('30 items per page')
      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).click()
      cy.get(
        `${l} ${p} [data-testid="page-size-dropdown"] [value="15"]`,
      ).last().click()

      cy.wait('@getConsumerGroupsMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 15)
      cy.get(`${l} tbody tr[data-testid="1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="14"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="15"]`).should('exist')

      // Unmount and mount
      cy.get('@vueWrapper').then(wrapper => wrapper.unmount())
      cy.get(l).should('not.exist')
      cy.mount(ConsumerGroupList, {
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
      cy.get(`${l} tbody tr[data-testid="1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="14"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="15"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).contains('15 items per page')
      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).click()
      cy.get(
        `${l} ${p} [data-testid="page-size-dropdown"] [value="50"]`,
      ).last().click()

      cy.wait('@getConsumerGroupsMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 50)
      cy.get(`${l} tbody tr[data-testid="1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="49"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="50"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).contains('50 items per page')
    })

    it('should render correct Add to Group button when consumerId is provided', () => {
      interceptConsumerKM()

      cy.mount(ConsumerGroupList, {
        props: {
          cacheIdentifier: `consumer-group-list-${uuidv4()}`,
          config: configConsumerKM,
          canCreate: () => true,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getGroups')

      // click empty state cta
      cy.getTestId('empty-state-action').should('exist')
      cy.getTestId('empty-state-action').click()
      // add to group modal
      cy.getTestId('add-to-group-modal').should('exist')
    })

    it('should hide AddToGroupModal when modal emits cancel event', () => {
      interceptConsumerKM()

      cy.mount(ConsumerGroupList, {
        props: {
          cacheIdentifier: `consumer-group-list-${uuidv4()}`,
          config: configConsumerKM,
          canCreate: () => true,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      }).then(({ wrapper }) => wrapper)
        .as('vueWrapper')

      cy.wait('@getGroups')

      cy.getTestId('empty-state-action').click()
      cy.getTestId('add-to-group-modal').should('exist')

      cy.get('@vueWrapper').then(wrapper => wrapper.findComponent(AddToGroupModal).vm.$emit('cancel'))

      cy.getTestId('add-to-group-modal').should('not.exist')
    })

    it('should hide AddToGroupModal and emit add:success event when modal emits add:success event', () => {
      const expectedData = ['test 1', 'test 2']
      interceptConsumerKM()

      cy.mount(ConsumerGroupList, {
        props: {
          cacheIdentifier: `consumer-group-list-${uuidv4()}`,
          config: configConsumerKM,
          canCreate: () => true,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
          'onAdd:success': cy.spy().as('addSuccess'),
        },
      }).then(({ wrapper }) => wrapper)
        .as('vueWrapper')

      cy.wait('@getGroups')

      cy.getTestId('empty-state-action').click()
      cy.getTestId('add-to-group-modal').should('exist')

      cy.get('@vueWrapper').then(wrapper => wrapper.findComponent(AddToGroupModal).vm.$emit('add:success', expectedData))

      cy.get('@addSuccess').should('have.been.calledOnceWith', expectedData)
      cy.getTestId('add-to-group-modal').should('not.exist')
    })

    it('should not hide AddToGroupModal and emit add:success event when modal emits add:partial-success event',
      () => {
        const expectedData = ['test 1', 'test 2']
        interceptConsumerKM()

        cy.mount(ConsumerGroupList, {
          props: {
            cacheIdentifier: `consumer-group-list-${uuidv4()}`,
            config: configConsumerKM,
            canCreate: () => true,
            canEdit: () => false,
            canDelete: () => false,
            canRetrieve: () => false,
            'onAdd:success': cy.spy().as('addSuccess'),
          },
        }).then(({ wrapper }) => wrapper)
          .as('vueWrapper')

        cy.wait('@getGroups')

        cy.getTestId('empty-state-action').click()
        cy.getTestId('add-to-group-modal').should('exist')

        cy.get('@vueWrapper').then(wrapper => wrapper.findComponent(AddToGroupModal)
          .vm.$emit('add:partial-success', expectedData))

        cy.get('@addSuccess').should('have.been.calledOnceWith', expectedData)
        cy.getTestId('add-to-group-modal').should('exist')
      })

    it('should render correct Exit item in action dropdown',
      () => {
        interceptConsumerKM({
          mockData: consumerGroups5,
        })

        cy.mount(ConsumerGroupList, {
          props: {
            cacheIdentifier: `consumer-group-list-${uuidv4()}`,
            config: configConsumerKM,
            canCreate: () => true,
            canEdit: () => false,
            canDelete: () => true,
            canRetrieve: () => false,
          },
        }).then(({ wrapper }) => wrapper)
          .as('vueWrapper')

        cy.wait('@getGroups')

        cy.get('.kong-ui-entities-consumer-groups-list').should('be.visible')
        cy.get(actionsDropdownTriggerQuery).should('be.visible')
        cy.get(actionsDropdownTriggerQuery).click()
        cy.get(actionsDropdownPopoverQuery).should('be.visible')
        cy.get(deleteActionQuery).should('be.visible')
        cy.get(deleteActionQuery).should('have.text', 'Exit')
      })

    it('should hide Exit Group modal when this modal emits cancel event',
      () => {
        interceptConsumerKM({
          mockData: consumerGroups5,
        })

        cy.mount(ConsumerGroupList, {
          props: {
            cacheIdentifier: `consumer-group-list-${uuidv4()}`,
            config: configConsumerKM,
            canCreate: () => true,
            canEdit: () => false,
            canDelete: () => true,
            canRetrieve: () => false,
          },
        }).then(({ wrapper }) => wrapper)
          .as('vueWrapper')

        cy.wait('@getGroups')

        cy.getTestId(confirmationModalQuery).should('not.exist')

        cy.get(actionsDropdownTriggerQuery).click()
        cy.get(deleteActionQuery).should('be.visible').click()

        cy.getTestId(confirmationModalQuery).should('exist')

        cy.get('@vueWrapper').then(wrapper => wrapper.getComponent(`[data-testid="${confirmationModalQuery}"]`)
          .vm.$emit('cancel'))

        cy.getTestId(confirmationModalQuery).should('not.exist')
      })

    it('should exit group and emit remove:success event when modal emits proceed event',
      () => {
        interceptConsumerKM({
          mockData: consumerGroups5,
        })
        interceptExitGroupKM()

        cy.mount(ConsumerGroupList, {
          props: {
            cacheIdentifier: `consumer-group-list-${uuidv4()}`,
            config: configConsumerKM,
            canCreate: () => true,
            canEdit: () => false,
            canDelete: () => true,
            canRetrieve: () => false,
            'onRemove:success': cy.spy().as('removeSuccess'),
          },
        }).then(({ wrapper }) => wrapper)
          .as('vueWrapper')

        cy.wait('@getGroups')

        cy.getTestId(confirmationModalQuery).should('not.exist')

        cy.get(actionsDropdownTriggerQuery).click()
        cy.get(deleteActionQuery).should('be.visible').click()

        cy.getTestId(confirmationModalQuery).should('exist')

        cy.get('@vueWrapper').then(wrapper => wrapper.getComponent(`[data-testid="${confirmationModalQuery}"]`)
          .vm.$emit('proceed'))

        cy.wait('@exitGroup')

        cy.get('@removeSuccess').should('have.been.called')

        cy.getTestId(confirmationModalQuery).should('not.exist')
      })

    it('should emit error event when exiting fails',
      () => {
        interceptConsumerKM({
          mockData: consumerGroups5,
        })
        interceptExitGroupKM({ status: 500 })

        cy.mount(ConsumerGroupList, {
          props: {
            cacheIdentifier: `consumer-group-list-${uuidv4()}`,
            config: configConsumerKM,
            canCreate: () => true,
            canEdit: () => false,
            canDelete: () => true,
            canRetrieve: () => false,
            onError: cy.spy().as('errorSpy'),
          },
        }).then(({ wrapper }) => wrapper)
          .as('vueWrapper')

        cy.wait('@getGroups')

        cy.getTestId(confirmationModalQuery).should('not.exist')

        cy.get(actionsDropdownTriggerQuery).click()
        cy.get(deleteActionQuery).should('be.visible').click()

        cy.getTestId(confirmationModalQuery).should('exist')

        cy.get('@vueWrapper').then(wrapper => wrapper.getComponent(`[data-testid="${confirmationModalQuery}"]`)
          .vm.$emit('proceed'))

        cy.wait('@exitGroup')

        cy.get('@errorSpy').should('have.been.called')

        cy.getTestId(confirmationModalQuery).should('exist')
      })
  })

  describe('Konnect', () => {
    const baseConfigKonnect: KonnectConsumerGroupListConfig = {
      app: 'konnect',
      controlPlaneId: '1234-abcd-ilove-cats',
      apiBaseUrl: '/us/kong-api',
      createRoute: 'create-consumer-group',
      getViewRoute: () => 'view-consumer-group',
      getEditRoute: () => 'edit-consumer-group',
    }
    const configConsumerKonnect: KonnectConsumerGroupListConfig = {
      app: 'konnect',
      controlPlaneId: '1234-abcd-ilove-cats',
      apiBaseUrl: '/us/kong-api',
      createRoute: 'create-consumer-group',
      getViewRoute: () => 'view-consumer-group',
      getEditRoute: () => 'edit-consumer-group',
      consumerId: '5921d16a-3e1d-4936-b21f-e5cae587415c',
      consumerUsername: 'Test Consumer',
    }

    const interceptKonnect = (params?: {
      mockData?: ConsumerGroup[]
      alias?: string
    }) => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/consumer_groups*`,
        },
        {
          statusCode: 200,
          body: {
            data: params?.mockData ?? [],
            total: params?.mockData?.length ?? 0,
          },
        },
      ).as(params?.alias ?? 'getConsumerGroups')
    }
    const interceptConsumerKonnect = (params?: {
      mockData?: ConsumerGroup[]
      alias?: string
    }) => {
      cy.intercept(
        {
          method: 'GET',
          url: `${configConsumerKonnect.apiBaseUrl}/v2/control-planes/${configConsumerKonnect.controlPlaneId}/core-entities/consumers/${configConsumerKonnect.consumerId}/consumer_groups*`,
        },
        {
          statusCode: 200,
          body: {
            consumer_groups: params?.mockData ?? [],
          },
        },
      ).as(params?.alias ?? 'getGroups')
    }
    const interceptExitGroupKonnect = (params?: {
      status?: number
      alias?: string
    }) => {
      cy.intercept(
        {
          method: 'DELETE',
          url: `${configConsumerKonnect.apiBaseUrl}/v2/control-planes/${configConsumerKonnect.controlPlaneId}/core-entities/consumers/${configConsumerKonnect.consumerId}/consumer_groups/*`,
        },
        {
          statusCode: params?.status || 200,
          body: {},
        },
      ).as(params?.alias ?? 'exitGroup')
    }

    const interceptKonnectMultiPage = (params?: {
      mockData?: ConsumerGroup[]
      alias?: string
    }) => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/consumer_groups*`,
        },
        (req) => {
          const size = req.query.size ? Number(req.query.size) : 30
          const offset = req.query.offset ? Number(req.query.offset) : 0

          req.reply({
            statusCode: 200,
            body: paginate(params?.mockData ?? [], size, offset),
          })
        },
      ).as(params?.alias ?? 'getConsumerGroupsMultiPage')
    }

    const actionsDropdownTriggerQuery = '.kong-ui-entities-consumer-groups-list tbody tr:first-child [data-testid="dropdown-trigger"]'
    const actionsDropdownPopoverQuery = '[data-testid="1-actions-dropdown-popover"]'
    const deleteActionQuery = `${actionsDropdownPopoverQuery} [data-testid="action-entity-delete"]`
    const confirmationModalQuery = 'exit-group-modal'

    it('should show empty state and create consumer group cta', () => {
      interceptKonnect()

      cy.mount(ConsumerGroupList, {
        props: {
          cacheIdentifier: `consumer-group-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => true,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getConsumerGroups')
      cy.get('.kong-ui-entities-consumer-groups-list').should('be.visible')
      cy.getTestId('consumer-groups-entity-empty-state').should('be.visible')
      cy.getTestId('entity-create-button').should('be.visible')
    })

    it('should hide empty state and create consumer group cta if user can not create', () => {
      interceptKonnect()

      cy.mount(ConsumerGroupList, {
        props: {
          cacheIdentifier: `consumer-group-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getConsumerGroups')
      cy.get('.kong-ui-entities-consumer-groups-list').should('be.visible')
      cy.getTestId('consumer-groups-entity-empty-state').should('be.visible')
      cy.getTestId('entity-create-button').should('not.exist')
    })

    it('should handle error state', () => {
      const testHandleErrorRequest = (message?: string) => {
        cy.intercept(
          {
            method: 'GET',
            url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/consumer_groups*`,
          },
          {
            statusCode: 500,
            body: message ? { message } : {},
          },
        ).as('getConsumerGroups')

        cy.mount(ConsumerGroupList, {
          props: {
            cacheIdentifier: `consumer-group-list-${uuidv4()}`,
            config: baseConfigKonnect,
            canCreate: () => false,
            canEdit: () => false,
            canDelete: () => false,
            canRetrieve: () => false,
          },
        })

        cy.wait('@getConsumerGroups')
        cy.get('.kong-ui-entities-consumer-groups-list').should('be.visible')
        cy.get('.table-error-state').should('be.visible')
        if (message) {
          cy.get('.table-error-state .empty-state-message').should('contain.text', message)
        }
      }

      testHandleErrorRequest()
      testHandleErrorRequest('Custom error message')
    })

    it('should show consumer group items', () => {
      interceptKonnect({
        mockData: consumerGroups5,
      })

      cy.mount(ConsumerGroupList, {
        props: {
          cacheIdentifier: `consumer-group-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getConsumerGroups')
      cy.get(
        '.kong-ui-entities-consumer-groups-list tr[data-testid="1"]',
      ).should('exist')
      cy.get(
        '.kong-ui-entities-consumer-groups-list tr[data-testid="2"]',
      ).should('exist')
    })

    it('should allow switching between pages', () => {
      interceptKonnectMultiPage({
        mockData: consumerGroups100,
      })

      cy.mount(ConsumerGroupList, {
        props: {
          cacheIdentifier: `consumer-group-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      const l = '.kong-ui-entities-consumer-groups-list'
      const p = '[data-testid="table-pagination"]'

      cy.wait('@getConsumerGroupsMultiPage')

      // Page #1
      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="29"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="30"]`).should('exist')

      cy.get(`${l} ${p}`).should('exist')
      cy.get(`${l} ${p} [data-testid="previous-button"]`).should(
        'have.attr',
        'disabled',
      )
      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      cy.wait('@getConsumerGroupsMultiPage')

      // Page #2
      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="31"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="32"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="59"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="60"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="previous-button"]`).should(
        'not.have.attr',
        'disabled',
      )
      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      cy.wait('@getConsumerGroupsMultiPage')

      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      // Page #4
      cy.get(`${l} tbody tr`).should('have.length', 10)
      cy.get(`${l} tbody tr[data-testid="91"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="92"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="99"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="100"]`).should('exist')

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
      const cacheIdentifier = `consumer-group-list-${uuidv4()}`

      interceptKonnectMultiPage({
        mockData: consumerGroups100,
      })

      cy.mount(ConsumerGroupList, {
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

      const l = '.kong-ui-entities-consumer-groups-list'
      const p = '[data-testid="table-pagination"]'

      cy.wait('@getConsumerGroupsMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="29"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="30"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).contains('30 items per page')
      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).click()
      cy.get(
        `${l} ${p} [data-testid="page-size-dropdown"] [value="15"]`,
      ).last().click()

      cy.wait('@getConsumerGroupsMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 15)
      cy.get(`${l} tbody tr[data-testid="1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="14"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="15"]`).should('exist')

      // Unmount and mount
      cy.get('@vueWrapper').then(wrapper => wrapper.unmount())
      cy.get(l).should('not.exist')
      cy.mount(ConsumerGroupList, {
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
      cy.get(`${l} tbody tr[data-testid="1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="14"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="15"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).contains('15 items per page')
      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).click()
      cy.get(
        `${l} ${p} [data-testid="page-size-dropdown"] [value="50"]`,
      ).last().click()

      cy.wait('@getConsumerGroupsMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 50)
      cy.get(`${l} tbody tr[data-testid="1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="49"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="50"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).contains('50 items per page')
    })

    it('should render correct Add to Group button when consumerId is provided', () => {
      interceptConsumerKonnect()

      cy.mount(ConsumerGroupList, {
        props: {
          cacheIdentifier: `consumer-group-list-${uuidv4()}`,
          config: configConsumerKonnect,
          canCreate: () => true,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getGroups')

      // click empty state cta
      cy.getTestId('entity-create-button').should('exist')
      cy.getTestId('entity-create-button').click()
      // add to group modal
      cy.getTestId('add-to-group-modal').should('exist')
    })

    it('should hide AddToGroupModal when modal emits cancel event', () => {
      interceptConsumerKonnect()

      cy.mount(ConsumerGroupList, {
        props: {
          cacheIdentifier: `consumer-group-list-${uuidv4()}`,
          config: configConsumerKonnect,
          canCreate: () => true,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      }).then(({ wrapper }) => wrapper)
        .as('vueWrapper')

      cy.wait('@getGroups')

      cy.getTestId('entity-create-button').click()
      cy.getTestId('add-to-group-modal').should('exist')

      cy.get('@vueWrapper').then(wrapper => wrapper.findComponent(AddToGroupModal).vm.$emit('cancel'))

      cy.getTestId('add-to-group-modal').should('not.exist')
    })

    it('should hide AddToGroupModal and emit add:success event when modal emits add:success event', () => {
      const expectedData = ['test 1', 'test 2']
      interceptConsumerKonnect()

      cy.mount(ConsumerGroupList, {
        props: {
          cacheIdentifier: `consumer-group-list-${uuidv4()}`,
          config: configConsumerKonnect,
          canCreate: () => true,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
          'onAdd:success': cy.spy().as('addSuccess'),
        },
      }).then(({ wrapper }) => wrapper)
        .as('vueWrapper')

      cy.wait('@getGroups')

      cy.getTestId('entity-create-button').click()
      cy.getTestId('add-to-group-modal').should('exist')

      cy.get('@vueWrapper').then(wrapper => wrapper.findComponent(AddToGroupModal).vm.$emit('add:success', expectedData))

      cy.get('@addSuccess').should('have.been.calledOnceWith', expectedData)
      cy.getTestId('add-to-group-modal').should('not.exist')
    })

    it('should not hide AddToGroupModal and emit add:success event when modal emits add:partial-success event',
      () => {
        const expectedData = ['test 1', 'test 2']
        interceptConsumerKonnect()

        cy.mount(ConsumerGroupList, {
          props: {
            cacheIdentifier: `consumer-group-list-${uuidv4()}`,
            config: configConsumerKonnect,
            canCreate: () => true,
            canEdit: () => false,
            canDelete: () => false,
            canRetrieve: () => false,
            'onAdd:success': cy.spy().as('addSuccess'),
          },
        }).then(({ wrapper }) => wrapper)
          .as('vueWrapper')

        cy.wait('@getGroups')

        cy.getTestId('entity-create-button').click()
        cy.getTestId('add-to-group-modal').should('exist')

        cy.get('@vueWrapper').then(wrapper => wrapper.findComponent(AddToGroupModal)
          .vm.$emit('add:partial-success', expectedData))

        cy.get('@addSuccess').should('have.been.calledOnceWith', expectedData)
        cy.getTestId('add-to-group-modal').should('exist')
      })

    it('should render correct Exit item in action dropdown',
      () => {
        interceptConsumerKonnect({
          mockData: consumerGroups5,
        })

        cy.mount(ConsumerGroupList, {
          props: {
            cacheIdentifier: `consumer-group-list-${uuidv4()}`,
            config: configConsumerKonnect,
            canCreate: () => true,
            canEdit: () => false,
            canDelete: () => true,
            canRetrieve: () => false,
          },
        }).then(({ wrapper }) => wrapper)
          .as('vueWrapper')

        cy.wait('@getGroups')

        cy.get('.kong-ui-entities-consumer-groups-list').should('be.visible')
        cy.get(actionsDropdownTriggerQuery).should('be.visible')
        cy.get(actionsDropdownTriggerQuery).click()
        cy.get(actionsDropdownPopoverQuery).should('be.visible')
        cy.get(deleteActionQuery).should('be.visible')
        cy.get(deleteActionQuery).should('have.text', 'Exit')
      })

    it('should hide Exit Group modal when this modal emits cancel event',
      () => {
        interceptConsumerKonnect({
          mockData: consumerGroups5,
        })

        cy.mount(ConsumerGroupList, {
          props: {
            cacheIdentifier: `consumer-group-list-${uuidv4()}`,
            config: configConsumerKonnect,
            canCreate: () => true,
            canEdit: () => false,
            canDelete: () => true,
            canRetrieve: () => false,
          },
        }).then(({ wrapper }) => wrapper)
          .as('vueWrapper')

        cy.wait('@getGroups')

        cy.getTestId(confirmationModalQuery).should('not.exist')

        cy.get(actionsDropdownTriggerQuery).click()
        cy.get(deleteActionQuery).should('be.visible').click()

        cy.getTestId(confirmationModalQuery).should('exist')

        cy.get('@vueWrapper').then(wrapper => wrapper.getComponent(`[data-testid="${confirmationModalQuery}"]`)
          .vm.$emit('cancel'))

        cy.getTestId(confirmationModalQuery).should('not.exist')
      })

    it('should exit group and emit remove:success event when modal emits proceed event',
      () => {
        interceptConsumerKonnect({
          mockData: consumerGroups5,
        })
        interceptExitGroupKonnect()

        cy.mount(ConsumerGroupList, {
          props: {
            cacheIdentifier: `consumer-group-list-${uuidv4()}`,
            config: configConsumerKonnect,
            canCreate: () => true,
            canEdit: () => false,
            canDelete: () => true,
            canRetrieve: () => false,
            'onRemove:success': cy.spy().as('removeSuccess'),
          },
        }).then(({ wrapper }) => wrapper)
          .as('vueWrapper')

        cy.wait('@getGroups')

        cy.getTestId(confirmationModalQuery).should('not.exist')

        cy.get(actionsDropdownTriggerQuery).click()
        cy.get(deleteActionQuery).should('be.visible').click()

        cy.getTestId(confirmationModalQuery).should('exist')

        cy.get('@vueWrapper').then(wrapper => wrapper.getComponent(`[data-testid="${confirmationModalQuery}"]`)
          .vm.$emit('proceed'))

        cy.wait('@exitGroup')

        cy.get('@removeSuccess').should('have.been.called')

        cy.getTestId(confirmationModalQuery).should('not.exist')
      })

    it('should emit error event when exiting fails',
      () => {
        interceptConsumerKonnect({
          mockData: consumerGroups5,
        })
        interceptExitGroupKonnect({ status: 500 })

        cy.mount(ConsumerGroupList, {
          props: {
            cacheIdentifier: `consumer-group-list-${uuidv4()}`,
            config: configConsumerKonnect,
            canCreate: () => true,
            canEdit: () => false,
            canDelete: () => true,
            canRetrieve: () => false,
            onError: cy.spy().as('errorSpy'),
          },
        }).then(({ wrapper }) => wrapper)
          .as('vueWrapper')

        cy.wait('@getGroups')

        cy.getTestId(confirmationModalQuery).should('not.exist')

        cy.get(actionsDropdownTriggerQuery).click()
        cy.get(deleteActionQuery).should('be.visible').click()

        cy.getTestId(confirmationModalQuery).should('exist')

        cy.get('@vueWrapper').then(wrapper => wrapper.getComponent(`[data-testid="${confirmationModalQuery}"]`)
          .vm.$emit('proceed'))

        cy.wait('@exitGroup')

        cy.get('@errorSpy').should('have.been.called')

        cy.getTestId(confirmationModalQuery).should('exist')
      })
  })

  describe('Konnect - workspace URL building', () => {
    const wsConfig: KonnectConsumerGroupListConfig = {
      app: 'konnect',
      controlPlaneId: '1234-abcd-ilove-cats',
      apiBaseUrl: '/us/kong-api',
      isExactMatch: false,
      createRoute: 'create-consumer-group',
      getViewRoute: () => 'view-consumer-group',
      getEditRoute: () => 'edit-consumer-group',
    }

    describe('ID lookup', () => {
      const id = '00d6b886-e8a9-445e-bab3-ecf6db908d8f'
      const baseUrl = `${wsConfig.apiBaseUrl}/v2/control-planes/${wsConfig.controlPlaneId}/core-entities/default/consumer_groups`

      // Register before the ID intercept: Cypress runs the most recently added match first
      const interceptList = () => {
        cy.intercept({ method: 'GET', url: `${baseUrl}*` }, (req) => {
          if (req.url.includes('/consumer_groups/search')) {
            throw new Error(`unexpected search request: ${req.url}`)
          }
          req.reply({ statusCode: 200, body: { data: [{
            id: 'listed-entity-id',
            name: 'listed-entity',
            tags: [],
          }], offset: null } })
        }).as('getList')
      }

      const mountList = () => {
        cy.mount(ConsumerGroupList, {
          props: {
            cacheIdentifier: `consumer-group-list-${uuidv4()}`,
            // `isExactMatch: false` would send the query as fuzzy filter params; leave it unset like Konnect does
            config: { ...wsConfig, isExactMatch: undefined, workspace: 'default' },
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
            consumer_group: {
              id,
              name: 'looked-up-entity',
              tags: [],
            },
            consumers: [],
          } },
        ).as('getById')
        mountList()

        cy.get('.kong-ui-entity-filter-input input')
          .should('have.attr', 'placeholder', 'Filter by name or exact ID')
          .type(id)
        cy.wait('@getById').its('request.url').should((url: string) => {
          const { pathname, searchParams } = new URL(url)
          expect(pathname.endsWith(`/core-entities/default/consumer_groups/${id}`)).to.equal(true)
          expect(searchParams.has('filter[name][contains]')).to.equal(false)
          expect(searchParams.get('list_consumers')).to.equal('false')
        })
        cy.get('.kong-ui-entities-consumer-groups-list tbody').should('contain.text', 'looked-up-entity')
        cy.get('.kong-ui-entities-consumer-groups-list tbody').should('not.contain.text', 'listed-entity')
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
        cy.get('.kong-ui-entities-consumer-groups-list').should('contain.text', 'No results found')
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
      const configWithWorkspace = { ...wsConfig, workspace: 'default' }
      cy.intercept(
        {
          method: 'GET',
          url: `${wsConfig.apiBaseUrl}/v2/control-planes/${wsConfig.controlPlaneId}/core-entities/default/consumer_groups*`,
        },
        { statusCode: 200, body: { data: [], total: 0 } },
      ).as('getWithWorkspace')

      cy.mount(ConsumerGroupList, {
        props: {
          cacheIdentifier: `consumer-group-list-${uuidv4()}`,
          config: configWithWorkspace,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getWithWorkspace')
      cy.get('.kong-ui-entities-consumer-groups-list').should('be.visible')
    })

    it('uses non-default workspace name in fetch URL', () => {
      const configWithWorkspace = { ...wsConfig, workspace: 'my-workspace' }
      cy.intercept(
        {
          method: 'GET',
          url: `${wsConfig.apiBaseUrl}/v2/control-planes/${wsConfig.controlPlaneId}/core-entities/my-workspace/consumer_groups*`,
        },
        { statusCode: 200, body: { data: [], total: 0 } },
      ).as('getWithMyWorkspace')

      cy.mount(ConsumerGroupList, {
        props: {
          cacheIdentifier: `consumer-group-list-${uuidv4()}`,
          config: configWithWorkspace,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getWithMyWorkspace')
      cy.get('.kong-ui-entities-consumer-groups-list').should('be.visible')
    })

    it('omits workspace segment when workspace is not provided', () => {
      cy.intercept(
        {
          method: 'GET',
          url: `${wsConfig.apiBaseUrl}/v2/control-planes/${wsConfig.controlPlaneId}/core-entities/consumer_groups*`,
        },
        { statusCode: 200, body: { data: [], total: 0 } },
      ).as('getNoWorkspace')

      cy.mount(ConsumerGroupList, {
        props: {
          cacheIdentifier: `consumer-group-list-${uuidv4()}`,
          config: wsConfig,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getNoWorkspace')
      cy.get('.kong-ui-entities-consumer-groups-list').should('be.visible')
    })

    const searchCases = [
      { title: 'with workspace', workspace: 'default', path: 'core-entities/default/consumer_groups' },
      { title: 'without workspace', workspace: undefined, path: 'core-entities/consumer_groups' },
    ]

    searchCases.forEach(({ title, workspace, path }) => {
      it(`uses the search URL when filtering ${title}`, () => {
        const baseUrl = `${wsConfig.apiBaseUrl}/v2/control-planes/${wsConfig.controlPlaneId}/${path}`

        cy.intercept(
          { method: 'GET', url: `${baseUrl}*` },
          (req) => {
            if (!req.url.includes('/consumer_groups/search')) {
              req.reply({ statusCode: 200, body: { data: consumerGroups5, total: consumerGroups5.length } })
            }
          },
        ).as('getList')

        cy.intercept(
          { method: 'GET', url: `${baseUrl}/search*` },
          { statusCode: 200, body: { data: [{ id: 'search-hit-id', name: 'search-hit' }], offset: null } },
        ).as('search')

        cy.mount(ConsumerGroupList, {
          props: {
            cacheIdentifier: `consumer-group-list-${uuidv4()}`,
            // Leave isExactMatch unset as Konnect does: `false` makes the url builder send the query as fuzzy filter params
            config: { ...wsConfig, isExactMatch: undefined, workspace },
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
        cy.get('.kong-ui-entities-consumer-groups-list tbody').should('contain.text', 'search-hit')
      })
    })

    it('keeps the exact lookup when isExactMatch is set', () => {
      const baseUrl = `${wsConfig.apiBaseUrl}/v2/control-planes/${wsConfig.controlPlaneId}/core-entities/consumer_groups`

      cy.intercept(
        { method: 'GET', url: `${baseUrl}*` },
        (req) => {
          if (req.url.includes('/consumer_groups/search')) {
            throw new Error(`unexpected search request: ${req.url}`)
          }
          req.reply({ statusCode: 200, body: { data: consumerGroups5, total: consumerGroups5.length } })
        },
      ).as('getList')

      cy.intercept(
        { method: 'GET', url: `${baseUrl}/search-hit*` },
        { statusCode: 200, body: { consumer_group: { id: 'search-hit-id', name: 'search-hit' } } },
      ).as('getExact')

      cy.mount(ConsumerGroupList, {
        props: {
          cacheIdentifier: `consumer-group-list-${uuidv4()}`,
          config: { ...wsConfig, isExactMatch: true },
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
      cy.wait('@getExact').its('request.url').should('match', /\/core-entities\/consumer_groups\/search-hit(\?|$)/)
    })
  })
})

describe('<ConsumerGroupList /> - managed_by column', () => {
  const managedByColumnClass = '.kong-ui-entities-consumer-groups-list'

  const baseConfigKonnect: KonnectConsumerGroupListConfig = {
    app: 'konnect',
    controlPlaneId: '1234-abcd-ilove-cats',
    apiBaseUrl: '/us/kong-api',
    createRoute: 'create-consumer-group',
    getViewRoute: () => 'view-consumer-group',
    getEditRoute: () => 'edit-consumer-group',
  }

  const consumerGroupsWithManagedBy = consumerGroups5.map(row => ({
    ...row,
    managed_by: { service: 'gw-manager' },
  }))

  const mountList = (options: { managedByEnabled?: boolean } = {}) => {
    cy.mount(ConsumerGroupList, {
      props: {
        cacheIdentifier: `consumer-group-list-managed-by-${uuidv4()}`,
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
        url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/consumer_groups*`,
      },
      {
        statusCode: 200,
        body: {
          data: consumerGroupsWithManagedBy,
          total: consumerGroupsWithManagedBy.length,
        },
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
