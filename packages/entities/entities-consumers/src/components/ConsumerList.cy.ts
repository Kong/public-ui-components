// Cypress component test spec file
import type { App } from 'vue'
import { ENTITIES_FEATURE_FLAGS } from '@kong-ui-public/entities-shared'
import type { Consumer } from '../../fixtures/mockData'
import {
  consumers100,
  consumers5,
  paginate,
} from '../../fixtures/mockData'
import type {
  KongManagerConsumerListConfig,
  KonnectConsumerListConfig,
} from '../types'
import ConsumerList from './ConsumerList.vue'
import AddConsumerModal from './AddConsumerModal.vue'
import { v4 as uuidv4 } from 'uuid'

describe('<ConsumerList />', () => {
  beforeEach(() => {
    cy.on('uncaught:exception', err => !err.message.includes('ResizeObserver loop limit exceeded'))
  })

  describe('Kong Manager', () => {
    const baseConfigKM: KongManagerConsumerListConfig = {
      app: 'kongManager',
      workspace: 'default',
      apiBaseUrl: '/kong-manager',
      isExactMatch: false,
      filterSchema: {},
      createRoute: 'create-consumer',
      getViewRoute: () => 'view-consumer',
      getEditRoute: () => 'edit-consumer',
    }
    const configGroupKM: KongManagerConsumerListConfig = {
      app: 'kongManager',
      workspace: 'default',
      apiBaseUrl: '/kong-manager',
      isExactMatch: false,
      paginatedEndpoint: true,
      filterSchema: {},
      createRoute: 'create-consumer',
      getViewRoute: () => 'view-consumer',
      getEditRoute: () => 'edit-consumer',
      consumerGroupId: '5921d16a-3e1d-4936-b21f-e5cae587415c',
      consumerGroupName: 'Test Group',
    }

    const interceptKM = (params?: {
      mockData?: Consumer[]
      alias?: string
    }) => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/consumers*`,
        },
        {
          statusCode: 200,
          body: {
            data: params?.mockData ?? [],
            total: params?.mockData?.length ?? 0,
          },
        },
      ).as(params?.alias ?? 'getConsumers')
    }

    const interceptGroupKM = (params?: {
      mockData?: Consumer[]
      alias?: string
    }) => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKM.apiBaseUrl}/${configGroupKM.workspace}/consumer_groups/${configGroupKM.consumerGroupId}/consumers*`,
        },
        (req) => {
          const size = req.query.size ? Number(req.query.size) : 30
          const offset = req.query.offset ? Number(req.query.offset) : 0

          req.reply({
            statusCode: 200,
            body: paginate(params?.mockData ?? [], size, offset),
          })
        },
      ).as(params?.alias ?? 'getGroupConsumers')
    }

    const interceptRemoveGroupKM = (params?: {
      status?: number
      alias?: string
    }) => {
      cy.intercept(
        {
          method: 'DELETE',
          url: `${baseConfigKM.apiBaseUrl}/${configGroupKM.workspace}/consumer_groups/${configGroupKM.consumerGroupId}/consumers/*`,
        },
        {
          statusCode: params?.status || 200,
          body: {},
        },
      ).as(params?.alias ?? 'removeGroupConsumer')
    }

    const interceptKMMultiPage = (params?: {
      mockData?: Consumer[]
      alias?: string
    }) => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/consumers*`,
        },
        (req) => {
          const size = req.query.size ? Number(req.query.size) : 30
          const offset = req.query.offset ? Number(req.query.offset) : 0

          req.reply({
            statusCode: 200,
            body: paginate(params?.mockData ?? [], size, offset),
          })
        },
      ).as(params?.alias ?? 'getConsumersMultiPage')
    }

    const actionsDropdownTriggerQuery = '.kong-ui-entities-consumers-list tbody tr:first-child [data-testid="dropdown-trigger"]'
    const actionsDropdownPopoverQuery = '[data-testid="consumer.1-actions-dropdown-popover"]'
    const removeActionQuery = `${actionsDropdownPopoverQuery} [data-testid="action-entity-delete"]`
    const confirmationModalQuery = 'remove-consumer-modal'

    it('should show empty state and create consumer cta', () => {
      interceptKM()

      cy.mount(ConsumerList, {
        props: {
          cacheIdentifier: `consumer-list-${uuidv4()}`,
          config: baseConfigKM,
          canCreate: () => true,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getConsumers')
      cy.get('.kong-ui-entities-consumers-list').should('be.visible')
      cy.get('.table-empty-state').should('be.visible')
      cy.getTestId('empty-state-action').should('be.visible')
    })

    it('should hide empty state and create consumer cta if user can not create', () => {
      interceptKM()

      cy.mount(ConsumerList, {
        props: {
          cacheIdentifier: `consumer-list-${uuidv4()}`,
          config: baseConfigKM,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getConsumers')
      cy.get('.kong-ui-entities-consumers-list').should('be.visible')
      cy.get('.table-empty-state').should('be.visible')
      cy.getTestId('empty-state-action').should('not.exist')
    })

    it('should handle error state', () => {
      const testHandleErrorRequest = (message?: string) => {
        cy.intercept(
          {
            method: 'GET',
            url: `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/consumers*`,
          },
          {
            statusCode: 500,
            body: message ? { message } : {},
          },
        ).as('getConsumers')

        cy.mount(ConsumerList, {
          props: {
            cacheIdentifier: `consumer-list-${uuidv4()}`,
            config: baseConfigKM,
            canCreate: () => false,
            canEdit: () => false,
            canDelete: () => false,
            canRetrieve: () => false,
          },
        })

        cy.wait('@getConsumers')
        cy.get('.kong-ui-entities-consumers-list').should('be.visible')
        cy.get('.table-error-state').should('be.visible')
        if (message) {
          cy.get('.table-error-state .empty-state-message').should('contain.text', message)
        }
      }

      testHandleErrorRequest()
      testHandleErrorRequest('Custom error message')
    })

    it('should show consumer items', () => {
      interceptKM({
        mockData: consumers5,
      })

      cy.mount(ConsumerList, {
        props: {
          cacheIdentifier: `consumer-list-${uuidv4()}`,
          config: baseConfigKM,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getConsumers')
      cy.get(
        '.kong-ui-entities-consumers-list tr[data-testid="consumer.1"]',
      ).should('exist')
      cy.get(
        '.kong-ui-entities-consumers-list tr[data-testid="consumer.2"]',
      ).should('exist')
    })

    it('should allow switching between pages', () => {
      interceptKMMultiPage({
        mockData: consumers100,
      })

      cy.mount(ConsumerList, {
        props: {
          cacheIdentifier: `consumer-list-${uuidv4()}`,
          config: baseConfigKM,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      const l = '.kong-ui-entities-consumers-list'
      const p = '[data-testid="table-pagination"]'

      cy.wait('@getConsumersMultiPage')

      // Page #1
      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="consumer.1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.29"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.30"]`).should('exist')

      cy.get(`${l} ${p}`).should('exist')
      cy.get(`${l} ${p} [data-testid="previous-button"]`).should(
        'have.attr',
        'disabled',
      )
      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      cy.wait('@getConsumersMultiPage')

      // Page #2
      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="consumer.31"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.32"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.59"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.60"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="previous-button"]`).should(
        'not.have.attr',
        'disabled',
      )
      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      cy.wait('@getConsumersMultiPage')

      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      // Page #4
      cy.get(`${l} tbody tr`).should('have.length', 10)
      cy.get(`${l} tbody tr[data-testid="consumer.91"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.92"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.99"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.100"]`).should('exist')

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
      const cacheIdentifier = `consumer-list-${uuidv4()}`

      interceptKMMultiPage({
        mockData: consumers100,
      })

      cy.mount(ConsumerList, {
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

      const l = '.kong-ui-entities-consumers-list'
      const p = '[data-testid="table-pagination"]'

      cy.wait('@getConsumersMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="consumer.1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.29"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.30"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).contains('30 items per page')
      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).click()
      cy.get(
        `${l} ${p} [data-testid="page-size-dropdown"] [value="15"]`,
      ).last().click()

      cy.wait('@getConsumersMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 15)
      cy.get(`${l} tbody tr[data-testid="consumer.1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.14"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.15"]`).should('exist')

      // Unmount and mount
      cy.get('@vueWrapper').then(wrapper => wrapper.unmount())
      cy.get(l).should('not.exist')
      cy.mount(ConsumerList, {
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
      cy.get(`${l} tbody tr[data-testid="consumer.1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.14"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.15"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).contains('15 items per page')
      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).click()
      cy.get(
        `${l} ${p} [data-testid="page-size-dropdown"] [value="50"]`,
      ).last().click()

      cy.wait('@getConsumersMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 50)
      cy.get(`${l} tbody tr[data-testid="consumer.1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.49"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.50"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).contains('50 items per page')
    })

    it('should render correct Add Consumer button when consumerGroupId is provided', () => {
      interceptGroupKM()

      cy.mount(ConsumerList, {
        props: {
          cacheIdentifier: `consumer-list-${uuidv4()}`,
          config: configGroupKM,
          canCreate: () => true,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getGroupConsumers')

      cy.getTestId('empty-state-action').should('exist')
    })

    it('should render AddConsumerModal onclick Add Consumer button when consumerGroupId is provided', () => {
      interceptGroupKM()

      cy.mount(ConsumerList, {
        props: {
          cacheIdentifier: `consumer-list-${uuidv4()}`,
          config: configGroupKM,
          canCreate: () => true,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getGroupConsumers')

      cy.getTestId('empty-state-action').click()
      cy.getTestId('add-consumer-modal').should('exist')
    })

    it('should hide AddConsumerModal when modal emits cancel event', () => {
      interceptGroupKM()

      cy.mount(ConsumerList, {
        props: {
          cacheIdentifier: `consumer-list-${uuidv4()}`,
          config: configGroupKM,
          canCreate: () => true,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      }).then(({ wrapper }) => wrapper)
        .as('vueWrapper')

      cy.wait('@getGroupConsumers')

      cy.getTestId('empty-state-action').click()
      cy.getTestId('add-consumer-modal').should('exist')

      cy.get('@vueWrapper').then(wrapper => wrapper.findComponent(AddConsumerModal).vm.$emit('cancel'))

      cy.getTestId('add-consumer-modal').should('not.exist')
    })

    it('should hide AddConsumerModal and emit add:success event when modal emits add:success event', () => {
      const expectedData = ['test 1', 'test 2']
      interceptGroupKM()

      cy.mount(ConsumerList, {
        props: {
          cacheIdentifier: `consumer-list-${uuidv4()}`,
          config: configGroupKM,
          canCreate: () => true,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
          'onAdd:success': cy.spy().as('addSuccess'),
        },
      }).then(({ wrapper }) => wrapper)
        .as('vueWrapper')

      cy.wait('@getGroupConsumers')

      cy.getTestId('empty-state-action').click()
      cy.getTestId('add-consumer-modal').should('exist')

      cy.get('@vueWrapper').then(wrapper => wrapper.findComponent(AddConsumerModal).vm.$emit('add:success', expectedData))

      cy.get('@addSuccess').should('have.been.calledOnceWith', expectedData)
      cy.getTestId('add-consumer-modal').should('not.exist')
    })

    it('should not hide AddConsumerModal and emit add:success event when modal emits add:partial-success event',
      () => {
        const expectedData = ['test 1', 'test 2']
        interceptGroupKM()

        cy.mount(ConsumerList, {
          props: {
            cacheIdentifier: `consumer-list-${uuidv4()}`,
            config: configGroupKM,
            canCreate: () => true,
            canEdit: () => false,
            canDelete: () => false,
            canRetrieve: () => false,
            'onAdd:success': cy.spy().as('addSuccess'),
          },
        }).then(({ wrapper }) => wrapper)
          .as('vueWrapper')

        cy.wait('@getGroupConsumers')

        cy.getTestId('empty-state-action').click()
        cy.getTestId('add-consumer-modal').should('exist')

        cy.get('@vueWrapper').then(wrapper => wrapper.findComponent(AddConsumerModal)
          .vm.$emit('add:partial-success', expectedData))

        cy.get('@addSuccess').should('have.been.calledOnceWith', expectedData)
        cy.getTestId('add-consumer-modal').should('exist')
      })

    it('should render correct Remove item in action dropdown',
      () => {
        interceptGroupKM({
          mockData: consumers5,
        })

        cy.mount(ConsumerList, {
          props: {
            cacheIdentifier: `consumer-list-${uuidv4()}`,
            config: configGroupKM,
            canCreate: () => true,
            canEdit: () => false,
            canDelete: () => true,
            canRetrieve: () => false,
          },
        }).then(({ wrapper }) => wrapper)
          .as('vueWrapper')

        cy.wait('@getGroupConsumers')

        cy.get('.kong-ui-entities-consumers-list').should('be.visible')
        cy.get(actionsDropdownTriggerQuery).should('be.visible')
        cy.get(actionsDropdownTriggerQuery).click()
        cy.get(actionsDropdownPopoverQuery).should('be.visible')
        cy.get(removeActionQuery).should('be.visible')
        cy.get(removeActionQuery).should('have.text', 'Remove')
      })

    it('should hide Remove Consumer modal when this modal emits cancel event',
      () => {
        interceptGroupKM({
          mockData: consumers5,
        })

        cy.mount(ConsumerList, {
          props: {
            cacheIdentifier: `consumer-list-${uuidv4()}`,
            config: configGroupKM,
            canCreate: () => true,
            canEdit: () => false,
            canDelete: () => true,
            canRetrieve: () => false,
          },
        }).then(({ wrapper }) => wrapper)
          .as('vueWrapper')

        cy.wait('@getGroupConsumers')

        cy.getTestId(confirmationModalQuery).should('not.exist')

        cy.get(actionsDropdownTriggerQuery).click()
        cy.get(removeActionQuery).should('be.visible').click()

        cy.getTestId(confirmationModalQuery).should('exist')

        cy.get('@vueWrapper').then(wrapper => wrapper.getComponent(`[data-testid="${confirmationModalQuery}"]`)
          .vm.$emit('cancel'))

        cy.getTestId(confirmationModalQuery).should('not.exist')
      })

    it('should remove Consumer and emit remove:success event when modal emits proceed event',
      () => {
        interceptGroupKM({
          mockData: consumers5,
        })
        interceptRemoveGroupKM()

        cy.mount(ConsumerList, {
          props: {
            cacheIdentifier: `consumer-list-${uuidv4()}`,
            config: configGroupKM,
            canCreate: () => true,
            canEdit: () => false,
            canDelete: () => true,
            canRetrieve: () => false,
            'onRemove:success': cy.spy().as('removeSuccess'),
          },
        }).then(({ wrapper }) => wrapper)
          .as('vueWrapper')

        cy.wait('@getGroupConsumers')

        cy.getTestId(confirmationModalQuery).should('not.exist')

        cy.get(actionsDropdownTriggerQuery).click()
        cy.get(removeActionQuery).should('be.visible').click()

        cy.getTestId(confirmationModalQuery).should('exist')

        cy.get('@vueWrapper').then(wrapper => wrapper.getComponent(`[data-testid="${confirmationModalQuery}"]`)
          .vm.$emit('proceed'))

        cy.wait('@removeGroupConsumer')

        cy.get('@removeSuccess').should('have.been.called')

        cy.getTestId(confirmationModalQuery).should('not.exist')
      })

    it('should emit error event when removing fails',
      () => {
        interceptGroupKM({
          mockData: consumers5,
        })
        interceptRemoveGroupKM({ status: 500 })

        cy.mount(ConsumerList, {
          props: {
            cacheIdentifier: `consumer-list-${uuidv4()}`,
            config: configGroupKM,
            canCreate: () => true,
            canEdit: () => false,
            canDelete: () => true,
            canRetrieve: () => false,
            onError: cy.spy().as('errorSpy'),
          },
        }).then(({ wrapper }) => wrapper)
          .as('vueWrapper')

        cy.wait('@getGroupConsumers')

        cy.getTestId(confirmationModalQuery).should('not.exist')

        cy.get(actionsDropdownTriggerQuery).click()
        cy.get(removeActionQuery).should('be.visible').click()

        cy.getTestId(confirmationModalQuery).should('exist')

        cy.get('@vueWrapper').then(wrapper => wrapper.getComponent(`[data-testid="${confirmationModalQuery}"]`)
          .vm.$emit('proceed'))

        cy.wait('@removeGroupConsumer')

        cy.get('@errorSpy').should('have.been.called')

        cy.getTestId(confirmationModalQuery).should('exist')
      })
  })

  describe('Konnect', () => {
    const baseConfigKonnect: KonnectConsumerListConfig = {
      app: 'konnect',
      controlPlaneId: '1234-abcd-ilove-cats',
      apiBaseUrl: '/us/kong-api',
      createRoute: 'create-consumer',
      getViewRoute: () => 'view-consumer',
      getEditRoute: () => 'edit-consumer',
    }
    const configGroupKonnect: KonnectConsumerListConfig = {
      app: 'konnect',
      controlPlaneId: '1234-abcd-ilove-cats',
      apiBaseUrl: '/us/kong-api',
      createRoute: 'create-consumer',
      getViewRoute: () => 'view-consumer',
      getEditRoute: () => 'edit-consumer',
      consumerGroupId: '5921d16a-3e1d-4936-b21f-e5cae587415c',
      consumerGroupName: 'Test Group',
    }

    const interceptKonnect = (params?: {
      mockData?: Consumer[]
      alias?: string
    }) => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/consumers*`,
        },
        {
          statusCode: 200,
          body: {
            data: params?.mockData ?? [],
            total: params?.mockData?.length ?? 0,
          },
        },
      ).as(params?.alias ?? 'getConsumers')
    }
    const interceptGroupKonnect = (params?: {
      mockData?: Consumer[]
      alias?: string
    }) => {
      cy.intercept(
        {
          method: 'GET',
          url: `${configGroupKonnect.apiBaseUrl}/v2/control-planes/${configGroupKonnect.controlPlaneId}/core-entities/consumer_groups/${configGroupKonnect.consumerGroupId}/consumers*`,
        },
        {
          statusCode: 200,
          body: {
            consumers: params?.mockData ?? [],
          },
        },
      ).as(params?.alias ?? 'getGroupConsumers')
    }
    const interceptRemoveGroupKonnect = (params?: {
      status?: number
      alias?: string
    }) => {
      cy.intercept(
        {
          method: 'DELETE',
          url: `${configGroupKonnect.apiBaseUrl}/v2/control-planes/${configGroupKonnect.controlPlaneId}/core-entities/consumer_groups/${configGroupKonnect.consumerGroupId}/consumers/*`,
        },
        {
          statusCode: params?.status || 200,
          body: {},
        },
      ).as(params?.alias ?? 'removeGroupConsumer')
    }

    const interceptKonnectMultiPage = (params?: {
      mockData?: Consumer[]
      alias?: string
    }) => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/consumers*`,
        },
        (req) => {
          const size = req.query.size ? Number(req.query.size) : 30
          const offset = req.query.offset ? Number(req.query.offset) : 0

          req.reply({
            statusCode: 200,
            body: paginate(params?.mockData ?? [], size, offset),
          })
        },
      ).as(params?.alias ?? 'getConsumersMultiPage')
    }

    const actionsDropdownTriggerQuery = '.kong-ui-entities-consumers-list tbody tr:first-child [data-testid="dropdown-trigger"]'
    const actionsDropdownPopoverQuery = '[data-testid="consumer.1-actions-dropdown-popover"]'
    const removeActionQuery = `${actionsDropdownPopoverQuery} [data-testid="action-entity-delete"]`
    const confirmationModalQuery = 'remove-consumer-modal'

    it('should show empty state and create consumer cta', () => {
      interceptKonnect()

      cy.mount(ConsumerList, {
        props: {
          cacheIdentifier: `consumer-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => true,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getConsumers')
      cy.get('.kong-ui-entities-consumers-list').should('be.visible')
      cy.getTestId('consumers-entity-empty-state').should('be.visible')
      cy.getTestId('entity-create-button').should('be.visible')
    })

    it('should hide empty state and create consumer cta if user can not create', () => {
      interceptKonnect()

      cy.mount(ConsumerList, {
        props: {
          cacheIdentifier: `consumer-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getConsumers')
      cy.get('.kong-ui-entities-consumers-list').should('be.visible')
      cy.getTestId('consumers-entity-empty-state').should('be.visible')
      cy.getTestId('entity-create-button').should('not.exist')
    })

    it('should handle error state', () => {
      const testHandleErrorRequest = (message?: string) => {
        cy.intercept(
          {
            method: 'GET',
            url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/consumers*`,
          },
          {
            statusCode: 500,
            body: message ? { message } : {},
          },
        ).as('getConsumers')

        cy.mount(ConsumerList, {
          props: {
            cacheIdentifier: `consumer-list-${uuidv4()}`,
            config: baseConfigKonnect,
            canCreate: () => false,
            canEdit: () => false,
            canDelete: () => false,
            canRetrieve: () => false,
          },
        })

        cy.wait('@getConsumers')
        cy.get('.kong-ui-entities-consumers-list').should('be.visible')
        cy.get('.table-error-state').should('be.visible')
        if (message) {
          cy.get('.table-error-state .empty-state-message').should('contain.text', message)
        }
      }

      testHandleErrorRequest()
      testHandleErrorRequest('Custom error message')
    })

    it('should show consumer items', () => {
      interceptKonnect({
        mockData: consumers5,
      })

      cy.mount(ConsumerList, {
        props: {
          cacheIdentifier: `consumer-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getConsumers')
      cy.get(
        '.kong-ui-entities-consumers-list tr[data-testid="consumer.1"]',
      ).should('exist')
      cy.get(
        '.kong-ui-entities-consumers-list tr[data-testid="consumer.2"]',
      ).should('exist')
    })

    it('should allow switching between pages', () => {
      interceptKonnectMultiPage({
        mockData: consumers100,
      })

      cy.mount(ConsumerList, {
        props: {
          cacheIdentifier: `consumer-list-${uuidv4()}`,
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      const l = '.kong-ui-entities-consumers-list'
      const p = '[data-testid="table-pagination"]'

      cy.wait('@getConsumersMultiPage')

      // Page #1
      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="consumer.1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.29"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.30"]`).should('exist')

      cy.get(`${l} ${p}`).should('exist')
      cy.get(`${l} ${p} [data-testid="previous-button"]`).should(
        'have.attr',
        'disabled',
      )
      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      cy.wait('@getConsumersMultiPage')

      // Page #2
      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="consumer.31"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.32"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.59"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.60"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="previous-button"]`).should(
        'not.have.attr',
        'disabled',
      )
      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      cy.wait('@getConsumersMultiPage')

      cy.get(`${l} ${p} [data-testid="next-button"]`)
        .click() // next page

      // Page #4
      cy.get(`${l} tbody tr`).should('have.length', 10)
      cy.get(`${l} tbody tr[data-testid="consumer.91"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.92"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.99"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.100"]`).should('exist')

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
      const cacheIdentifier = `consumer-list-${uuidv4()}`

      interceptKonnectMultiPage({
        mockData: consumers100,
      })

      cy.mount(ConsumerList, {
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

      const l = '.kong-ui-entities-consumers-list'
      const p = '[data-testid="table-pagination"]'

      cy.wait('@getConsumersMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 30)
      cy.get(`${l} tbody tr[data-testid="consumer.1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.29"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.30"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).contains('30 items per page')
      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).click()
      cy.get(
        `${l} ${p} [data-testid="page-size-dropdown"] [value="15"]`,
      ).last().click()

      cy.wait('@getConsumersMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 15)
      cy.get(`${l} tbody tr[data-testid="consumer.1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.14"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.15"]`).should('exist')

      // Unmount and mount
      cy.get('@vueWrapper').then(wrapper => wrapper.unmount())
      cy.get(l).should('not.exist')
      cy.mount(ConsumerList, {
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
      cy.get(`${l} tbody tr[data-testid="consumer.1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.14"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.15"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).contains('15 items per page')
      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).click()
      cy.get(
        `${l} ${p} [data-testid="page-size-dropdown"] [value="50"]`,
      ).last().click()

      cy.wait('@getConsumersMultiPage')

      cy.get(`${l} tbody tr`).should('have.length', 50)
      cy.get(`${l} tbody tr[data-testid="consumer.1"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.2"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.49"]`).should('exist')
      cy.get(`${l} tbody tr[data-testid="consumer.50"]`).should('exist')

      cy.get(`${l} ${p} [data-testid="page-size-dropdown"]`).contains('50 items per page')
    })

    it('should render correct Add Consumer button when consumerGroupId is provided', () => {
      interceptGroupKonnect()

      cy.mount(ConsumerList, {
        props: {
          cacheIdentifier: `consumer-list-${uuidv4()}`,
          config: configGroupKonnect,
          canCreate: () => true,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getGroupConsumers')

      cy.getTestId('entity-create-button').should('exist')
    })

    it('should render AddConsumerModal onclick Add Consumer button when consumerGroupId is provided', () => {
      interceptGroupKonnect()

      cy.mount(ConsumerList, {
        props: {
          cacheIdentifier: `consumer-list-${uuidv4()}`,
          config: configGroupKonnect,
          canCreate: () => true,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getGroupConsumers')

      cy.getTestId('entity-create-button').click()
      cy.getTestId('add-consumer-modal').should('exist')
    })

    it('should hide AddConsumerModal when modal emits cancel event', () => {
      interceptGroupKonnect()

      cy.mount(ConsumerList, {
        props: {
          cacheIdentifier: `consumer-list-${uuidv4()}`,
          config: configGroupKonnect,
          canCreate: () => true,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      }).then(({ wrapper }) => wrapper)
        .as('vueWrapper')

      cy.wait('@getGroupConsumers')

      cy.getTestId('entity-create-button').click()
      cy.getTestId('add-consumer-modal').should('exist')

      cy.get('@vueWrapper').then(wrapper => wrapper.findComponent(AddConsumerModal).vm.$emit('cancel'))

      cy.getTestId('add-consumer-modal').should('not.exist')
    })

    it('should hide AddConsumerModal and emit add:success event when modal emits add:success event', () => {
      const expectedData = ['test 1', 'test 2']
      interceptGroupKonnect()

      cy.mount(ConsumerList, {
        props: {
          cacheIdentifier: `consumer-list-${uuidv4()}`,
          config: configGroupKonnect,
          canCreate: () => true,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
          'onAdd:success': cy.spy().as('addSuccess'),
        },
      }).then(({ wrapper }) => wrapper)
        .as('vueWrapper')

      cy.wait('@getGroupConsumers')

      cy.getTestId('entity-create-button').click()
      cy.getTestId('add-consumer-modal').should('exist')

      cy.get('@vueWrapper').then(wrapper => wrapper.findComponent(AddConsumerModal).vm.$emit('add:success', expectedData))

      cy.get('@addSuccess').should('have.been.calledOnceWith', expectedData)
      cy.getTestId('add-consumer-modal').should('not.exist')
    })

    it('should not hide AddConsumerModal and emit add:success event when modal emits add:partial-success event',
      () => {
        const expectedData = ['test 1', 'test 2']
        interceptGroupKonnect()

        cy.mount(ConsumerList, {
          props: {
            cacheIdentifier: `consumer-list-${uuidv4()}`,
            config: configGroupKonnect,
            canCreate: () => true,
            canEdit: () => false,
            canDelete: () => false,
            canRetrieve: () => false,
            'onAdd:success': cy.spy().as('addSuccess'),
          },
        }).then(({ wrapper }) => wrapper)
          .as('vueWrapper')

        cy.wait('@getGroupConsumers')

        cy.getTestId('entity-create-button').click()
        cy.getTestId('add-consumer-modal').should('exist')

        cy.get('@vueWrapper').then(wrapper => wrapper.findComponent(AddConsumerModal)
          .vm.$emit('add:partial-success', expectedData))

        cy.get('@addSuccess').should('have.been.calledOnceWith', expectedData)
        cy.getTestId('add-consumer-modal').should('exist')
      })

    it('should render correct Remove item in action dropdown',
      () => {
        interceptGroupKonnect({
          mockData: consumers5,
        })

        cy.mount(ConsumerList, {
          props: {
            cacheIdentifier: `consumer-list-${uuidv4()}`,
            config: configGroupKonnect,
            canCreate: () => true,
            canEdit: () => false,
            canDelete: () => true,
            canRetrieve: () => false,
          },
        }).then(({ wrapper }) => wrapper)
          .as('vueWrapper')

        cy.wait('@getGroupConsumers')

        cy.get('.kong-ui-entities-consumers-list').should('be.visible')
        cy.get(actionsDropdownTriggerQuery).should('be.visible')
        cy.get(actionsDropdownTriggerQuery).click()
        cy.get(actionsDropdownPopoverQuery).should('be.visible')
        cy.get(removeActionQuery).should('be.visible')
        cy.get(removeActionQuery).should('have.text', 'Remove')
      })

    it('should hide Remove Consumer modal when this modal emits cancel event',
      () => {
        interceptGroupKonnect({
          mockData: consumers5,
        })

        cy.mount(ConsumerList, {
          props: {
            cacheIdentifier: `consumer-list-${uuidv4()}`,
            config: configGroupKonnect,
            canCreate: () => true,
            canEdit: () => false,
            canDelete: () => true,
            canRetrieve: () => false,
          },
        }).then(({ wrapper }) => wrapper)
          .as('vueWrapper')

        cy.wait('@getGroupConsumers')

        cy.getTestId(confirmationModalQuery).should('not.exist')

        cy.get(actionsDropdownTriggerQuery).click()
        cy.get(removeActionQuery).should('be.visible').click()

        cy.getTestId(confirmationModalQuery).should('exist')

        cy.get('@vueWrapper').then(wrapper => wrapper.getComponent(`[data-testid="${confirmationModalQuery}"]`)
          .vm.$emit('cancel'))

        cy.getTestId(confirmationModalQuery).should('not.exist')
      })

    it('should remove Consumer and emit remove:success event when modal emits proceed event',
      () => {
        interceptGroupKonnect({
          mockData: consumers5,
        })
        interceptRemoveGroupKonnect()

        cy.mount(ConsumerList, {
          props: {
            cacheIdentifier: `consumer-list-${uuidv4()}`,
            config: configGroupKonnect,
            canCreate: () => true,
            canEdit: () => false,
            canDelete: () => true,
            canRetrieve: () => false,
            'onRemove:success': cy.spy().as('removeSuccess'),
          },
        }).then(({ wrapper }) => wrapper)
          .as('vueWrapper')

        cy.wait('@getGroupConsumers')

        cy.getTestId(confirmationModalQuery).should('not.exist')

        cy.get(actionsDropdownTriggerQuery).click()
        cy.get(removeActionQuery).should('be.visible').click()

        cy.getTestId(confirmationModalQuery).should('exist')

        cy.get('@vueWrapper').then(wrapper => wrapper.getComponent(`[data-testid="${confirmationModalQuery}"]`)
          .vm.$emit('proceed'))

        cy.wait('@removeGroupConsumer')

        cy.get('@removeSuccess').should('have.been.called')

        cy.getTestId(confirmationModalQuery).should('not.exist')
      })

    it('should emit error event when removing fails',
      () => {
        interceptGroupKonnect({
          mockData: consumers5,
        })
        interceptRemoveGroupKonnect({ status: 500 })

        cy.mount(ConsumerList, {
          props: {
            cacheIdentifier: `consumer-list-${uuidv4()}`,
            config: configGroupKonnect,
            canCreate: () => true,
            canEdit: () => false,
            canDelete: () => true,
            canRetrieve: () => false,
            onError: cy.spy().as('errorSpy'),
          },
        }).then(({ wrapper }) => wrapper)
          .as('vueWrapper')

        cy.wait('@getGroupConsumers')

        cy.getTestId(confirmationModalQuery).should('not.exist')

        cy.get(actionsDropdownTriggerQuery).click()
        cy.get(removeActionQuery).should('be.visible').click()

        cy.getTestId(confirmationModalQuery).should('exist')

        cy.get('@vueWrapper').then(wrapper => wrapper.getComponent(`[data-testid="${confirmationModalQuery}"]`)
          .vm.$emit('proceed'))

        cy.wait('@removeGroupConsumer')

        cy.get('@errorSpy').should('have.been.called')

        cy.getTestId(confirmationModalQuery).should('exist')
      })
  })

  describe('Konnect - workspace URL building', () => {
    const wsConfig: KonnectConsumerListConfig = {
      app: 'konnect',
      controlPlaneId: '1234-abcd-ilove-cats',
      apiBaseUrl: '/us/kong-api',
      createRoute: 'create-consumer',
      getViewRoute: () => 'view-consumer',
      getEditRoute: () => 'edit-consumer',
    }

    describe('ID lookup', () => {
      const id = '00d6b886-e8a9-445e-bab3-ecf6db908d8f'
      const baseUrl = `${wsConfig.apiBaseUrl}/v2/control-planes/${wsConfig.controlPlaneId}/core-entities/default/consumers`

      // Register before the ID intercept: Cypress runs the most recently added match first
      const interceptList = () => {
        cy.intercept({ method: 'GET', url: `${baseUrl}*` }, (req) => {
          if (req.url.includes('/consumers/search')) {
            throw new Error(`unexpected search request: ${req.url}`)
          }
          req.reply({ statusCode: 200, body: { data: [{
            id: 'listed-entity-id',
            username: 'listed-entity',
            custom_id: null,
            tags: [],
          }], offset: null } })
        }).as('getList')
      }

      const mountList = () => {
        cy.mount(ConsumerList, {
          props: {
            cacheIdentifier: `consumer-list-${uuidv4()}`,
            config: { ...wsConfig, workspace: 'default' },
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
            username: 'looked-up-entity',
            custom_id: null,
            tags: [],
          } },
        ).as('getById')
        mountList()

        cy.get('.kong-ui-entity-filter-input input')
          .should('have.attr', 'placeholder', 'Filter by name or exact ID')
          .type(id)
        cy.wait('@getById').its('request.url').should((url: string) => {
          const { pathname, searchParams } = new URL(url)
          expect(pathname.endsWith(`/core-entities/default/consumers/${id}`)).to.equal(true)
          expect(searchParams.has('filter[name][contains]')).to.equal(false)
        })
        cy.get('.kong-ui-entities-consumers-list tbody').should('contain.text', 'looked-up-entity')
        cy.get('.kong-ui-entities-consumers-list tbody').should('not.contain.text', 'listed-entity')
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
        cy.get('.kong-ui-entities-consumers-list').should('contain.text', 'No results found')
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
          url: `${wsConfig.apiBaseUrl}/v2/control-planes/${wsConfig.controlPlaneId}/core-entities/default/consumers*`,
        },
        { statusCode: 200, body: { data: [], total: 0 } },
      ).as('getWithWorkspace')

      cy.mount(ConsumerList, {
        props: {
          cacheIdentifier: `consumer-list-${uuidv4()}`,
          config: configWithWorkspace,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getWithWorkspace')
      cy.get('.kong-ui-entities-consumers-list').should('be.visible')
    })

    it('uses workspace-scoped search URL when filtering with workspace', () => {
      const configWithWorkspace = { ...wsConfig, workspace: 'default' }
      cy.intercept(
        {
          method: 'GET',
          url: `${wsConfig.apiBaseUrl}/v2/control-planes/${wsConfig.controlPlaneId}/core-entities/default/consumers*`,
        },
        (req) => {
          if (!req.url.includes('/consumers/search')) {
            req.reply({ statusCode: 200, body: { data: consumers5, total: consumers5.length } })
          }
        },
      ).as('getWithWorkspace')

      cy.intercept(
        {
          method: 'GET',
          url: `${wsConfig.apiBaseUrl}/v2/control-planes/${wsConfig.controlPlaneId}/core-entities/default/consumers/search*`,
        },
        { statusCode: 200, body: { data: [], total: 0 } },
      ).as('searchWithWorkspace')

      cy.mount(ConsumerList, {
        props: {
          cacheIdentifier: `consumer-list-${uuidv4()}`,
          config: configWithWorkspace,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getWithWorkspace')
      cy.get('.kong-ui-entity-filter-input input').type('consumer.1')
      cy.wait('@searchWithWorkspace').its('request.url').then((url) => {
        // KSearch pages with `size` + `offset`; it ignores `page[size]`/`page[number]`
        const { pathname, searchParams } = new URL(url)
        expect(pathname.endsWith('/consumers/search')).to.equal(true)
        expect(searchParams.has('filter[name][contains]')).to.equal(true)
        expect(Number(searchParams.get('size'))).to.be.greaterThan(0)
        expect(searchParams.has('page[size]')).to.equal(false)
        expect(searchParams.has('page[number]')).to.equal(false)
      })
    })

    it('uses non-default workspace name in fetch URL', () => {
      const configWithWorkspace = { ...wsConfig, workspace: 'my-workspace' }
      cy.intercept(
        {
          method: 'GET',
          url: `${wsConfig.apiBaseUrl}/v2/control-planes/${wsConfig.controlPlaneId}/core-entities/my-workspace/consumers*`,
        },
        { statusCode: 200, body: { data: [], total: 0 } },
      ).as('getWithMyWorkspace')

      cy.mount(ConsumerList, {
        props: {
          cacheIdentifier: `consumer-list-${uuidv4()}`,
          config: configWithWorkspace,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getWithMyWorkspace')
      cy.get('.kong-ui-entities-consumers-list').should('be.visible')
    })

    it('omits workspace segment when workspace is not provided', () => {
      cy.intercept(
        {
          method: 'GET',
          url: `${wsConfig.apiBaseUrl}/v2/control-planes/${wsConfig.controlPlaneId}/core-entities/consumers*`,
        },
        { statusCode: 200, body: { data: [], total: 0 } },
      ).as('getNoWorkspace')

      cy.mount(ConsumerList, {
        props: {
          cacheIdentifier: `consumer-list-${uuidv4()}`,
          config: wsConfig,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getNoWorkspace')
      cy.get('.kong-ui-entities-consumers-list').should('be.visible')
    })

    it('keeps the exact lookup when isExactMatch is set in a workspace', () => {
      const baseUrl = `${wsConfig.apiBaseUrl}/v2/control-planes/${wsConfig.controlPlaneId}/core-entities/default/consumers`

      cy.intercept({ method: 'GET', url: `${baseUrl}*` }, (req) => {
        if (req.url.includes('/consumers/search')) {
          throw new Error(`unexpected search request: ${req.url}`)
        }
        req.reply({ statusCode: 200, body: { data: consumers5, total: consumers5.length } })
      }).as('getList')
      cy.intercept(
        { method: 'GET', url: `${baseUrl}/consumer.1*` },
        { statusCode: 200, body: consumers5[0] },
      ).as('getExact')

      cy.mount(ConsumerList, {
        props: {
          cacheIdentifier: `consumer-list-${uuidv4()}`,
          config: { ...wsConfig, workspace: 'default', isExactMatch: true },
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        },
      })

      cy.wait('@getList')
      cy.get('.kong-ui-entity-filter-input input').type('consumer.1')
      cy.wait('@getExact').its('request.url').should('match', /\/core-entities\/default\/consumers\/consumer\.1(\?|$)/)
    })
  })
})

describe('<ConsumerList /> - managed_by column', () => {
  const managedByColumnClass = '.kong-ui-entities-consumers-list'

  const baseConfigKonnect: KonnectConsumerListConfig = {
    app: 'konnect',
    controlPlaneId: '1234-abcd-ilove-cats',
    apiBaseUrl: '/us/kong-api',
    createRoute: 'create-consumer',
    getViewRoute: () => 'view-consumer',
    getEditRoute: () => 'edit-consumer',
  }

  const consumersWithManagedBy = consumers5.map(row => ({
    ...row,
    managed_by: { service: 'gw-manager' },
  }))

  const mountList = (options: { managedByEnabled?: boolean } = {}) => {
    cy.mount(ConsumerList, {
      props: {
        cacheIdentifier: `consumer-list-managed-by-${uuidv4()}`,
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
        url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/consumers*`,
      },
      {
        statusCode: 200,
        body: {
          data: consumersWithManagedBy,
          total: consumersWithManagedBy.length,
        },
      },
    )
  })

  it('omits the managed_by column entirely while the flag is off', () => {
    mountList()

    cy.get(`${managedByColumnClass} thead th`).should('contain.text', 'Username')
    cy.get(`${managedByColumnClass} thead th`).should('not.contain.text', 'Managed By')
    cy.getTestId('column-visibility-menu-button').click()
    cy.getTestId('column-visibility-menu-item-managed_by').should('not.exist')
  })

  it('offers managed_by in the visibility menu but keeps it hidden while the flag is on', () => {
    mountList({ managedByEnabled: true })

    cy.get(`${managedByColumnClass} thead th`).should('contain.text', 'Username')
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
