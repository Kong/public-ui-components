import { defineComponent, h } from 'vue'
import { describe, expect, it, vi, afterEach, beforeEach } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import type { Locator } from 'vitest/browser'
import type { Router } from 'vue-router'
import { createMemoryHistory, createRouter } from 'vue-router'
import { mockRequest, renderComponent } from '@test-utils/browser'
import type { MockedRequest } from '@test-utils/browser'
import { type KongManagerPluginFormConfig, type KonnectPluginFormConfig } from '../types'
import {
  credentialSchema,
  plugin1,
  aclCredential1,
  scopedService,
  scopedConsumer,
  customPluginSchema,
} from '../../fixtures/mockData'
import schemaCors from '../../fixtures/schemas/cors'
import schemaMocking from '../../fixtures/schemas/mocking'
import schemaOidc from '../../fixtures/schemas/oidc'
import schemaRateLimiting from '../../fixtures/schemas/rate-limiting'
import schemaRateLimitingAdvanced from '../../fixtures/schemas/rate-limiting-advanced'
import PluginForm from './PluginForm.vue'
import { PLUGIN_METADATA } from '../definitions/metadata'
import basicAuthCredentialSchema from '../definitions/schemas/credentials/mockedBasicAuthSchema.json'
import jwtCredentialSchema from '../definitions/schemas/credentials/mockedJwtSchema.json'
import keyAuthCredentialSchema from '../definitions/schemas/credentials/mockedKeyAuthSchema.json'
import { FEATURE_FLAGS } from '../constants'

const baseConfigKonnect: KonnectPluginFormConfig = {
  app: 'konnect',
  apiBaseUrl: '/us/kong-api',
  controlPlaneId: 'abc-123-i-love-cats',
  cancelRoute: { name: 'home' },
}

const baseConfigKM: KongManagerPluginFormConfig = {
  app: 'kongManager',
  workspace: 'default',
  apiBaseUrl: '/kong-manager',
  cancelRoute: { name: 'home' },
}

type Requests = MockedRequest[]

/**
 * Wait until each of the given mocks has recorded a request, like waiting for a Cypress alias.
 * A later duplicate request (for example a partial fetched by two components) must not fail the wait,
 * as Cypress only waited for the first one.
 */
const waitForRequests = async (...mocks: Requests[]): Promise<void> => {
  for (const requests of mocks) {
    await expect.poll(() => requests.length).toBeGreaterThanOrEqual(1)
  }
}

/** The bounding box of the element a locator finds. The element has to be there already. */
const getRect = (locator: Locator): DOMRect => locator.element().getBoundingClientRect()

/** Like a Cypress intercept glob where `*` stays within one path segment: only answer the requests whose pathname matches the pattern, so a list mock spares nested paths */
const pathMatches = (pattern: RegExp) => (request: MockedRequest): boolean => pattern.test(request.url.pathname)

const emptyList = { data: [], offset: null, next: null }

describe('<PluginForm />', () => {
  describe('Kong Manager', () => {
    // Create a new router instance for each test
    let router: Router

    const interceptKMSchema = (params?: {
      mockData?: object
      credential?: boolean
    }) => {
      return mockRequest({
        method: 'get',
        url: params?.credential
          ? `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/schemas/*`
          : `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/schemas/plugins/*`,
        status: 200,
        body: params?.mockData ?? schemaCors,
      })
    }

    const interceptKMCreatePlugin = (params?: {
      mockData?: object
      status?: number
      entityId?: string
      credential?: boolean
    }) => {
      const url = params?.credential
        ? `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/consumers/${params.entityId}/acls`
        : `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/plugins`

      return mockRequest({
        method: 'post',
        url,
        status: params?.status ?? 200,
        body: params?.mockData ?? plugin1,
      })
    }

    /**
     * Intercepts requests for a specific scoped entity and prefetched data
     *   For instance, if some `service` was selected, thus we are in edit mode, this intercepts the given `entityType=service`.
     *   In the `interceptScopedEntitiesData` function it intercepts basically all entities, the `disabledFields` is used for prevent
     *   unnecessary fetches since some fields might be disabled thus such request will not be performed, awaiting such requests will result in
     *   timeout and cause the test to fail.
     */
    const interceptKMScopedEntity = async (params: {
      entityType: string
      mockData?: object
      disabledFields?: string[]
    }, pluginType: string) => {
      // The scoped entity request was never awaited in KM suites
      await mockRequest({
        method: 'get',
        // This intercepts requests like: /kong-manager/default/services/<id>
        url: `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/${params.entityType}/*`,
        when: pathMatches(new RegExp(`^${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/${params.entityType}/[^/]+$`)),
        status: 200,
        body: params?.mockData ?? scopedService,
      })

      return interceptScopedEntitiesData(pluginType, params.disabledFields)
    }

    /**
     * This function intercepts all entities' list requests, and returns the recorded requests of each for the caller to wait for.
     */
    const interceptScopedEntitiesData = (pluginType: string, disabledFields: string[] = []) => {
      // slice out `global` scope since we have them in every definition
      return Promise.all(PLUGIN_METADATA[pluginType].scope.slice(1).filter(scope => !disabledFields.includes(scope)).map((entityType) => {
        return mockRequest({
          method: 'get',
          // This intercepts requests like: /kong-manager/default/services
          url: `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/${entityType}*`,
          when: pathMatches(new RegExp(`^${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/${entityType}[^/]*$`)),
          status: 200,
          body: emptyList,
        })
      }))
    }

    const interceptKMOperatePlugin = (params: {
      method: 'get' | 'patch'
      id: string
      mockData?: object
      status?: number
      credential?: boolean
      entityType?: string
      entityId?: string
    }) => {
      let url: string
      if (params?.credential) {
        url = `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/consumers/${params.entityId}/acls/${params.id}`
      } else if (params?.entityType && params?.entityId) {
        url = `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/${params.entityType}/${params.entityId}/plugins/${params.id}`
      } else {
        url = `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/plugins/${params.id}`
      }

      return mockRequest({
        method: params.method,
        url,
        status: params?.status ?? 200,
        body: params.mockData ?? plugin1,
      })
    }

    beforeEach(() => {
      // Initialize a new router before each test
      router = createRouter({
        routes: [
          { path: '/', name: 'home', component: { template: '<div>ListPage</div>' } },
          { path: '/select-plugin', name: 'select-plugin', component: { template: '<div>SelectPage</div>' } },
        ],
        history: createMemoryHistory(),
      })
    })

    it('should show create form - cors plugin', async () => {
      const pluginType = 'cors'
      const getPluginSchema = await interceptKMSchema()

      const screen = await renderComponent(PluginForm, {
        props: {
          config: baseConfigKM,
          pluginType,
        },
        router,
      })

      await waitForRequests(getPluginSchema)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      // button state
      await expect.element(screen.getByTestId('plugin-create-form-submit')).toBeVisible()
      await expect.element(screen.getByTestId('plugin-create-form-submit')).toBeEnabled()
      await expect.element(screen.getByTestId('plugin-create-form-cancel')).toBeVisible()

      // free-form layout
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toHaveClass('new-form-layout')
      await expect.element(screen.getByTestId('form-section-plugin-scope')).toBeVisible()
      await expect.element(screen.getByTestId('form-section-plugin-config')).toBeVisible()
      await expect.element(screen.getByTestId('form-section-general-info')).toBeVisible()

      // scope fields
      await expect.poll(() => screen.getByCss('.k-radio').elements()).toHaveLength(2)
      await expect.element(screen.getByCss('.scope-detail')).not.toBeVisible()
      await screen.getByCss('.k-radio').nth(1).click()
      await expect.element(screen.getByCss('.scope-detail')).toBeVisible()
      await expect.element(screen.getByTestId('ff-service')).toBeVisible()
      await expect.element(screen.getByTestId('ff-route')).toBeVisible()

      // general fields
      await expect.element(screen.getByTestId('ff-enabled')).toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-instance_name')).toBeVisible()
      await expect.element(screen.getByTestId('ff-tags')).toBeVisible()

      // plugin config fields
      await expect.element(screen.getByTestId('ff-config.credentials')).toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-config.private_network')).toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-array-config.origins')).toBeInTheDocument()
    })

    it('should show create form - mocking plugin', async () => {
      const getPluginSchema = await interceptKMSchema({ mockData: schemaMocking })
      const pluginType = 'mocking'

      const screen = await renderComponent(PluginForm, {
        props: {
          config: baseConfigKM,
          pluginType,
        },
        router,
      })

      await waitForRequests(getPluginSchema)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      // button state
      await expect.element(screen.getByTestId('plugin-create-form-submit')).toBeVisible()
      await expect.element(screen.getByTestId('plugin-create-form-submit')).toBeEnabled()
      await expect.element(screen.getByTestId('plugin-create-form-cancel')).toBeVisible()

      // free-form layout
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toHaveClass('new-form-layout')
      await expect.element(screen.getByTestId('form-section-plugin-scope')).toBeVisible()
      await expect.element(screen.getByTestId('form-section-plugin-config')).toBeVisible()
      await expect.element(screen.getByTestId('form-section-general-info')).toBeVisible()

      // general fields
      await expect.element(screen.getByTestId('ff-enabled')).toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-protocols')).toBeInTheDocument()

      // plugin config fields
      await expect.element(screen.getByTestId('ff-config.api_specification')).toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-config.include_base_path')).toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-config.random_status_code')).toBeInTheDocument()
    })

    it('should show correct form components for custom plugin with arrays of objects', async () => {
      const getPluginSchema = await interceptKMSchema({ mockData: customPluginSchema })
      const pluginType = 'custom'

      const screen = await renderComponent(PluginForm, {
        props: {
          config: baseConfigKM,
          pluginType,
        },
        router,
      })

      await waitForRequests(getPluginSchema)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toHaveClass('new-form-layout')
      await expect.element(screen.getByTestId('ff-array-config.discovery_uris')).toBeInTheDocument()
    })

    it('should disable scope selection when disableScopeSelection is true', async () => {
      // provide serviceId
      const config: KongManagerPluginFormConfig = { ...baseConfigKM, entityId: scopedService.id, entityType: 'services' }
      await interceptKMSchema()
      const pluginType = 'cors'
      const stubbedRequests = await interceptKMScopedEntity({ entityType: config.entityType!, disabledFields: ['service'] }, pluginType)

      const screen = await renderComponent(PluginForm, {
        props: {
          config,
          pluginType,
          disableScopeSelection: true,
        },
        router,
      })

      await waitForRequests(...stubbedRequests)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      await expect.element(screen.getByCss('.k-radio').nth(0).getByCss('input')).toBeDisabled()
      await expect.element(screen.getByCss('.k-radio').nth(1).getByCss('input')).toBeChecked()
      await expect.element(screen.getByCss('.k-radio').nth(1).getByCss('input')).toBeDisabled()
      await expect.element(screen.getByCss('.k-radio').nth(1).getByCss('input')).toBeChecked()
      await expect.element(screen.getByCss('.scope-detail')).toBeVisible()
      await expect.element(screen.getByTestId('ff-service').getByCss('input')).toBeVisible()
      await expect.element(screen.getByTestId('ff-service').getByCss('input')).toBeDisabled()
      await expect.element(screen.getByTestId(`select-item-${scopedService.id}`).getByCss('.selected')).toBeInTheDocument()
    })

    it('should disable scope selection when permission is not granted', async () => {
      // provide serviceId
      const config: KongManagerPluginFormConfig = { ...baseConfigKM, entityId: scopedService.id, entityType: 'services' }
      await interceptKMSchema()
      const pluginType = 'cors'
      const stubbedRequests = await interceptKMScopedEntity({ entityType: config.entityType!, disabledFields: ['service'] }, pluginType)

      const screen = await renderComponent(PluginForm, {
        props: {
          config,
          pluginType,
          scopedEntitiesPermissions: {
            service: {
              canRetrieve: false,
            },
          },
        },
        router,
      })

      await waitForRequests(...stubbedRequests)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      await expect.element(screen.getByCss('.k-radio').nth(1).getByCss('input')).toBeChecked()
      await expect.element(screen.getByCss('.scope-detail')).toBeVisible()
      await expect.element(screen.getByTestId('ff-service').getByCss('input')).toBeVisible()
      await expect.element(screen.getByTestId('ff-service').getByCss('input')).toBeDisabled()
      await expect.element(screen.getByTestId(`select-item-${scopedService.id}`).getByCss('.selected')).toBeInTheDocument()
    })

    it('should hide form buttons when isWizardStep is true', async () => {
      const getPluginSchema = await interceptKMSchema()
      const pluginType = 'cors'

      const screen = await renderComponent(PluginForm, {
        props: {
          config: baseConfigKM,
          pluginType,
          isWizardStep: true,
        },
        router,
      })

      await waitForRequests(getPluginSchema)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      await expect.element(screen.getByTestId('plugin-create-form-submit')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('plugin-create-form-cancel')).not.toBeInTheDocument()
    })

    it('should show create form - acl credential', async () => {
      const config: KongManagerPluginFormConfig = { ...baseConfigKM, entityId: scopedConsumer.item.id, entityType: 'consumers' }
      const getPluginSchema = await interceptKMSchema({ credential: true, mockData: credentialSchema })
      const pluginType = 'acl'

      const screen = await renderComponent(PluginForm, {
        props: {
          config,
          pluginType,
          credential: true,
        },
        router,
      })

      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      await waitForRequests(getPluginSchema)

      // button state
      await expect.element(screen.getByTestId('plugin-create-form-submit')).toBeVisible()
      await expect.element(screen.getByTestId('plugin-create-form-submit')).toBeEnabled()
      await expect.element(screen.getByTestId('plugin-create-form-cancel')).toBeVisible()

      // scope & global fields
      await expect.element(screen.getByTestId('form-section-plugin-scope')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-enabled')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-instance_name')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-protocols')).not.toBeInTheDocument()

      // form fields
      await expect.element(screen.getByTestId('ff-group')).toBeVisible()
      await expect.element(screen.getByTestId('ff-tags')).toBeVisible()
    })

    it('should change entity id in scope selection when props.config.entityId specified', async () => {
      const config: KongManagerPluginFormConfig = { ...baseConfigKM, entityId: scopedService.id, entityType: 'services' }
      const getPluginSchema = await interceptKMSchema()
      const pluginType = 'cors'
      const stubbedRequests = await interceptKMScopedEntity({ entityType: config.entityType! }, pluginType)

      const screen = await renderComponent(PluginForm, {
        props: {
          config,
          pluginType,
        },
        router,
      })

      await waitForRequests(getPluginSchema, ...stubbedRequests)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      await expect.element(screen.getByCss('.k-radio').nth(1).getByCss('input')).toBeChecked()
      await expect.element(screen.getByCss('.scope-detail')).toBeVisible()
      await expect.element(screen.getByTestId('ff-service').getByCss('input')).toBeVisible()
      await expect.element(screen.getByTestId(`select-item-${scopedService.id}`).getByCss('.selected')).toBeInTheDocument()
    })

    it('should pick correct url while creating plugin', async () => {
      const getPluginSchema = await interceptKMSchema()
      const createPlugin = await interceptKMCreatePlugin()
      const pluginType = 'cors'

      const screen = await renderComponent(PluginForm, {
        props: {
          config: baseConfigKM,
          pluginType,
        },
        router,
      })

      await waitForRequests(getPluginSchema)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      await screen.getByTestId('ff-instance_name').fill('kai_cors_plugin')
      await screen.getByTestId('ff-tags').fill('tag1,tag2')

      await screen.getByTestId('plugin-create-form-submit').click()
      await waitForRequests(createPlugin)
    })

    it('should pick correct url while creating plugin credential', async () => {
      const config: KongManagerPluginFormConfig = { ...baseConfigKM, entityId: scopedConsumer.item.id, entityType: 'consumers' }
      const getPluginSchema = await interceptKMSchema({ credential: true, mockData: credentialSchema })
      const createPlugin = await interceptKMCreatePlugin({ credential: true, entityId: scopedConsumer.item.id })
      const pluginType = 'acl'

      const screen = await renderComponent(PluginForm, {
        props: {
          config,
          credential: true,
          pluginType,
        },
        router,
      })

      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      await waitForRequests(getPluginSchema)

      await screen.getByTestId('ff-group').fill('kai_group')
      await screen.getByTestId('ff-tags').fill('tag1,tag2')

      await screen.getByTestId('plugin-create-form-submit').click()
      await waitForRequests(createPlugin)
      expect(createPlugin[0].body).toEqual({
        group: 'kai_group',
        tags: ['tag1', 'tag2'],
        consumer: { id: scopedConsumer.item.id },
      })
    })

    it('should show edit form', async () => {
      const config: KongManagerPluginFormConfig = { ...baseConfigKM, entityId: scopedService.id, entityType: 'services' }
      const getPluginSchema = await interceptKMSchema()
      const getPlugin = await interceptKMOperatePlugin({
        method: 'get',
        id: plugin1.id,
        entityId: scopedService.id,
        entityType: 'services',
      })
      const pluginType = 'cors'
      const stubbedRequests = await interceptKMScopedEntity({ entityType: config.entityType! }, pluginType)

      const screen = await renderComponent(PluginForm, {
        props: {
          config,
          pluginType,
          pluginId: plugin1.id,
        },
        router,
      })

      await waitForRequests(getPluginSchema, getPlugin, ...stubbedRequests)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      // button state
      await expect.element(screen.getByTestId('plugin-edit-form-submit')).toBeVisible()
      await expect.element(screen.getByTestId('plugin-edit-form-cancel')).toBeVisible()

      // scope
      await expect.element(screen.getByCss('.k-radio').nth(1).getByCss('input')).toBeChecked()
      await expect.element(screen.getByCss('.scope-detail')).toBeVisible()
      await expect.element(screen.getByTestId('ff-service').getByCss('input')).toBeVisible()
      await expect.element(screen.getByTestId(`select-item-${scopedService.id}`).getByCss('.selected')).toBeInTheDocument()

      // global fields
      await expect.element(screen.getByTestId('ff-enabled').getByCss('input[type="checkbox"]')).toBeChecked()
      await expect.element(screen.getByTestId('ff-instance_name')).toHaveValue(plugin1.instance_name)
      await expect.element(screen.getByTestId('ff-tags')).toHaveValue(plugin1.tags.join(', '))

      // form fields
      await expect.element(screen.getByTestId('ff-config.private_network')).toBeChecked()
    })

    it('should pick correct submit url while editing plugin', async () => {
      const config: KongManagerPluginFormConfig = { ...baseConfigKM, entityId: scopedService.id, entityType: 'services' }
      const getPluginSchema = await interceptKMSchema()
      const getPlugin = await interceptKMOperatePlugin({
        method: 'get',
        id: plugin1.id,
        entityId: scopedService.id,
        entityType: 'services',
      })
      const updatePlugin = await interceptKMOperatePlugin({
        method: 'patch',
        id: plugin1.id,
        entityId: scopedService.id,
        entityType: 'services',
      })
      const pluginType = 'cors'
      const stubbedRequests = await interceptKMScopedEntity({ entityType: config.entityType! }, pluginType)

      const screen = await renderComponent(PluginForm, {
        props: {
          config,
          pluginType,
          pluginId: plugin1.id,
        },
        router,
      })

      await waitForRequests(getPluginSchema, getPlugin, ...stubbedRequests)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      await screen.getByTestId('ff-tags').clear()

      await screen.getByTestId('plugin-edit-form-submit').click()

      await waitForRequests(updatePlugin)
    })

    it('should pick correct submit url while editing plugin credential', async () => {
      const config: KongManagerPluginFormConfig = { ...baseConfigKM, entityId: scopedConsumer.item.id, entityType: 'consumers' }
      const getPluginSchema = await interceptKMSchema({ credential: true, mockData: credentialSchema })
      const getPlugin = await interceptKMOperatePlugin({ method: 'get', credential: true, entityId: scopedConsumer.item.id, id: aclCredential1.id, mockData: aclCredential1 })
      const updatePlugin = await interceptKMOperatePlugin({ method: 'patch', credential: true, entityId: scopedConsumer.item.id, id: aclCredential1.id, mockData: aclCredential1 })
      const pluginType = 'acl'

      const screen = await renderComponent(PluginForm, {
        props: {
          config,
          credential: true,
          pluginType,
          pluginId: aclCredential1.id,
        },
        router,
      })

      await waitForRequests(getPluginSchema, getPlugin)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      await expect.element(screen.getByTestId('ff-group')).toHaveValue(aclCredential1.group)
      await expect.element(screen.getByTestId('plugin-edit-form-submit')).toBeDisabled()

      await userEvent.type(screen.getByTestId('ff-group'), '-edited')
      await expect.element(screen.getByTestId('plugin-edit-form-submit')).toBeEnabled()

      await screen.getByTestId('plugin-edit-form-submit').click()
      await waitForRequests(updatePlugin)
      expect(updatePlugin[0].body).toEqual({
        group: `${aclCredential1.group}-edited`,
        consumer: { id: scopedConsumer.item.id },
      })
    })

    describe('credentials', () => {
      const credentialConfig: KongManagerPluginFormConfig = {
        ...baseConfigKM,
        entityId: scopedConsumer.item.id,
        entityType: 'consumers',
      }
      const credentialUrl = (endpoint: string, id?: string): string =>
        `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/consumers/${scopedConsumer.item.id}/${endpoint}${id ? `/${id}` : ''}`

      // Some tests resize the viewport. Cypress restored it for every test.
      afterEach(async () => {
        await page.viewport(500, 500)
      })

      it('should blank the password and only enable save after changes when editing basic-auth credential', async () => {
        const credential = {
          id: 'basic-auth-credential-id',
          consumer: { id: scopedConsumer.item.id },
          created_at: 1700516447,
          username: 'kai',
          password: 'hashed-password',
          tags: ['tag1'],
        }
        const getPluginSchema = await interceptKMSchema({ credential: true, mockData: basicAuthCredentialSchema })
        const getCredential = await mockRequest({ method: 'get', url: credentialUrl('basic-auth', credential.id), status: 200, body: credential })
        const updateCredential = await mockRequest({ method: 'patch', url: credentialUrl('basic-auth', credential.id), status: 200, body: credential })

        const screen = await renderComponent(PluginForm, {
          props: {
            config: credentialConfig,
            credential: true,
            pluginType: 'basic-auth',
            pluginId: credential.id,
          },
          router,
        })

        await waitForRequests(getPluginSchema, getCredential)

        await expect.element(screen.getByTestId('ff-username')).toHaveValue('kai')
        // FTI-6248: the hashed password returned by the backend must not be shown or sent back
        await expect.element(screen.getByTestId('ff-password')).toHaveValue('')
        await expect.element(screen.getByTestId('plugin-edit-form-submit')).toBeDisabled()

        await screen.getByTestId('ff-password').fill('new-password')
        await expect.element(screen.getByTestId('plugin-edit-form-submit')).toBeEnabled()
        await screen.getByTestId('plugin-edit-form-submit').click()

        await waitForRequests(updateCredential)
        expect(updateCredential[0].body).toEqual({
          username: 'kai',
          password: 'new-password',
          tags: ['tag1'],
          consumer: { id: scopedConsumer.item.id },
        })
      })

      it('should not send the blank password when editing other basic-auth credential fields', async () => {
        const credential = {
          id: 'basic-auth-credential-id',
          consumer: { id: scopedConsumer.item.id },
          created_at: 1700516447,
          username: 'kai',
          password: 'hashed-password',
          tags: ['tag1'],
        }
        const getPluginSchema = await interceptKMSchema({ credential: true, mockData: basicAuthCredentialSchema })
        const getCredential = await mockRequest({ method: 'get', url: credentialUrl('basic-auth', credential.id), status: 200, body: credential })
        const updateCredential = await mockRequest({ method: 'patch', url: credentialUrl('basic-auth', credential.id), status: 200, body: credential })

        const screen = await renderComponent(PluginForm, {
          props: {
            config: credentialConfig,
            credential: true,
            pluginType: 'basic-auth',
            pluginId: credential.id,
          },
          router,
        })

        await waitForRequests(getPluginSchema, getCredential)

        await userEvent.type(screen.getByTestId('ff-username'), '-edited')
        await expect.element(screen.getByTestId('plugin-edit-form-submit')).toBeEnabled()
        await screen.getByTestId('plugin-edit-form-submit').click()

        await waitForRequests(updateCredential)
        expect(updateCredential[0].body).toEqual({
          username: 'kai-edited',
          tags: ['tag1'],
          consumer: { id: scopedConsumer.item.id },
        })
      })

      it('should keep the stored RSA public key when editing a JWT credential with a symmetric algorithm', async () => {
        const credential = {
          id: 'jwt-credential-id',
          consumer: { id: scopedConsumer.item.id },
          created_at: 1700516447,
          key: 'jwt-key',
          algorithm: 'HS256',
          secret: 'jwt-secret',
          rsa_public_key: '-----BEGIN PUBLIC KEY-----',
          tags: ['tag1'],
        }
        const getPluginSchema = await interceptKMSchema({ credential: true, mockData: jwtCredentialSchema })
        const getCredential = await mockRequest({ method: 'get', url: credentialUrl('jwt', credential.id), status: 200, body: credential })
        const updateCredential = await mockRequest({ method: 'patch', url: credentialUrl('jwt', credential.id), status: 200, body: credential })

        const screen = await renderComponent(PluginForm, {
          props: {
            config: credentialConfig,
            credential: true,
            pluginType: 'jwt',
            pluginId: credential.id,
          },
          router,
        })

        await waitForRequests(getPluginSchema, getCredential)

        await expect.element(screen.getByTestId('ff-rsa_public_key')).not.toBeVisible()
        await screen.getByTestId('ff-tags').clear()
        await screen.getByTestId('ff-tags').fill('tag2')
        await expect.element(screen.getByTestId('plugin-edit-form-submit')).toBeEnabled()
        await screen.getByTestId('plugin-edit-form-submit').click()

        await waitForRequests(updateCredential)
        const body = updateCredential[0].body as Record<string, any>
        expect(body).not.toHaveProperty('rsa_public_key')
        expect(body.tags).toEqual(['tag2'])
      })

      it('should only show the RSA public key for asymmetric JWT algorithms', async () => {
        await page.viewport(800, 1200)
        const getPluginSchema = await interceptKMSchema({ credential: true, mockData: jwtCredentialSchema })
        const createCredential = await mockRequest({ method: 'post', url: credentialUrl('jwt'), status: 200, body: { id: 'jwt-credential-id' } })

        const screen = await renderComponent(PluginForm, {
          props: {
            config: credentialConfig,
            credential: true,
            pluginType: 'jwt',
          },
          router,
        })

        await waitForRequests(getPluginSchema)

        // `HS256` is the default algorithm
        await expect.element(screen.getByTestId('ff-rsa_public_key')).not.toBeVisible()

        await screen.getByTestId('ff-algorithm').click()
        await expect.element(screen.getByTestId('select-item-RS256')).toBeInTheDocument()
        screen.getByTestId('select-item-RS256').element().scrollIntoView()
        await screen.getByTestId('select-item-RS256').click()
        await expect.element(screen.getByTestId('ff-rsa_public_key')).toBeVisible()
        await screen.getByTestId('ff-rsa_public_key').fill('-----BEGIN PUBLIC KEY-----')

        await screen.getByTestId('plugin-create-form-submit').click()
        await waitForRequests(createCredential)
        expect(createCredential[0].body).toMatchObject({
          algorithm: 'RS256',
          rsa_public_key: '-----BEGIN PUBLIC KEY-----',
        })

        await screen.getByTestId('ff-algorithm').click()
        await expect.element(screen.getByTestId('select-item-HS384')).toBeInTheDocument()
        screen.getByTestId('select-item-HS384').element().scrollIntoView()
        await screen.getByTestId('select-item-HS384').click()
        await expect.element(screen.getByTestId('ff-rsa_public_key')).not.toBeVisible()
      })

      it('should submit key-auth credential with `ttl: 0` when ttl is cleared', async () => {
        const getPluginSchema = await interceptKMSchema({ credential: true, mockData: keyAuthCredentialSchema })
        const createCredential = await mockRequest({ method: 'post', url: credentialUrl('key-auth'), status: 200, body: { id: 'key-auth-credential-id' } })

        const screen = await renderComponent(PluginForm, {
          props: {
            config: credentialConfig,
            credential: true,
            pluginType: 'key-auth',
          },
          router,
        })

        await waitForRequests(getPluginSchema)

        await screen.getByTestId('ff-ttl').fill('10')
        await screen.getByTestId('ff-ttl').clear()

        await screen.getByTestId('plugin-create-form-submit').click()
        await waitForRequests(createCredential)
        expect(createCredential[0].body).toMatchObject({ ttl: 0 })
      })
    })

    it('should correctly handle button state - edit', async () => {
      const config: KongManagerPluginFormConfig = { ...baseConfigKM, entityId: scopedService.id, entityType: 'services' }
      const getPluginSchema = await interceptKMSchema()
      const getPlugin = await interceptKMOperatePlugin({
        method: 'get',
        id: plugin1.id,
        entityId: scopedService.id,
        entityType: 'services',
      })
      const pluginType = 'cors'
      const stubbedRequests = await interceptKMScopedEntity({ entityType: config.entityType! }, pluginType)

      const screen = await renderComponent(PluginForm, {
        props: {
          config,
          pluginType,
          pluginId: plugin1.id,
        },
        router,
      })

      await waitForRequests(getPluginSchema, getPlugin, ...stubbedRequests)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      // default button state
      await expect.element(screen.getByTestId('plugin-edit-form-cancel')).toBeVisible()
      await expect.element(screen.getByTestId('plugin-edit-form-submit')).toBeVisible()
      await expect.element(screen.getByTestId('plugin-edit-form-cancel')).toBeEnabled()

      // disables save when form has no changes
      await expect.element(screen.getByTestId('ff-instance_name')).toHaveValue(plugin1.instance_name)
      await expect.element(screen.getByTestId('plugin-edit-form-submit')).toBeDisabled()

      // enables save when form has changes
      await userEvent.type(screen.getByTestId('ff-instance_name'), '-edited')
      await expect.element(screen.getByTestId('plugin-edit-form-submit')).toBeEnabled()

      // disables save again when the change is reverted
      await screen.getByTestId('ff-instance_name').clear()
      await userEvent.type(screen.getByTestId('ff-instance_name'), plugin1.instance_name)
      await expect.element(screen.getByTestId('plugin-edit-form-submit')).toBeDisabled()
    })

    it('should keep save enabled for changes made while saving - edit', async () => {
      const config: KongManagerPluginFormConfig = { ...baseConfigKM, entityId: scopedService.id, entityType: 'services' }
      const getPluginSchema = await interceptKMSchema()
      const getPlugin = await interceptKMOperatePlugin({
        method: 'get',
        id: plugin1.id,
        entityId: scopedService.id,
        entityType: 'services',
      })
      const updatePlugin = await mockRequest({
        method: 'patch',
        url: `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/services/${scopedService.id}/plugins/${plugin1.id}`,
        status: 200,
        body: plugin1,
        delay: 500,
      })
      const pluginType = 'cors'
      const stubbedRequests = await interceptKMScopedEntity({ entityType: config.entityType! }, pluginType)

      const screen = await renderComponent(PluginForm, {
        props: {
          config,
          pluginType,
          pluginId: plugin1.id,
        },
        router,
      })

      await waitForRequests(getPluginSchema, getPlugin, ...stubbedRequests)

      await userEvent.type(screen.getByTestId('ff-instance_name'), '-saved')
      await screen.getByTestId('plugin-edit-form-submit').click()

      // change the form while the request is pending
      await userEvent.type(screen.getByTestId('ff-instance_name'), '-unsaved')

      await waitForRequests(updatePlugin)
      expect((updatePlugin[0].body as Record<string, any>).instance_name).toBe(`${plugin1.instance_name}-saved`)
      await expect.element(screen.getByTestId('plugin-edit-form-submit')).toBeEnabled()
    })

    it('should not render the plugin form when the schema has no fields', async () => {
      const getPluginSchema = await interceptKMSchema({ mockData: {} })

      const screen = await renderComponent(PluginForm, {
        props: {
          config: baseConfigKM,
          pluginType: 'cors',
        },
        router,
      })

      await waitForRequests(getPluginSchema)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form')).not.toBeInTheDocument()
    })

    it('should handle error state - failed to load schema', async () => {
      const getPluginSchema = await mockRequest({
        method: 'get',
        url: `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/schemas/plugins/cors`,
        status: 500,
        body: {
          code: 3,
          message: 'Error: could not load schema',
        },
      })
      const pluginType = 'cors'

      const screen = await renderComponent(PluginForm, {
        props: {
          config: baseConfigKM,
          pluginType,
        },
        router,
      })

      await waitForRequests(getPluginSchema)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      // error state is displayed
      await expect.element(screen.getByTestId('plugin-form-schema-error')).toBeVisible()

      // buttons and form hidden
      await expect.element(screen.getByTestId('plugin-create-form-cancel')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('plugin-create-form-submit')).not.toBeInTheDocument()
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container form')).not.toBeInTheDocument()
    })

    it('should handle error state - failed to load plugin', async () => {
      const getPluginSchema = await interceptKMSchema()
      const getPlugin = await mockRequest({
        method: 'get',
        url: `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/plugins/*`,
        status: 404,
        body: {},
      })
      const pluginType = 'cors'

      const screen = await renderComponent(PluginForm, {
        props: {
          config: baseConfigKM,
          pluginId: 'i-dont-exist',
          pluginType,
        },
        router,
      })

      await waitForRequests(getPluginSchema, getPlugin)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      // error state is displayed
      await expect.element(screen.getByTestId('form-fetch-error')).toBeVisible()

      // buttons and form hidden
      await expect.element(screen.getByTestId('plugin-edit-form-cancel')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('plugin-edit-form-submit')).not.toBeInTheDocument()
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container form')).not.toBeInTheDocument()
    })

    it('should handle error state - validation error', async () => {
      const getPluginSchema = await interceptKMSchema({ mockData: schemaMocking })
      const createPlugin = await interceptKMCreatePlugin({
        status: 400,
        mockData: {
          code: 3,
          message: 'validation error',
          details: [
            {
              '@type': 'type.googleapis.com/kong.admin.model.v1.ErrorDetail',
              type: 'ERROR_TYPE_ENTITY',
              messages: [
                "at least one of these fields must be non-empty: 'config.api_specification_filename', 'config.api_specification'",
              ],
            },
          ],
        },
      })
      const pluginType = 'mocking'

      const screen = await renderComponent(PluginForm, {
        props: {
          config: baseConfigKM,
          pluginType,
        },
        router,
      })

      await waitForRequests(getPluginSchema)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      await screen.getByTestId('plugin-create-form-submit').click()
      await waitForRequests(createPlugin)

      await expect.element(screen.getByTestId('form-error')).toBeVisible()
    })

    it('update event should be emitted when plugin was edited', async () => {
      const config = { ...baseConfigKM, entityId: scopedService.id, entityType: 'services' }
      const getPluginSchema = await interceptKMSchema()
      const getPlugin = await interceptKMOperatePlugin({ method: 'get', id: plugin1.id })
      const updatePlugin = await interceptKMOperatePlugin({ method: 'patch', id: plugin1.id })
      const pluginType = 'cors'
      const stubbedRequests = await interceptKMScopedEntity({ entityType: config.entityType }, pluginType)
      const onUpdateSpy = vi.fn()

      const screen = await renderComponent(PluginForm, {
        props: {
          config: baseConfigKM,
          pluginType,
          pluginId: plugin1.id,
          onUpdate: onUpdateSpy,
        },
        router,
      })

      await waitForRequests(getPluginSchema, getPlugin, ...stubbedRequests)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      await screen.getByTestId('ff-tags').clear()
      await screen.getByTestId('ff-tags').fill('tag1,tag2')

      await screen.getByTestId('plugin-edit-form-submit').click()

      await waitForRequests(updatePlugin)
      await expect.poll(() => onUpdateSpy).toHaveBeenCalledOnce()
    })

    describe('Condition field', () => {
      ;[
        {
          description: 'should not show condition field when feature flag is disabled',
          flagValue: false,
          shown: false,
        },
        {
          description: 'should show condition field when feature flag is enabled',
          flagValue: true,
          shown: true,
        },
      ].forEach(({ description, flagValue, shown }) => {
        it(description, async () => {
          const getPluginSchema = await interceptKMSchema()
          const pluginType = 'cors'

          const screen = await renderComponent(PluginForm, {
            props: {
              config: baseConfigKM,
              pluginType,
            },
            global: {
              provide: {
                [FEATURE_FLAGS.KM_2306_CONDITION_FIELD_314]: flagValue,
              },
            },
            router,
          })

          await waitForRequests(getPluginSchema)
          await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()
          if (shown) {
            await expect.element(screen.getByTestId('view-general-info-additional-settings')).toBeInTheDocument()
          } else {
            await expect.element(screen.getByTestId('view-general-info-additional-settings')).not.toBeInTheDocument()
          }
        })
      })
    })
  })

  describe('Konnect', () => {
    // Create a new router instance for each test
    let router: Router
    const konnectBase = `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities`

    const interceptKonnectSchema = (params?: {
      mockData?: object
    }) => {
      return mockRequest({
        method: 'get',
        url: `${konnectBase}/schemas/plugins/*`,
        status: 200,
        body: params?.mockData ?? schemaCors,
      })
    }

    const interceptKonnectCreatePlugin = (params?: {
      mockData?: object
      status?: number
      entityId?: string
      credential?: boolean
      workspace?: string
    }) => {
      let url: string
      if (params?.credential) {
        url = `${konnectBase}/consumers/${params.entityId}/acls`
      } else {
        const workspaceSegment = params?.workspace ? `/${params.workspace}` : ''
        url = `${konnectBase}${workspaceSegment}/plugins`
      }

      return mockRequest({
        method: 'post',
        url,
        status: params?.status ?? 200,
        body: params?.mockData ?? plugin1,
      })
    }

    /**
     * Returns the recorded requests of the scoped entity and of the other entities' list requests, for the caller to wait for.
     */
    const interceptKonnectScopedEntity = async (params: {
      entityType: string
      mockData?: object
    }, pluginType: string) => {
      const scopedEntity = await mockRequest({
        method: 'get',
        url: `${konnectBase}/${params.entityType}/*`,
        when: pathMatches(new RegExp(`^${konnectBase}/${params.entityType}/[^/]+$`)),
        status: 200,
        body: params?.mockData ?? scopedService,
      })
      const entities = await interceptKonnectOtherScopedEntities(pluginType)
      return { scopedEntity, entities }
    }

    /**
     * This function intercepts all entities' list requests, and returns the recorded requests of each for the caller to wait for.
     */
    const interceptKonnectOtherScopedEntities = (pluginType: string) => {
      return Promise.all(PLUGIN_METADATA[pluginType].scope.slice(1).map((entityType) => {
        return mockRequest({
          method: 'get',
          url: `${konnectBase}/${entityType}*`,
          when: pathMatches(new RegExp(`^${konnectBase}/${entityType}[^/]*$`)),
          status: 200,
          body: {
            data: [],
            next: null,
            offset: null,
          },
        })
      }))
    }

    const interceptKonnectOperatePlugin = (params: {
      method: 'get' | 'put'
      id: string
      mockData?: object
      status?: number
      credential?: boolean
      entityType?: string
      entityId?: string
    }) => {
      let url: string
      if (params?.credential) {
        url = `${konnectBase}/consumers/${params.entityId}/acls/${params.id}`
      } else if (params?.entityType && params?.entityId) {
        url = `${konnectBase}/${params.entityType}/${params.entityId}/plugins/${params.id}`
      } else {
        url = `${konnectBase}/plugins/${params.id}`
      }

      return mockRequest({
        method: params.method,
        url,
        status: params?.status ?? 200,
        body: params.mockData ?? plugin1,
      })
    }

    beforeEach(() => {
      // Initialize a new router before each test
      router = createRouter({
        routes: [
          { path: '/', name: 'home', component: { template: '<div>ListPage</div>' } },
          { path: '/select-plugin', name: 'select-plugin', component: { template: '<div>SelectPage</div>' } },
        ],
        history: createMemoryHistory(),
      })
    })

    it('should show create form - cors plugin', async () => {
      const pluginType = 'cors'
      const getPluginSchema = await interceptKonnectSchema()

      const screen = await renderComponent(PluginForm, {
        props: {
          config: baseConfigKonnect,
          pluginType,
        },
        router,
      })

      await waitForRequests(getPluginSchema)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      // button state
      await expect.element(screen.getByTestId('plugin-create-form-submit')).toBeVisible()
      await expect.element(screen.getByTestId('plugin-create-form-submit')).toBeEnabled()
      await expect.element(screen.getByTestId('plugin-create-form-cancel')).toBeVisible()

      // free-form layout
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toHaveClass('new-form-layout')
      await expect.element(screen.getByTestId('form-section-plugin-scope')).toBeVisible()
      await expect.element(screen.getByTestId('form-section-plugin-config')).toBeVisible()
      await expect.element(screen.getByTestId('form-section-general-info')).toBeVisible()

      // scope fields
      await expect.poll(() => screen.getByCss('.k-radio').elements()).toHaveLength(2)
      await expect.element(screen.getByCss('.scope-detail')).not.toBeVisible()
      await screen.getByCss('.k-radio').nth(1).click()
      await expect.element(screen.getByCss('.scope-detail')).toBeVisible()
      await expect.element(screen.getByTestId('ff-service')).toBeVisible()
      await expect.element(screen.getByTestId('ff-route')).toBeVisible()

      // general fields
      await expect.element(screen.getByTestId('ff-enabled')).toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-instance_name')).toBeVisible()
      await expect.element(screen.getByTestId('ff-tags')).toBeVisible()

      // plugin config fields
      await expect.element(screen.getByTestId('ff-config.credentials')).toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-config.private_network')).toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-array-config.origins')).toBeInTheDocument()
    })

    it('should show create form - mocking plugin', async () => {
      const pluginType = 'mocking'
      const getPluginSchema = await interceptKonnectSchema({ mockData: schemaMocking })

      const screen = await renderComponent(PluginForm, {
        props: {
          config: baseConfigKonnect,
          pluginType,
        },
        router,
      })

      await waitForRequests(getPluginSchema)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      // button state
      await expect.element(screen.getByTestId('plugin-create-form-submit')).toBeVisible()
      await expect.element(screen.getByTestId('plugin-create-form-submit')).toBeEnabled()
      await expect.element(screen.getByTestId('plugin-create-form-cancel')).toBeVisible()

      // free-form layout
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toHaveClass('new-form-layout')
      await expect.element(screen.getByTestId('form-section-plugin-scope')).toBeVisible()
      await expect.element(screen.getByTestId('form-section-plugin-config')).toBeVisible()
      await expect.element(screen.getByTestId('form-section-general-info')).toBeVisible()

      // general fields
      await expect.element(screen.getByTestId('ff-enabled')).toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-protocols')).toBeInTheDocument()

      // plugin config fields
      await expect.element(screen.getByTestId('ff-config.api_specification')).toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-config.include_base_path')).toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-config.random_status_code')).toBeInTheDocument()
    })

    it('should show correct form components for custom plugin with arrays of objects', async () => {
      const pluginType = 'custom'
      const getPluginSchema = await interceptKonnectSchema({ mockData: customPluginSchema })

      const screen = await renderComponent(PluginForm, {
        props: {
          config: baseConfigKonnect,
          pluginType,
        },
        router,
      })

      await waitForRequests(getPluginSchema)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toHaveClass('new-form-layout')
      await expect.element(screen.getByTestId('ff-array-config.discovery_uris')).toBeInTheDocument()
    })

    it('should disable scope selection when disableScopeSelection is true', async () => {
      // provide serviceId
      const config: KonnectPluginFormConfig = { ...baseConfigKonnect, entityId: scopedService.id, entityType: 'services' }
      const pluginType = 'cors'
      const getPluginSchema = await interceptKonnectSchema()
      const { scopedEntity } = await interceptKonnectScopedEntity({ entityType: config.entityType! }, pluginType)

      const screen = await renderComponent(PluginForm, {
        props: {
          config,
          pluginType,
          disableScopeSelection: true,
        },
        router,
      })

      await waitForRequests(getPluginSchema, scopedEntity)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      await expect.element(screen.getByCss('.k-radio').nth(0).getByCss('input')).toBeDisabled()
      await expect.element(screen.getByCss('.k-radio').nth(1).getByCss('input')).toBeChecked()
      await expect.element(screen.getByCss('.k-radio').nth(1).getByCss('input')).toBeDisabled()
      await expect.element(screen.getByCss('.k-radio').nth(1).getByCss('input')).toBeChecked()
      await expect.element(screen.getByCss('.scope-detail')).toBeVisible()
      await expect.element(screen.getByTestId('ff-service').getByCss('input')).toBeVisible()
      await expect.element(screen.getByTestId('ff-service').getByCss('input')).toBeDisabled()
      await expect.element(screen.getByTestId(`select-item-${scopedService.id}`).getByCss('.selected')).toBeInTheDocument()
    })

    it('should disable scope selection when permission is not granted', async () => {
      // provide serviceId
      const config: KonnectPluginFormConfig = { ...baseConfigKonnect, entityId: scopedService.id, entityType: 'services' }
      const pluginType = 'cors'
      const getPluginSchema = await interceptKonnectSchema()
      const { scopedEntity } = await interceptKonnectScopedEntity({ entityType: config.entityType! }, pluginType)

      const screen = await renderComponent(PluginForm, {
        props: {
          config,
          pluginType,
          scopedEntitiesPermissions: {
            service: {
              canRetrieve: false,
            },
          },
        },
        router,
      })

      await waitForRequests(getPluginSchema, scopedEntity)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      await expect.element(screen.getByCss('.k-radio').nth(1).getByCss('input')).toBeChecked()
      await expect.element(screen.getByCss('.scope-detail')).toBeVisible()
      await expect.element(screen.getByTestId('ff-service').getByCss('input')).toBeVisible()
      await expect.element(screen.getByTestId('ff-service').getByCss('input')).toBeDisabled()
      await expect.element(screen.getByTestId(`select-item-${scopedService.id}`).getByCss('.selected')).toBeInTheDocument()
    })

    it('should hide form buttons when isWizardStep is true', async () => {
      const pluginType = 'cors'
      const getPluginSchema = await interceptKonnectSchema()

      const screen = await renderComponent(PluginForm, {
        props: {
          config: baseConfigKonnect,
          pluginType,
          isWizardStep: true,
        },
        router,
      })

      await waitForRequests(getPluginSchema)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      await expect.element(screen.getByTestId('plugin-create-form-submit')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('plugin-create-form-cancel')).not.toBeInTheDocument()
    })

    it('should show create form - acl credential', async () => {
      const config: KonnectPluginFormConfig = { ...baseConfigKonnect, entityId: scopedConsumer.item.id, entityType: 'consumers' }

      const screen = await renderComponent(PluginForm, {
        props: {
          config,
          pluginType: 'acl',
          credential: true,
        },
        router,
      })

      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      // button state
      await expect.element(screen.getByTestId('plugin-create-form-submit')).toBeVisible()
      await expect.element(screen.getByTestId('plugin-create-form-submit')).toBeEnabled()
      await expect.element(screen.getByTestId('plugin-create-form-cancel')).toBeVisible()

      // scope & global fields
      await expect.element(screen.getByTestId('form-section-plugin-scope')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-enabled')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-instance_name')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-protocols')).not.toBeInTheDocument()

      // form fields
      await expect.element(screen.getByTestId('ff-group')).toBeVisible()
      await expect.element(screen.getByTestId('ff-tags')).toBeVisible()
    })

    it('should change entity id in scope selection when props.config.entityId specified', async () => {
      const config: KonnectPluginFormConfig = { ...baseConfigKonnect, entityId: scopedService.id, entityType: 'services' }
      const pluginType = 'cors'
      const getPluginSchema = await interceptKonnectSchema()
      const { scopedEntity } = await interceptKonnectScopedEntity({ entityType: config.entityType! }, pluginType)

      const screen = await renderComponent(PluginForm, {
        props: {
          config,
          pluginType,
        },
        router,
      })

      await waitForRequests(getPluginSchema, scopedEntity)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      await expect.element(screen.getByCss('.k-radio').nth(1).getByCss('input')).toBeChecked()
      await expect.element(screen.getByCss('.scope-detail')).toBeVisible()
      await expect.element(screen.getByTestId('ff-service').getByCss('input')).toBeVisible()
      await expect.element(screen.getByTestId(`select-item-${scopedService.id}`).getByCss('.selected')).toBeInTheDocument()
    })

    it('should pick correct url while creating plugin', async () => {
      const getPluginSchema = await interceptKonnectSchema()
      const createPlugin = await interceptKonnectCreatePlugin()
      const pluginType = 'cors'

      const screen = await renderComponent(PluginForm, {
        props: {
          config: baseConfigKonnect,
          pluginType,
        },
        router,
      })

      await waitForRequests(getPluginSchema)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      await screen.getByTestId('ff-instance_name').fill('kai_cors_plugin')
      await screen.getByTestId('ff-tags').fill('tag1,tag2')

      await screen.getByTestId('plugin-create-form-submit').click()
      await waitForRequests(createPlugin)
    })

    describe('field errors', () => {
      const validationErrors = {
        code: 3,
        message: 'validation errors',
        details: [
          { type: 'ERROR_TYPE_FIELD', field: 'config.max_age', messages: ['value must be greater than 0'] },
          { type: 'ERROR_TYPE_ENTITY', messages: ['the plugin is invalid'] },
        ],
      }

      const mountCors = async (flags: Record<string, boolean>) => {
        const getPluginSchema = await interceptKonnectSchema()
        const screen = await renderComponent(PluginForm, {
          props: {
            config: baseConfigKonnect,
            pluginType: 'cors',
          },
          global: { provide: flags },
          router,
        })
        await waitForRequests(getPluginSchema)
        return screen
      }

      const submit = async (screen: Awaited<ReturnType<typeof mountCors>>, createPlugin: Requests) => {
        // The errors come from the mocked response, so there is nothing to type
        await screen.getByTestId('plugin-create-form-submit').click()
        await waitForRequests(createPlugin)
      }

      it('shows the errors on their fields and lists them in the summary', async () => {
        const createPlugin = await interceptKonnectCreatePlugin({ status: 400, mockData: validationErrors })
        const screen = await mountCors({ [FEATURE_FLAGS.KM_3728_PLUGIN_FORM_FIELD_ERRORS]: true })
        await submit(screen, createPlugin)

        await expect.element(screen.getByTestId('ff-field-errors-config.max_age')).toHaveTextContent(/^value must be greater than 0$/)
        await expect.element(screen.getByTestId('ff-error-summary')).toHaveTextContent('2 errors')
        await expect.element(screen.getByTestId('ff-error-summary')).toHaveTextContent('Max age:')
        await expect.element(screen.getByTestId('ff-error-summary')).toHaveTextContent('Plugin:')
        await expect.element(screen.getByTestId('form-error')).not.toBeInTheDocument()
        // The first error with a field is revealed: `max_age` is optional, so the
        // collapsed advanced section opens for it
        await expect.element(screen.getByTestId('ff-config.max_age')).toBeVisible()
        await expect.element(screen.getByTestId('ff-config.max_age')).toHaveFocus()
      })

      it('reveals a field an entity check names when it is clicked', async () => {
        const createPlugin = await interceptKonnectCreatePlugin({
          status: 400,
          mockData: {
            ...validationErrors,
            details: [{
              type: 'ERROR_TYPE_ENTITY',
              messages: ["at least one of these fields must be non-empty: 'config.max_age', 'config.credentials'"],
            }],
          },
        })
        const screen = await mountCors({ [FEATURE_FLAGS.KM_3728_PLUGIN_FORM_FIELD_ERRORS]: true })
        await submit(screen, createPlugin)

        await screen.getByTestId('ff-error-summary-field-link-config.max_age').click()
        await expect.element(screen.getByTestId('ff-config.max_age')).toHaveFocus()
      })

      it('keeps an entity check error until a field it names changes', async () => {
        const createPlugin = await interceptKonnectCreatePlugin({
          status: 400,
          mockData: {
            ...validationErrors,
            details: [{
              type: 'ERROR_TYPE_ENTITY',
              messages: ["at least one of these fields must be non-empty: 'config.max_age'"],
            }],
          },
        })
        const screen = await mountCors({ [FEATURE_FLAGS.KM_3728_PLUGIN_FORM_FIELD_ERRORS]: true })
        await submit(screen, createPlugin)
        await expect.element(screen.getByTestId('ff-error-summary')).toHaveTextContent('1 error')

        // A field the check does not name: the error stays, though it is on the whole entity
        await screen.getByTestId('ff-instance_name').fill('my-cors')
        await expect.element(screen.getByTestId('ff-error-summary')).toHaveTextContent('1 error')

        // The field it names: the error goes
        await screen.getByTestId('ff-error-summary-field-link-config.max_age').click()
        await expect.element(screen.getByTestId('ff-config.max_age')).toBeEnabled()
        await screen.getByTestId('ff-config.max_age').fill('600')
        await expect.element(screen.getByTestId('ff-error-summary')).not.toBeInTheDocument()
      })

      it('clears the errors when the form is saved again', async () => {
        const createPlugin = await interceptKonnectCreatePlugin({ status: 400, mockData: validationErrors })
        const screen = await mountCors({ [FEATURE_FLAGS.KM_3728_PLUGIN_FORM_FIELD_ERRORS]: true })
        await submit(screen, createPlugin)
        await expect.element(screen.getByTestId('ff-error-summary')).toBeInTheDocument()

        const createPluginAgain = await interceptKonnectCreatePlugin()
        await screen.getByTestId('plugin-create-form-submit').click()
        await waitForRequests(createPluginAgain)
        await expect.element(screen.getByTestId('ff-error-summary')).not.toBeInTheDocument()
        await expect.element(screen.getByTestId('ff-field-errors-config.max_age')).not.toBeInTheDocument()
      })

      it('shows an error on the Redis partial on the partial selector', async () => {
        const partial = { id: 'redis-partial-1', name: 'my-redis', type: 'redis-ce', config: { host: 'localhost', port: 6379 } }
        const message = `partial with ID "${partial.id}" not found`
        const getPluginSchema = await interceptKonnectSchema({ mockData: schemaRateLimiting })
        const getPlugin = await interceptKonnectOperatePlugin({
          method: 'get',
          id: plugin1.id,
          mockData: { ...plugin1, name: 'rate-limiting', config: { minute: 5, policy: 'redis', redis: null }, partials: [{ id: partial.id }] },
        })
        await mockRequest({ method: 'get', url: '**/core-entities/partials?size=1000', status: 200, body: { data: [partial] } })
        const getPartial = await mockRequest({ method: 'get', url: `**/core-entities/partials/${partial.id}`, status: 200, body: partial })
        // The partial was deleted since the form loaded
        const updatePlugin = await mockRequest({
          method: 'put',
          url: `**/core-entities/plugins/${plugin1.id}`,
          status: 404,
          body: {
            code: 5,
            message: 'not found',
            details: [{ type: 'ERROR_TYPE_FIELD', field: 'partials[0].id', messages: [message] }],
          },
        })

        const screen = await renderComponent(PluginForm, {
          props: {
            config: baseConfigKonnect,
            pluginType: 'rate-limiting',
            pluginId: plugin1.id,
          },
          global: { provide: { [FEATURE_FLAGS.KM_3728_PLUGIN_FORM_FIELD_ERRORS]: true } },
          router,
        })
        await waitForRequests(getPluginSchema, getPlugin, getPartial)

        await userEvent.type(screen.getByTestId('ff-tags'), 'a')
        await screen.getByTestId('plugin-edit-form-submit').click()
        await waitForRequests(updatePlugin)

        await expect.element(screen.getByTestId('redis-config-select')).toHaveTextContent(message)
        await expect.element(screen.getByTestId('ff-error-summary-item-partials.0.id').getByCss('.ff-error-summary-link'))
          .toHaveTextContent(/^Partials #1 › ID$/)
        await expect.element(screen.getByTestId('form-error')).not.toBeInTheDocument()
      })

      it('shows one message when the flag is off', async () => {
        const createPlugin = await interceptKonnectCreatePlugin({ status: 400, mockData: validationErrors })
        const screen = await mountCors({})
        await submit(screen, createPlugin)

        await expect.element(screen.getByTestId('form-error')).toHaveTextContent('config.max_age - value must be greater than 0')
        await expect.element(screen.getByTestId('ff-error-summary')).not.toBeInTheDocument()
        await expect.element(screen.getByTestId('ff-field-errors-config.max_age')).not.toBeInTheDocument()
      })

      it('shows one message for a response with no field errors', async () => {
        const createPlugin = await interceptKonnectCreatePlugin({ status: 409, mockData: { message: 'name must be unique' } })
        const screen = await mountCors({ [FEATURE_FLAGS.KM_3728_PLUGIN_FORM_FIELD_ERRORS]: true })
        await submit(screen, createPlugin)

        await expect.element(screen.getByTestId('form-error')).toHaveTextContent('name must be unique')
        await expect.element(screen.getByTestId('ff-error-summary')).not.toBeInTheDocument()
      })

      describe('sticky actions', () => {
        it('keeps the actions at the bottom of the viewport while the form scrolls', async () => {
          const screen = await mountCors({ [FEATURE_FLAGS.KM_3728_PLUGIN_FORM_FIELD_ERRORS]: true })

          await expect.element(screen.getByTestId('form-actions')).toHaveStyle({ position: 'sticky' })
          await expect.element(screen.getByTestId('form-actions')).toHaveStyle({ borderTopStyle: 'solid' })
          // The form is taller than the viewport, yet its actions show at the bottom
          await expect.element(screen.getByTestId('form-content')).toBeInTheDocument()
          expect(getRect(screen.getByTestId('form-content')).bottom).toBeGreaterThan(window.innerHeight)
          expect(Math.abs(getRect(screen.getByTestId('form-actions')).bottom - window.innerHeight)).toBeLessThanOrEqual(1)
          await expect.element(screen.getByTestId('plugin-create-form-submit')).toBeVisible()
        })

        it('keeps the actions in place when the flag is off', async () => {
          const screen = await mountCors({})

          await expect.element(screen.getByTestId('form-actions')).toHaveStyle({ position: 'static' })
        })

        it('keeps the error summary above the actions', async () => {
          const createPlugin = await interceptKonnectCreatePlugin({ status: 400, mockData: validationErrors })
          const screen = await mountCors({ [FEATURE_FLAGS.KM_3728_PLUGIN_FORM_FIELD_ERRORS]: true })
          await submit(screen, createPlugin)

          await expect.element(screen.getByTestId('ff-error-summary')).toBeVisible()
          window.scrollTo(0, 0)
          const summary = screen.getByTestId('ff-error-summary')
          const actions = screen.getByTestId('form-actions')
          expect(Math.abs(getRect(summary).bottom - getRect(actions).top)).toBeLessThanOrEqual(1)
          // The summary sits right on the actions, so they drop their border
          await expect.element(actions).toHaveStyle({ borderTopStyle: 'none' })
          await expect.element(actions).toHaveStyle({ marginTop: '0px' })
        })

        it('keeps the one message of a failed save above the actions', async () => {
          const createPlugin = await interceptKonnectCreatePlugin({ status: 409, mockData: { message: 'name must be unique' } })
          const screen = await mountCors({ [FEATURE_FLAGS.KM_3728_PLUGIN_FORM_FIELD_ERRORS]: true })
          await submit(screen, createPlugin)

          await expect.element(screen.getByTestId('form-error')).toHaveTextContent('name must be unique')
          // Saved from the top of the form: the message shows there, right on the actions
          window.scrollTo(0, 0)
          const error = screen.getByTestId('form-error')
          const actions = screen.getByTestId('form-actions')
          expect(getRect(error).top).toBeLessThan(getRect(actions).top)
          expect(Math.abs(getRect(error).bottom - getRect(actions).top)).toBeLessThanOrEqual(1)
          await expect.element(actions).toHaveStyle({ borderTopStyle: 'none' })
          await expect.element(actions).toHaveStyle({ marginTop: '0px' })
        })

        describe('scroll padding', () => {
          // The form in a scroll container with a padding of its own, like a host's layout
          const ScrollHost = defineComponent({
            props: { showForm: { type: Boolean, default: true } },
            setup: props => () => h('div', {
              'data-testid': 'scroll-host',
              style: { height: '100vh', overflowY: 'auto', scrollPaddingBottom: '4px' },
            }, props.showForm ? [h(PluginForm, { config: baseConfigKonnect, pluginType: 'cors' })] : []),
          })

          const mountInScrollHost = async () => {
            const getPluginSchema = await interceptKonnectSchema()
            const screen = await renderComponent(ScrollHost, {
              global: { provide: { [FEATURE_FLAGS.KM_3728_PLUGIN_FORM_FIELD_ERRORS]: true } },
              router,
            })
            await waitForRequests(getPluginSchema)
            return screen
          }

          const getPadding = (host: Element) => (host as HTMLElement).style.scrollPaddingBottom

          /** Checks the scroll container is padded by the height of the given sticky layers */
          const shouldPadBy = async (screen: Awaited<ReturnType<typeof mountInScrollHost>>, ...selectors: string[]) => {
            await vi.waitFor(() => {
              const host = screen.getByTestId('scroll-host').element()
              const expected = selectors.reduce((sum, selector) => sum + host.querySelector(selector)!.getBoundingClientRect().height, 0)
              expect(expected).toBeGreaterThan(0)
              expect(Math.abs(parseFloat(getPadding(host)) - expected)).toBeLessThanOrEqual(1)
            })
          }

          it('pads the scroll container by the actions, so a focused field stops above them', async () => {
            const screen = await mountInScrollHost()

            await shouldPadBy(screen, '[data-testid="form-actions"]')
          })

          it('pads the scroll container by the actions and the one message of a failed save', async () => {
            const createPlugin = await interceptKonnectCreatePlugin({ status: 409, mockData: { message: 'name must be unique' } })
            const screen = await mountInScrollHost()
            await submit(screen, createPlugin)

            await expect.element(screen.getByTestId('form-error')).toHaveTextContent('name must be unique')
            await shouldPadBy(screen, '[data-testid="form-actions"]', '[data-testid="form-error"]')
          })

          it('pads the scroll container by the actions and the error summary', async () => {
            const createPlugin = await interceptKonnectCreatePlugin({ status: 400, mockData: validationErrors })
            const screen = await mountInScrollHost()
            await submit(screen, createPlugin)

            await expect.element(screen.getByTestId('ff-error-summary')).toBeVisible()
            // The container holds the sticky position: measure it, not the summary in it
            await shouldPadBy(screen, '[data-testid="form-actions"]', '.ff-error-summary-container')
          })

          it('gives the scroll container its own padding back once the form goes', async () => {
            const screen = await mountInScrollHost()
            await shouldPadBy(screen, '[data-testid="form-actions"]')

            await screen.rerender({ showForm: false })
            await expect.element(screen.getByTestId('form-actions')).not.toBeInTheDocument()
            await vi.waitFor(() => expect(getPadding(screen.getByTestId('scroll-host').element())).toBe('4px'))
          })
        })
      })
    })

    it('should pick correct url while creating plugin credential', async () => {
      const config: KonnectPluginFormConfig = { ...baseConfigKonnect, entityId: scopedConsumer.item.id, entityType: 'consumers' }
      const createPlugin = await interceptKonnectCreatePlugin({ credential: true, entityId: scopedConsumer.item.id })

      const screen = await renderComponent(PluginForm, {
        props: {
          config,
          credential: true,
          pluginType: 'acl',
        },
        router,
      })

      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      await screen.getByTestId('ff-group').fill('kai_group')
      await screen.getByTestId('ff-tags').fill('tag1,tag2')

      await screen.getByTestId('plugin-create-form-submit').click()
      await waitForRequests(createPlugin)
      expect(createPlugin[0].body).toEqual({
        group: 'kai_group',
        tags: ['tag1', 'tag2'],
        consumer: { id: scopedConsumer.item.id },
      })
    })

    it('should show edit form', async () => {
      const config: KonnectPluginFormConfig = { ...baseConfigKonnect, entityId: scopedService.id, entityType: 'services' }
      const getPluginSchema = await interceptKonnectSchema()
      const getPlugin = await interceptKonnectOperatePlugin({
        method: 'get',
        id: plugin1.id,
        entityId: scopedService.id,
        entityType: 'services',
      })
      const pluginType = 'cors'
      const { scopedEntity } = await interceptKonnectScopedEntity({ entityType: config.entityType! }, pluginType)

      const screen = await renderComponent(PluginForm, {
        props: {
          config,
          pluginType,
          pluginId: plugin1.id,
        },
        router,
      })

      await waitForRequests(getPluginSchema, getPlugin, scopedEntity)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      // button state
      await expect.element(screen.getByTestId('plugin-edit-form-submit')).toBeVisible()
      await expect.element(screen.getByTestId('plugin-edit-form-cancel')).toBeVisible()

      // scope
      await expect.element(screen.getByCss('.k-radio').nth(1).getByCss('input')).toBeChecked()
      await expect.element(screen.getByCss('.scope-detail')).toBeVisible()
      await expect.element(screen.getByTestId('ff-service').getByCss('input')).toBeVisible()
      await expect.element(screen.getByTestId(`select-item-${scopedService.id}`).getByCss('.selected')).toBeInTheDocument()

      // global fields
      await expect.element(screen.getByTestId('ff-enabled').getByCss('input[type="checkbox"]')).toBeChecked()
      await expect.element(screen.getByTestId('ff-instance_name')).toHaveValue(plugin1.instance_name)
      await expect.element(screen.getByTestId('ff-tags')).toHaveValue(plugin1.tags.join(', '))

      // form fields
      await expect.element(screen.getByTestId('ff-config.private_network')).toBeChecked()
    })

    it('should pick correct submit url while editing plugin', async () => {
      const config: KonnectPluginFormConfig = { ...baseConfigKonnect, entityId: scopedService.id, entityType: 'services' }
      const getPluginSchema = await interceptKonnectSchema()
      const getPlugin = await interceptKonnectOperatePlugin({
        method: 'get',
        id: plugin1.id,
        entityId: scopedService.id,
        entityType: 'services',
      })
      const updatePlugin = await interceptKonnectOperatePlugin({
        method: 'put',
        id: plugin1.id,
        entityId: scopedService.id,
        entityType: 'services',
      })
      const pluginType = 'cors'
      const { entities } = await interceptKonnectScopedEntity({ entityType: config.entityType! }, pluginType)

      const screen = await renderComponent(PluginForm, {
        props: {
          config,
          pluginType,
          pluginId: plugin1.id,
        },
        router,
      })

      await waitForRequests(getPluginSchema, getPlugin, ...entities)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      await screen.getByTestId('ff-tags').clear()

      await screen.getByTestId('plugin-edit-form-submit').click()

      await waitForRequests(updatePlugin)
    })

    it('should pick correct submit url while editing plugin credential', async () => {
      const config: KonnectPluginFormConfig = { ...baseConfigKonnect, entityId: scopedConsumer.item.id, entityType: 'consumers' }
      const pluginType = 'acl'
      const getPlugin = await interceptKonnectOperatePlugin({ method: 'get', credential: true, entityId: scopedConsumer.item.id, id: aclCredential1.id, mockData: aclCredential1 })
      const updatePlugin = await interceptKonnectOperatePlugin({ method: 'put', credential: true, entityId: scopedConsumer.item.id, id: aclCredential1.id, mockData: aclCredential1 })

      const screen = await renderComponent(PluginForm, {
        props: {
          config,
          credential: true,
          pluginType,
          pluginId: aclCredential1.id,
        },
        router,
      })

      await waitForRequests(getPlugin)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      await expect.element(screen.getByTestId('ff-group')).toHaveValue(aclCredential1.group)
      await expect.element(screen.getByTestId('plugin-edit-form-submit')).toBeDisabled()

      await userEvent.type(screen.getByTestId('ff-group'), '-edited')
      await expect.element(screen.getByTestId('plugin-edit-form-submit')).toBeEnabled()

      await screen.getByTestId('plugin-edit-form-submit').click()
      await waitForRequests(updatePlugin)
      expect(updatePlugin[0].body).toEqual({
        group: `${aclCredential1.group}-edited`,
        consumer: { id: scopedConsumer.item.id },
      })
    })

    it('should correctly handle button state - edit', async () => {
      const config: KonnectPluginFormConfig = { ...baseConfigKonnect, entityId: scopedService.id, entityType: 'services' }
      const getPluginSchema = await interceptKonnectSchema()
      const getPlugin = await interceptKonnectOperatePlugin({
        method: 'get',
        id: plugin1.id,
        entityId: scopedService.id,
        entityType: 'services',
      })
      const pluginType = 'cors'
      const { entities } = await interceptKonnectScopedEntity({ entityType: config.entityType! }, pluginType)

      const screen = await renderComponent(PluginForm, {
        props: {
          config,
          pluginType,
          pluginId: plugin1.id,
        },
        router,
      })

      await waitForRequests(getPluginSchema, getPlugin, ...entities)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      // default button state
      await expect.element(screen.getByTestId('plugin-edit-form-cancel')).toBeVisible()
      await expect.element(screen.getByTestId('plugin-edit-form-submit')).toBeVisible()
      await expect.element(screen.getByTestId('plugin-edit-form-cancel')).toBeEnabled()

      // disables save when form has no changes
      await expect.element(screen.getByTestId('ff-instance_name')).toHaveValue(plugin1.instance_name)
      await expect.element(screen.getByTestId('plugin-edit-form-submit')).toBeDisabled()

      // enables save when form has changes
      await userEvent.type(screen.getByTestId('ff-instance_name'), '-edited')
      await expect.element(screen.getByTestId('plugin-edit-form-submit')).toBeEnabled()

      // disables save again when the change is reverted
      await screen.getByTestId('ff-instance_name').clear()
      await userEvent.type(screen.getByTestId('ff-instance_name'), plugin1.instance_name)
      await expect.element(screen.getByTestId('plugin-edit-form-submit')).toBeDisabled()
    })

    it('should handle error state - failed to load schema', async () => {
      const getPluginSchema = await mockRequest({
        method: 'get',
        url: `${konnectBase}/schemas/plugins/cors`,
        status: 500,
        body: {
          code: 3,
          message: 'Error: could not load schema',
        },
      })
      const pluginType = 'cors'

      const screen = await renderComponent(PluginForm, {
        props: {
          config: baseConfigKonnect,
          pluginType,
        },
        router,
      })

      await waitForRequests(getPluginSchema)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      // error state is displayed
      await expect.element(screen.getByTestId('plugin-form-schema-error')).toBeVisible()

      // buttons and form hidden
      await expect.element(screen.getByTestId('plugin-create-form-cancel')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('plugin-create-form-submit')).not.toBeInTheDocument()
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container form')).not.toBeInTheDocument()
    })

    it('should handle error state - failed to load plugin', async () => {
      const getPluginSchema = await interceptKonnectSchema()
      const getPlugin = await mockRequest({
        method: 'get',
        url: `${konnectBase}/plugins/*`,
        status: 404,
        body: {},
      })
      const pluginType = 'cors'

      const screen = await renderComponent(PluginForm, {
        props: {
          config: baseConfigKonnect,
          pluginId: 'i-dont-exist',
          pluginType,
        },
        router,
      })

      await waitForRequests(getPluginSchema, getPlugin)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      // error state is displayed
      await expect.element(screen.getByTestId('form-fetch-error')).toBeVisible()

      // buttons and form hidden
      await expect.element(screen.getByTestId('plugin-edit-form-cancel')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('plugin-edit-form-submit')).not.toBeInTheDocument()
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container form')).not.toBeInTheDocument()
    })

    it('should handle error state - validation error', async () => {
      const getPluginSchema = await interceptKonnectSchema({ mockData: schemaMocking })
      const createPlugin = await interceptKonnectCreatePlugin({
        status: 400,
        mockData: {
          code: 3,
          message: 'validation error',
          details: [
            {
              '@type': 'type.googleapis.com/kong.admin.model.v1.ErrorDetail',
              type: 'ERROR_TYPE_ENTITY',
              messages: [
                "at least one of these fields must be non-empty: 'config.api_specification_filename', 'config.api_specification'",
              ],
            },
          ],
        },
      })
      const pluginType = 'mocking'

      const screen = await renderComponent(PluginForm, {
        props: {
          config: baseConfigKonnect,
          pluginType,
        },
        router,
      })

      await waitForRequests(getPluginSchema)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      await screen.getByTestId('plugin-create-form-submit').click()
      await waitForRequests(createPlugin)

      await expect.element(screen.getByTestId('form-error')).toBeVisible()
    })

    it('update event should be emitted when plugin was edited', async () => {
      const config = { ...baseConfigKonnect, entityId: scopedService.id, entityType: 'services' }
      const getPluginSchema = await interceptKonnectSchema()
      const getPlugin = await interceptKonnectOperatePlugin({ method: 'get', id: plugin1.id })
      const updatePlugin = await interceptKonnectOperatePlugin({ method: 'put', id: plugin1.id })
      const pluginType = 'cors'
      await interceptKonnectScopedEntity({ entityType: config.entityType }, pluginType)
      const onUpdateSpy = vi.fn()

      const screen = await renderComponent(PluginForm, {
        props: {
          config: baseConfigKonnect,
          pluginType,
          pluginId: plugin1.id,
          onUpdate: onUpdateSpy,
        },
        router,
      })

      await waitForRequests(getPluginSchema, getPlugin)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()

      await screen.getByTestId('ff-tags').clear()
      await screen.getByTestId('ff-tags').fill('tag1,tag2')

      await screen.getByTestId('plugin-edit-form-submit').click()

      await waitForRequests(updatePlugin)
      await expect.poll(() => onUpdateSpy).toHaveBeenCalledOnce()
    })

    describe('workspace URL building', () => {
      it('includes workspace in POST URL when creating with workspace config', async () => {
        const getPluginSchema = await interceptKonnectSchema()
        const createPluginWithWorkspace = await interceptKonnectCreatePlugin({ workspace: 'default' })

        const screen = await renderComponent(PluginForm, {
          props: { config: { ...baseConfigKonnect, workspace: 'default' }, pluginType: 'cors' },
          router,
        })

        await waitForRequests(getPluginSchema)
        await screen.getByTestId('plugin-create-form-submit').click()
        await waitForRequests(createPluginWithWorkspace)
      })

      it('uses non-default workspace name in POST URL', async () => {
        const getPluginSchema = await interceptKonnectSchema()
        const createPluginWithMyWorkspace = await interceptKonnectCreatePlugin({ workspace: 'my-workspace' })

        const screen = await renderComponent(PluginForm, {
          props: { config: { ...baseConfigKonnect, workspace: 'my-workspace' }, pluginType: 'cors' },
          router,
        })

        await waitForRequests(getPluginSchema)
        await screen.getByTestId('plugin-create-form-submit').click()
        await waitForRequests(createPluginWithMyWorkspace)
      })

      it('omits workspace segment in POST URL when workspace is not provided', async () => {
        const getPluginSchema = await interceptKonnectSchema()
        const createPluginNoWorkspace = await interceptKonnectCreatePlugin()

        const screen = await renderComponent(PluginForm, {
          props: { config: baseConfigKonnect, pluginType: 'cors' },
          router,
        })

        await waitForRequests(getPluginSchema)
        await screen.getByTestId('plugin-create-form-submit').click()
        await waitForRequests(createPluginNoWorkspace)
      })
    })
  })

  describe('Form engine', () => {
    // Create a new router instance for each test
    let router: Router

    const interceptKonnectSchema = (params?: {
      mockData?: object
    }) => {
      return mockRequest({
        method: 'get',
        url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/schemas/plugins/*`,
        status: 200,
        body: params?.mockData ?? schemaRateLimiting,
      })
    }

    beforeEach(() => {
      // Initialize a new router before each test
      router = createRouter({
        routes: [
          { path: '/', name: 'home', component: { template: '<div>ListPage</div>' } },
        ],
        history: createMemoryHistory(),
      })
    })

    it('should render free-form for a plugin with a free-form config, without any opt-in', async () => {
      const pluginType = 'rate-limiting'
      const getPluginSchema = await interceptKonnectSchema()

      const screen = await renderComponent(PluginForm, {
        props: {
          config: baseConfigKonnect,
          pluginType,
        },
        router,
      })

      await waitForRequests(getPluginSchema)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toHaveClass('new-form-layout')
      await expect.element(screen.getByCss('[data-testid^="ff-"]').first()).toBeInTheDocument()
      await expect.element(screen.getByCss('.vue-form-generator')).not.toBeInTheDocument()
    })

    it('should render free-form for a custom plugin without a free-form config', async () => {
      const pluginType = 'my-custom-plugin'
      const getPluginSchema = await interceptKonnectSchema({ mockData: customPluginSchema })

      const screen = await renderComponent(PluginForm, {
        props: {
          config: baseConfigKonnect,
          pluginType,
        },
        router,
      })

      await waitForRequests(getPluginSchema)
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toHaveClass('new-form-layout')
      await expect.element(screen.getByCss('[data-testid^="ff-"]').first()).toBeInTheDocument()
      await expect.element(screen.getByCss('.vue-form-generator')).not.toBeInTheDocument()
    })

    it('should render the form of the new plugin when pluginType changes without remounting', async () => {
      const schemaUrl = `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/schemas/plugins/*`
      const getRateLimitingSchema = await mockRequest({
        method: 'get',
        url: schemaUrl,
        when: pathMatches(/\/schemas\/plugins\/rate-limiting$/),
        status: 200,
        body: schemaRateLimiting,
      })
      const getRateLimitingAdvancedSchema = await mockRequest({
        method: 'get',
        url: schemaUrl,
        when: pathMatches(/\/schemas\/plugins\/rate-limiting-advanced$/),
        status: 200,
        body: schemaRateLimitingAdvanced,
      })

      const screen = await renderComponent(PluginForm, {
        props: {
          config: baseConfigKonnect,
          pluginType: 'rate-limiting',
        },
        router,
      })

      await waitForRequests(getRateLimitingSchema)
      // `config.minute` exists in rate-limiting only
      await expect.element(screen.getByTestId('ff-config.minute')).toBeInTheDocument()

      await screen.rerender({ pluginType: 'rate-limiting-advanced' })

      await waitForRequests(getRateLimitingAdvancedSchema)
      await expect.element(screen.getByTestId('ff-config.sync_rate')).toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-config.minute')).not.toBeInTheDocument()
    })

    describe('Cloned plugins', () => {
      const interceptClonedPlugin = (params: {
        pluginName: string
        ref?: string
        status?: number
      }) => {
        return mockRequest({
          method: 'get',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/cloned-plugins/${params.pluginName}`,
          ...(params.status
            ? { status: params.status, body: { message: 'Error' } }
            : {
              status: 200,
              body: {
                name: params.pluginName,
                ref: params.ref!,
                priority: null,
                tags: null,
                created_at: 1700000000,
                updated_at: 1700000000,
              },
            }),
        })
      }

      it('renders free-form for a non-cloned custom plugin', async () => {
        const pluginType = 'my-custom-plugin'
        const getPluginSchema = await interceptKonnectSchema({ mockData: customPluginSchema })
        // Not a clone — backend returns 404
        const getClonedPlugin = await interceptClonedPlugin({ pluginName: pluginType, status: 404 })

        const screen = await renderComponent(PluginForm, {
          props: {
            config: baseConfigKonnect,
            pluginType,
          },
          router,
        })

        await waitForRequests(getPluginSchema, getClonedPlugin)
        await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()
        await expect.element(screen.getByCss('[data-testid^="ff-"]').first()).toBeInTheDocument()
      })

      it('still renders the form when the cloned plugin lookup fails', async () => {
        // A bundled plugin missing from PLUGIN_METADATA is treated as custom, and the backend
        // rejects bundled names on the cloned-plugins endpoint with a 400.
        const pluginType = 'my-custom-plugin'
        const getPluginSchema = await interceptKonnectSchema({ mockData: customPluginSchema })
        const getClonedPlugin = await interceptClonedPlugin({ pluginName: pluginType, status: 400 })

        const screen = await renderComponent(PluginForm, {
          props: {
            config: baseConfigKonnect,
            pluginType,
          },
          router,
        })

        await waitForRequests(getPluginSchema, getClonedPlugin)
        await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()
        await expect.element(screen.getByTestId('plugin-form-schema-error')).not.toBeInTheDocument()
        await expect.element(screen.getByCss('[data-testid^="ff-"]').first()).toBeInTheDocument()
      })

      ;[
        { pluginType: 'rate-limiting-clone', source: 'rate-limiting', schema: schemaRateLimiting },
        { pluginType: 'cors-clone', source: 'cors', schema: schemaCors },
        { pluginType: 'oidc-clone', source: 'openid-connect', schema: schemaOidc },
      ].forEach(({ pluginType, source, schema }) => {
        it(`renders free-form for a cloned plugin of ${source}`, async () => {
          const getPluginSchema = await interceptKonnectSchema({ mockData: schema })
          const getClonedPlugin = await interceptClonedPlugin({ pluginName: pluginType, ref: source })

          const screen = await renderComponent(PluginForm, {
            props: {
              config: baseConfigKonnect,
              pluginType,
            },
            router,
          })

          await waitForRequests(getPluginSchema, getClonedPlugin)
          await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toHaveClass('new-form-layout')
          await expect.element(screen.getByCss('[data-testid^="ff-"]').first()).toBeInTheDocument()
          await expect.element(screen.getByCss('.vue-form-generator')).not.toBeInTheDocument()
        })
      })
    })

    describe('Condition field', () => {
      ;[
        {
          description: 'should not show condition field when feature flag is disabled',
          flagValue: false,
          shown: false,
        },
        {
          description: 'should show condition field when feature flag is enabled',
          flagValue: true,
          shown: true,
        },
      ].forEach(({ description, flagValue, shown }) => {
        it(description, async () => {
          const getPluginSchema = await interceptKonnectSchema()
          const pluginType = 'cors'

          const screen = await renderComponent(PluginForm, {
            props: {
              config: baseConfigKonnect,
              pluginType,
            },
            global: {
              provide: {
                [FEATURE_FLAGS.KM_2306_CONDITION_FIELD_314]: flagValue,
              },
            },
            router,
          })

          await waitForRequests(getPluginSchema)
          await expect.element(screen.getByCss('.kong-ui-entities-plugin-form-container')).toBeVisible()
          if (shown) {
            await expect.element(screen.getByTestId('view-general-info-additional-settings')).toBeInTheDocument()
          } else {
            await expect.element(screen.getByTestId('view-general-info-additional-settings')).not.toBeInTheDocument()
          }
        })
      })
    })
  })
})
