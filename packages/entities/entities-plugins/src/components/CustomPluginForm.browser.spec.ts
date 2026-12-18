import { beforeEach, describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { mockRequest, renderComponent, waitForRequests } from '@test-utils/browser'
import type { Router } from 'vue-router'
import { page } from 'vitest/browser'
import type { Locator } from 'vitest/browser'
import type { KonnectCustomPluginFormConfig, KongManagerCustomPluginFormConfig } from '../types'
import { FEATURE_FLAGS } from '../constants'
import CustomPluginForm from './CustomPluginForm.vue'

const konnectConfig: KonnectCustomPluginFormConfig = {
  app: 'konnect',
  apiBaseUrl: '/us/kong-api',
  controlPlaneId: 'test-cp-id',
  cancelRoute: { name: 'home' },
  successRoute: { name: 'home' },
  clonablePlugins: ['cors', 'acl', 'basic-auth'],
}

const kongManagerConfig: KongManagerCustomPluginFormConfig = {
  app: 'kongManager',
  apiBaseUrl: '/kong-manager',
  workspace: 'default',
  cancelRoute: { name: 'home' },
  successRoute: { name: 'home' },
}

const installedPluginResponse = {
  item: {
    lua_schema: 'return { name = "my-plugin", fields = {} }',
    name: 'my-plugin',
    created_at: 1700000000,
    updated_at: 1700000001,
  },
}

const streamedPluginResponse = {
  id: 'streamed-1',
  name: 'my-streamed-plugin',
  schema: 'return { name = "my-streamed-plugin", fields = {} }',
  handler: 'local MyHandler = {}\nfunction MyHandler:access(conf)\nend\nreturn MyHandler',
  created_at: 1700000000,
  updated_at: 1700000001,
}

const clonedPluginResponse = {
  ref: 'acl',
  name: 'my-cloned-plugin',
  priority: 0,
  tags: null,
  created_at: 1700000000,
  updated_at: 1700000001,
}

const konnectBase = `${konnectConfig.apiBaseUrl}/v2/control-planes/${konnectConfig.controlPlaneId}/core-entities`

const makeFile = (contents: string, fileName: string): File => new File([new TextEncoder().encode(contents)], fileName)

const uploadFile = async (upload: Locator, contents: string, fileName: string): Promise<void> => {
  await upload.getByCss('input[type="file"]').upload(makeFile(contents, fileName))
}

describe('<CustomPluginForm />', () => {
  let router: Router

  const selectClonedPlugin = async (screen: { getByTestId: (id: string) => Locator }, pluginName: string): Promise<void> => {
    // The select list overflows the 500x500 viewport, and Playwright can't scroll it into view like Cypress did
    await page.viewport(500, 1000)
    await screen.getByTestId('custom-plugin-clone-select').click()
    await screen.getByTestId(`select-item-${pluginName}`).click()
  }

  beforeEach(async () => {
    await page.viewport(500, 500)
    router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/',
          name: 'home',
          component: { template: '<div>Home</div>' },
        },
      ],
    })
  })

  describe('Konnect - Create Mode', () => {
    it('should render form with all steps visible', async () => {
      const screen = await renderComponent(CustomPluginForm, {
        props: {
          config: konnectConfig,
        },
        router,
      })

      // Step 1 should be visible
      await expect.element(screen.getByCss('h2').filter({ hasText: 'Custom plugin type' }).first()).toBeInTheDocument()

      // Plugin type radio buttons should be visible
      await expect.element(screen.getByTestId('custom-plugin-type-installed')).toBeInTheDocument()
      await expect.element(screen.getByTestId('custom-plugin-type-streamed')).toBeInTheDocument()
      await expect.element(screen.getByTestId('custom-plugin-type-cloned')).toBeInTheDocument()

      // Submit and cancel buttons should be visible
      await expect.element(screen.getByTestId('custom-plugin-form-submit')).toBeInTheDocument()
      await expect.element(screen.getByTestId('custom-plugin-form-cancel')).toBeInTheDocument()

      await expect.element(screen.getByCss('.kong-ui-entity-base-form')).toHaveClass('new-form-layout')
    })

    it('should show step 2 files for installed type', async () => {
      const screen = await renderComponent(CustomPluginForm, {
        props: {
          config: konnectConfig,
        },
        router,
      })

      // Select installed type
      await screen.getByTestId('custom-plugin-type-installed').click()

      // Step 2 should be visible with schema file upload
      await expect.element(screen.getByTestId('custom-plugin-schema-upload')).toBeInTheDocument()

      // Step 3 should not be visible for installed type
      await expect.element(screen.getByTestId('custom-plugin-name')).not.toBeInTheDocument()
    })

    it('should show step 2 and 3 for streamed type', async () => {
      const screen = await renderComponent(CustomPluginForm, {
        props: {
          config: konnectConfig,
        },
        router,
      })

      // Select streamed type
      await screen.getByTestId('custom-plugin-type-streamed').click()

      // Step 2 should show both schema and handler uploads
      await expect.element(screen.getByTestId('custom-plugin-schema-upload')).toBeInTheDocument()
      await expect.element(screen.getByTestId('custom-plugin-handler-upload')).toBeInTheDocument()

      // Step 3 should show name input
      await expect.element(screen.getByTestId('custom-plugin-name')).toBeInTheDocument()
    })

    it('should show step 2 and 3 for cloned type', async () => {
      const screen = await renderComponent(CustomPluginForm, {
        props: {
          config: konnectConfig,
        },
        router,
      })

      // Select cloned type
      await screen.getByTestId('custom-plugin-type-cloned').click()

      // Step 2 should show plugin select
      await expect.element(screen.getByTestId('custom-plugin-clone-select')).toBeInTheDocument()

      // Step 3 should show alias name and priority
      await expect.element(screen.getByTestId('custom-plugin-alias-name')).toBeInTheDocument()
      await expect.element(screen.getByTestId('custom-plugin-priority')).toBeInTheDocument()
    })

    it('should hide flagged default clonable plugins when the flag is not provided', async () => {
      const screen = await renderComponent(CustomPluginForm, {
        props: { config: { ...kongManagerConfig } },
        router,
      })

      await screen.getByTestId('custom-plugin-type-cloned').click()
      await screen.getByTestId('custom-plugin-clone-select').click()
      await expect.element(screen.getByTestId('select-item-acl')).toBeInTheDocument()
      await expect.element(screen.getByTestId('select-item-rate-limiting-advanced')).not.toBeInTheDocument()
    })

    it('should show flagged default clonable plugins when the flag is provided', async () => {
      const screen = await renderComponent(CustomPluginForm, {
        props: { config: { ...kongManagerConfig } },
        global: {
          provide: { [FEATURE_FLAGS.KM_3444_GATEWAY_317]: true },
        },
        router,
      })

      await screen.getByTestId('custom-plugin-type-cloned').click()
      await screen.getByTestId('custom-plugin-clone-select').click()
      await expect.element(screen.getByTestId('select-item-rate-limiting-advanced')).toBeInTheDocument()
    })

    it('should reset fields when switching plugin type', async () => {
      const screen = await renderComponent(CustomPluginForm, {
        props: {
          config: konnectConfig,
        },
        router,
      })

      // Select streamed type and enter name
      await screen.getByTestId('custom-plugin-type-streamed').click()
      await screen.getByTestId('custom-plugin-name').fill('test-plugin')
      await expect.element(screen.getByTestId('custom-plugin-name')).toHaveValue('test-plugin')

      // Switch to installed type
      await screen.getByTestId('custom-plugin-type-installed').click()

      // Name field should be reset
      await expect.element(screen.getByTestId('custom-plugin-name')).not.toBeInTheDocument()
    })

    it('should disable submit button when required fields are empty', async () => {
      const screen = await renderComponent(CustomPluginForm, {
        props: {
          config: konnectConfig,
        },
        router,
      })

      // Select installed type
      await screen.getByTestId('custom-plugin-type-installed').click()

      // Submit should be disabled without schema file
      await expect.element(screen.getByTestId('custom-plugin-form-submit')).toBeDisabled()
    })

    it('should submit installed plugin via API', async () => {
      const createInstalledPlugin = await mockRequest({
        method: 'post',
        url: `${konnectBase}/plugin-schemas`,
        status: 201,
        body: installedPluginResponse,
      })

      const screen = await renderComponent(CustomPluginForm, {
        props: {
          config: konnectConfig,
        },
        router,
      })

      // Select installed type
      await screen.getByTestId('custom-plugin-type-installed').click()

      // Upload a schema file
      await uploadFile(screen.getByTestId('custom-plugin-schema-upload'), 'return { name = "test", fields = {} }', 'schema.lua')

      // Submit should be enabled after file upload
      await expect.element(screen.getByTestId('custom-plugin-form-submit')).toBeEnabled()
      await screen.getByTestId('custom-plugin-form-submit').click()

      await waitForRequests(createInstalledPlugin)
      expect((createInstalledPlugin[0].body as any).lua_schema).toContain('return')
    })

    it('should submit streamed plugin via API', async () => {
      const createStreamedPlugin = await mockRequest({
        method: 'post',
        url: `${konnectBase}/custom-plugins`,
        status: 201,
        body: streamedPluginResponse,
      })

      const screen = await renderComponent(CustomPluginForm, {
        props: {
          config: konnectConfig,
        },
        router,
      })

      // Select streamed type
      await screen.getByTestId('custom-plugin-type-streamed').click()

      // Upload schema file
      await uploadFile(screen.getByTestId('custom-plugin-schema-upload'), 'return { name = "test", fields = {} }', 'schema.lua')

      // Upload handler file
      await uploadFile(screen.getByTestId('custom-plugin-handler-upload'), 'local M = {}\nreturn M', 'handler.lua')

      // Enter plugin name
      await screen.getByTestId('custom-plugin-name').fill('my-streamed')

      // Submit
      await expect.element(screen.getByTestId('custom-plugin-form-submit')).toBeEnabled()
      await screen.getByTestId('custom-plugin-form-submit').click()

      await waitForRequests(createStreamedPlugin)
      const body = createStreamedPlugin[0].body as any
      expect(body.name).toBe('my-streamed')
      expect(body.schema).toContain('return')
      expect(body.handler).toContain('local M')
    })

    it('should submit cloned plugin via API without priority when left empty', async () => {
      const aliasName = 'my-created-cloned-plugin'

      const createClonedPlugin = await mockRequest({
        method: 'post',
        url: `${konnectBase}/cloned-plugins`,
        status: 201,
        body: {
          ...clonedPluginResponse,
          ref: 'acl',
          name: aliasName,
          priority: null,
        },
      })

      const screen = await renderComponent(CustomPluginForm, {
        props: {
          config: konnectConfig,
        },
        router,
      })

      await screen.getByTestId('custom-plugin-type-cloned').click()
      await selectClonedPlugin(screen, 'acl')
      await screen.getByTestId('custom-plugin-alias-name').fill(aliasName)

      await expect.element(screen.getByTestId('custom-plugin-form-submit')).toBeEnabled()
      await screen.getByTestId('custom-plugin-form-submit').click()

      await waitForRequests(createClonedPlugin)
      expect(createClonedPlugin[0].method).toBe('POST')
      expect(createClonedPlugin[0].body).toEqual({
        name: aliasName,
        ref: 'acl',
      })
    })

    it('should submit cloned plugin via API with priority 0', async () => {
      const aliasName = 'my-created-cloned-plugin-zero'

      const createClonedPluginWithPriority = await mockRequest({
        method: 'post',
        url: `${konnectBase}/cloned-plugins`,
        status: 201,
        body: {
          ...clonedPluginResponse,
          name: aliasName,
          priority: 0,
        },
      })

      const screen = await renderComponent(CustomPluginForm, {
        props: {
          config: konnectConfig,
        },
        router,
      })

      await screen.getByTestId('custom-plugin-type-cloned').click()
      await selectClonedPlugin(screen, 'acl')
      await screen.getByTestId('custom-plugin-alias-name').fill(aliasName)
      await screen.getByTestId('custom-plugin-priority').fill('0')
      await expect.poll(() => (screen.getByTestId('custom-plugin-priority').element() as HTMLInputElement).value).toBe('0')

      await expect.element(screen.getByTestId('custom-plugin-form-submit')).toBeEnabled()
      await screen.getByTestId('custom-plugin-form-submit').click()

      await waitForRequests(createClonedPluginWithPriority)
      expect(createClonedPluginWithPriority[0].method).toBe('POST')
      expect(createClonedPluginWithPriority[0].body).toEqual({
        name: aliasName,
        ref: 'acl',
        priority: 0,
      })
    })
  })

  describe('Konnect - Edit Mode', () => {
    it('should hide step 1 when in edit mode', async () => {
      // Intercept installed plugin fetch
      const getInstalledPlugin = await mockRequest({
        method: 'get',
        url: `${konnectBase}/plugin-schemas/my-plugin`,
        status: 200,
        body: installedPluginResponse,
      })

      const screen = await renderComponent(CustomPluginForm, {
        props: {
          config: konnectConfig,
          pluginName: 'my-plugin',
        },
        router,
      })

      await waitForRequests(getInstalledPlugin)

      // Step 1 should not be visible
      await expect.element(screen.getByCss('h2').filter({ hasText: 'Custom plugin type' })).not.toBeInTheDocument()

      // Plugin type radios should not be visible
      await expect.element(screen.getByTestId('custom-plugin-type-installed')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('custom-plugin-type-streamed')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('custom-plugin-type-cloned')).not.toBeInTheDocument()
    })

    it('should load installed plugin data for editing', async () => {
      const getInstalledPlugin = await mockRequest({
        method: 'get',
        url: `${konnectBase}/plugin-schemas/my-plugin`,
        status: 200,
        body: installedPluginResponse,
      })

      const screen = await renderComponent(CustomPluginForm, {
        props: {
          config: konnectConfig,
          pluginName: 'my-plugin',
        },
        router,
      })

      await waitForRequests(getInstalledPlugin)

      // Schema upload should be visible with edit placeholder
      await expect.element(screen.getByTestId('custom-plugin-schema-upload')).toBeInTheDocument()

      // File upload should not be required in edit mode
      await expect.element(screen.getByTestId('custom-plugin-form-submit')).toBeEnabled()
    })

    it('should update installed plugin via API', async () => {
      const getInstalledPlugin = await mockRequest({
        method: 'get',
        url: `${konnectBase}/plugin-schemas/my-plugin`,
        status: 200,
        body: installedPluginResponse,
      })

      const updateInstalledPlugin = await mockRequest({
        method: 'put',
        url: `${konnectBase}/plugin-schemas/my-plugin`,
        status: 200,
        body: installedPluginResponse,
      })

      const screen = await renderComponent(CustomPluginForm, {
        props: {
          config: konnectConfig,
          pluginName: 'my-plugin',
        },
        router,
      })

      await waitForRequests(getInstalledPlugin)

      // Submit without re-uploading (uses existing schema)
      await screen.getByTestId('custom-plugin-form-submit').click()

      await waitForRequests(updateInstalledPlugin)
      expect((updateInstalledPlugin[0].body as any).lua_schema).toContain('return')
    })

    it('should load streamed plugin data when installed fails', async () => {
      // Installed returns 404
      const getInstalledPlugin = await mockRequest({
        method: 'get',
        url: `${konnectBase}/plugin-schemas/my-streamed`,
        status: 404,
        body: { message: 'not found' },
      })

      // Streamed returns data
      const getStreamedPlugin = await mockRequest({
        method: 'get',
        url: `${konnectBase}/custom-plugins/my-streamed`,
        status: 200,
        body: streamedPluginResponse,
      })

      const screen = await renderComponent(CustomPluginForm, {
        props: {
          config: konnectConfig,
          pluginName: 'my-streamed',
        },
        router,
      })

      await waitForRequests(getInstalledPlugin)
      await waitForRequests(getStreamedPlugin)

      // Should show streamed plugin fields
      await expect.element(screen.getByTestId('custom-plugin-name')).toBeInTheDocument()
      await expect.element(screen.getByTestId('custom-plugin-name')).toHaveValue(streamedPluginResponse.name)
    })

    it('should load cloned plugin data when installed and streamed fail', async () => {
      const getInstalledPlugin = await mockRequest({
        method: 'get',
        url: `${konnectBase}/plugin-schemas/my-cloned-plugin`,
        status: 404,
        body: { message: 'not found' },
      })

      const getStreamedPlugin = await mockRequest({
        method: 'get',
        url: `${konnectBase}/custom-plugins/my-cloned-plugin`,
        status: 404,
        body: { message: 'not found' },
      })

      const getClonedPlugin = await mockRequest({
        method: 'get',
        url: `${konnectBase}/cloned-plugins/my-cloned-plugin`,
        status: 200,
        body: clonedPluginResponse,
      })

      const screen = await renderComponent(CustomPluginForm, {
        props: {
          config: konnectConfig,
          pluginName: 'my-cloned-plugin',
        },
        router,
      })

      await waitForRequests(getInstalledPlugin)
      await waitForRequests(getStreamedPlugin)
      await waitForRequests(getClonedPlugin)

      await expect.element(screen.getByTestId('custom-plugin-alias-name')).toHaveValue(clonedPluginResponse.name)
      await expect.poll(() => (screen.getByTestId('custom-plugin-priority').element() as HTMLInputElement).value).toBe('0')
    })

    it('should update cloned plugin via API and preserve priority 0', async () => {
      const getInstalledPlugin = await mockRequest({
        method: 'get',
        url: `${konnectBase}/plugin-schemas/my-cloned-plugin`,
        status: 404,
        body: { message: 'not found' },
      })

      const getStreamedPlugin = await mockRequest({
        method: 'get',
        url: `${konnectBase}/custom-plugins/my-cloned-plugin`,
        status: 404,
        body: { message: 'not found' },
      })

      const getClonedPlugin = await mockRequest({
        method: 'get',
        url: `${konnectBase}/cloned-plugins/my-cloned-plugin`,
        status: 200,
        body: clonedPluginResponse,
      })

      const updateClonedPlugin = await mockRequest({
        method: 'put',
        url: `${konnectBase}/cloned-plugins/my-cloned-plugin`,
        status: 200,
        body: clonedPluginResponse,
      })

      const screen = await renderComponent(CustomPluginForm, {
        props: {
          config: konnectConfig,
          pluginName: 'my-cloned-plugin',
        },
        router,
      })

      await waitForRequests(getInstalledPlugin)
      await waitForRequests(getStreamedPlugin)
      await waitForRequests(getClonedPlugin)

      await expect.element(screen.getByTestId('custom-plugin-form-submit')).toBeEnabled()
      await screen.getByTestId('custom-plugin-form-submit').click()

      await waitForRequests(updateClonedPlugin)
      expect(updateClonedPlugin[0].body).toEqual({
        ref: clonedPluginResponse.ref,
        priority: 0,
        name: clonedPluginResponse.name,
      })
    })

    it('should show error state when plugin not found', async () => {
      const getInstalledPlugin = await mockRequest({
        method: 'get',
        url: `${konnectBase}/plugin-schemas/not-found`,
        status: 404,
        body: { message: 'not found' },
      })

      const getStreamedPlugin = await mockRequest({
        method: 'get',
        url: `${konnectBase}/custom-plugins/not-found`,
        status: 404,
        body: { message: 'not found' },
      })

      const getClonedPlugin = await mockRequest({
        method: 'get',
        url: `${konnectBase}/cloned-plugins/not-found`,
        status: 404,
        body: { message: 'not found' },
      })

      const screen = await renderComponent(CustomPluginForm, {
        props: {
          config: konnectConfig,
          pluginName: 'not-found',
        },
        router,
      })

      await waitForRequests(getInstalledPlugin)
      await waitForRequests(getStreamedPlugin)
      await waitForRequests(getClonedPlugin)

      // Should show error state
      await expect.element(screen.getByTestId('custom-plugin-form-fetch-error')).toBeInTheDocument()

      // Form actions should not be visible
      await expect.element(screen.getByTestId('custom-plugin-form-submit')).not.toBeInTheDocument()
    })
  })

  describe('classification warning', () => {
    const classificationSchema = [
      'local typedefs = require "kong.db.schema.typedefs"',
      'return { name = "my-plugin", fields = { { config = { type = "record", fields = {',
      '  { secret = { type = "string", classification = typedefs.classification.CONFIDENTIAL } },',
      '} } } } }',
    ].join('\n')

    const renderWithFlag = (flag: boolean, props: Record<string, unknown> = {}) => renderComponent(CustomPluginForm, {
      props: { config: konnectConfig, ...props },
      global: {
        provide: { [FEATURE_FLAGS.KM_3444_GATEWAY_317]: flag },
      },
      router,
    })

    const uploadSchema = async (screen: { getByTestId: (id: string) => Locator }, contents: string): Promise<void> => {
      await uploadFile(screen.getByTestId('custom-plugin-schema-upload'), contents, 'schema.lua')
    }

    it('should show the warning when a streamed schema uses classification', async () => {
      const screen = await renderWithFlag(true)

      await screen.getByTestId('custom-plugin-type-streamed').click()
      await uploadSchema(screen, classificationSchema)

      const alert = screen.getByTestId('custom-plugin-classification-alert')
      await expect.element(alert).toBeVisible()
      await expect.element(alert).toHaveTextContent('classifies fields with the classification attribute')
      await expect.element(alert).toHaveTextContent('will stop receiving configuration updates')
      await expect.element(alert.getByCss('a')).toHaveTextContent('Learn more')
      await expect.element(alert.getByCss('a')).toHaveAttribute('href', 'https://developer.konghq.com/custom-plugins/schema.lua/#data-plane-compatibility')
      await expect.element(screen.getByTestId('custom-plugin-form-submit')).toBeInTheDocument()
    })

    it('should show the warning when a schema uses a string classification tier', async () => {
      const screen = await renderWithFlag(true)

      await screen.getByTestId('custom-plugin-type-installed').click()
      await uploadSchema(screen, 'return { name = "my-plugin", fields = { { secret = { type = "string", classification = "confidential" } } } }')

      await expect.element(screen.getByTestId('custom-plugin-classification-alert')).toBeVisible()
    })

    it('should not show the warning when classification only appears in a comment', async () => {
      const screen = await renderWithFlag(true)

      await screen.getByTestId('custom-plugin-type-streamed').click()
      await uploadSchema(screen, '-- classification = CONFIDENTIAL\nreturn { name = "my-plugin", fields = {} }')

      await expect.element(screen.getByTestId('custom-plugin-schema-upload')).toBeInTheDocument()
      await expect.element(screen.getByTestId('custom-plugin-classification-alert')).not.toBeInTheDocument()
    })

    it('should show the installed warning when an installed schema uses classification', async () => {
      const screen = await renderWithFlag(true)

      await screen.getByTestId('custom-plugin-type-installed').click()
      await uploadSchema(screen, classificationSchema)

      const alert = screen.getByTestId('custom-plugin-classification-alert')
      await expect.element(alert).toBeVisible()
      await expect.element(alert).toHaveTextContent('will fail to start if you install this schema on them')
    })

    it('should show the warning when the Gateway 3.17 flag is off', async () => {
      const screen = await renderWithFlag(false)

      await screen.getByTestId('custom-plugin-type-streamed').click()
      await uploadSchema(screen, classificationSchema)

      await expect.element(screen.getByTestId('custom-plugin-classification-alert')).toBeVisible()
    })

    it('should show the warning when editing a streamed plugin whose schema uses classification', async () => {
      const getInstalledPlugin = await mockRequest({
        method: 'get',
        url: `${konnectBase}/plugin-schemas/my-streamed`,
        status: 404,
        body: { message: 'not found' },
      })
      const getStreamedPlugin = await mockRequest({
        method: 'get',
        url: `${konnectBase}/custom-plugins/my-streamed`,
        status: 200,
        body: { ...streamedPluginResponse, schema: classificationSchema },
      })

      const screen = await renderWithFlag(true, { pluginName: 'my-streamed' })

      await waitForRequests(getInstalledPlugin)
      await waitForRequests(getStreamedPlugin)

      await expect.element(screen.getByTestId('custom-plugin-classification-alert')).toBeVisible()
    })
  })

  describe('unsupportedTypes', () => {
    it('should hide type selection UI when only one supported type remains', async () => {
      const screen = await renderComponent(CustomPluginForm, {
        props: {
          config: konnectConfig,
          unsupportedTypes: ['installed', 'cloned'],
        },
        router,
      })

      // Type selection UI should be hidden when only streamed remains
      await expect.element(screen.getByTestId('custom-plugin-type-installed')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('custom-plugin-type-streamed')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('custom-plugin-type-cloned')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('compare-deployment-options')).not.toBeInTheDocument()

      // Streamed fields should still be shown as the default path
      await expect.element(screen.getByTestId('custom-plugin-schema-upload')).toBeInTheDocument()
      await expect.element(screen.getByTestId('custom-plugin-handler-upload')).toBeInTheDocument()
    })

    it('should show error state when all types are unsupported', async () => {
      const screen = await renderComponent(CustomPluginForm, {
        props: {
          config: konnectConfig,
          unsupportedTypes: ['installed', 'streamed', 'cloned'],
        },
        router,
      })

      // Error state should be visible
      await expect.element(screen.getByTestId('custom-plugin-form-unsupported-types-error')).toBeInTheDocument()

      // Form actions should not be visible
      await expect.element(screen.getByTestId('custom-plugin-form-submit')).not.toBeInTheDocument()
    })

    it('should default to first supported type', async () => {
      const screen = await renderComponent(CustomPluginForm, {
        props: {
          config: konnectConfig,
          unsupportedTypes: ['installed'],
        },
        router,
      })

      // Streamed should be selected by default (first remaining)
      await expect.element(screen.getByTestId('custom-plugin-type-streamed')).toBeInTheDocument()
      // Streamed step 2 fields should show
      await expect.element(screen.getByTestId('custom-plugin-schema-upload')).toBeInTheDocument()
      await expect.element(screen.getByTestId('custom-plugin-handler-upload')).toBeInTheDocument()
    })
  })

  describe('Kong Manager', () => {
    it('should render form with streamed type when installed is unsupported', async () => {
      const screen = await renderComponent(CustomPluginForm, {
        props: {
          config: kongManagerConfig,
          unsupportedTypes: ['installed'],
        },
        router,
      })

      // Only streamed and cloned should be visible
      await expect.element(screen.getByTestId('custom-plugin-type-installed')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('custom-plugin-type-streamed')).toBeInTheDocument()
      await expect.element(screen.getByTestId('custom-plugin-type-cloned')).toBeInTheDocument()
    })

    it('should submit streamed plugin via Kong Manager API', async () => {
      const createStreamedPlugin = await mockRequest({
        method: 'post',
        url: `${kongManagerConfig.apiBaseUrl}/${kongManagerConfig.workspace}/custom-plugins`,
        status: 201,
        body: streamedPluginResponse,
      })

      const screen = await renderComponent(CustomPluginForm, {
        props: {
          config: kongManagerConfig,
          unsupportedTypes: ['installed'],
        },
        router,
      })

      // Select streamed type (should be default)
      await screen.getByTestId('custom-plugin-type-streamed').click()

      // Upload files
      await uploadFile(screen.getByTestId('custom-plugin-schema-upload'), 'return { name = "test", fields = {} }', 'schema.lua')

      await uploadFile(screen.getByTestId('custom-plugin-handler-upload'), 'local M = {}\nreturn M', 'handler.lua')

      await screen.getByTestId('custom-plugin-name').fill('km-streamed')

      await screen.getByTestId('custom-plugin-form-submit').click()

      await waitForRequests(createStreamedPlugin)
      expect((createStreamedPlugin[0].body as any).name).toBe('km-streamed')
    })
  })

  describe('Compare Table', () => {
    it('should toggle compare deployment options collapse', async () => {
      const screen = await renderComponent(CustomPluginForm, {
        props: {
          config: konnectConfig,
        },
        router,
      })

      const compare = screen.getByTestId('compare-deployment-options')

      // Compare table should be collapsed by default
      await expect.element(compare.getByTestId('collapse-hidden-content')).not.toBeVisible()

      // Click to expand
      await compare.getByTestId('collapse-trigger-content').click()

      // Table should now be visible
      await expect.element(compare.getByTestId('collapse-hidden-content')).toBeVisible()
    })

    it('should only show columns for supported types', async () => {
      const screen = await renderComponent(CustomPluginForm, {
        props: {
          config: konnectConfig,
          unsupportedTypes: ['cloned'],
        },
        router,
      })

      const compare = screen.getByTestId('compare-deployment-options')

      // Expand compare table
      await compare.getByTestId('collapse-trigger-content').click()

      // Table should not have cloned column header
      const hiddenContent = compare.getByTestId('collapse-hidden-content')
      await expect.element(hiddenContent).toBeVisible()
      await expect.poll(() => hiddenContent.getByCss('table thead th').elements()).toHaveLength(3) // empty header + installed + streamed
    })
  })

  describe('Cancel Action', () => {
    it('should navigate to cancel route when cancel is clicked', async () => {
      const screen = await renderComponent(CustomPluginForm, {
        props: {
          config: konnectConfig,
        },
        router,
      })

      await screen.getByTestId('custom-plugin-form-cancel').click()

      // Should navigate to home route
      await expect.poll(() => router.currentRoute.value.fullPath).toBe('/')
    })
  })
})
