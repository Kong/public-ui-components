import { PluginGroupArray, PluginGroup, type KongManagerPluginSelectConfig, type KonnectPluginSelectConfig } from '../types'
import {
  kmAvailablePlugins,
  konnectAvailablePlugins,
  firstShownPlugin,
  firstShownCustomPlugin,
  kongPluginNames,
  customPluginNames,
  konnectStreamingCustomPlugins,
} from '../../fixtures/mockData'
import { createMemoryHistory, createRouter } from 'vue-router'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { page } from 'vitest/browser'
import { mockRequest, renderComponent, waitForRequests } from '@test-utils/browser'
import type { Router } from 'vue-router'
import PluginSelect from './PluginSelect.vue'

const baseConfigKonnect: KonnectPluginSelectConfig = {
  app: 'konnect',
  apiBaseUrl: '/us/kong-api',
  controlPlaneId: 'abc-123-i-love-cats',
  getCreateRoute: (plugin: string) => ({
    name: 'create-plugin',
    params: {
      control_plane_id: 'abc-123-i-love-cats',
      plugin,
    },
  }),
  // custom plugins
  createCustomRoute: { name: 'create-custom-plugin' },
  getCustomEditRoute: (plugin: string, type: 'schema' | 'streaming' | 'cloned') => ({
    name: 'edit-custom-plugin',
    params: {
      control_plane_id: 'abc-123-i-love-cats',
      plugin,
      customPluginType: type,
    },
  }),
}

const baseConfigKM: KongManagerPluginSelectConfig = {
  app: 'kongManager',
  workspace: 'default',
  apiBaseUrl: '/kong-manager',
  getCreateRoute: (plugin: string) => ({
    name: 'create-plugin',
    params: {
      plugin,
    },
  }),
}

// filter out these 3 groups because we currently don't have
// any plugins for 'Deployment' and 'WebSocket Plugins'.
// Custom plugins are not shown with `kmAvailablePlugins` in Kong Manager
// and displayed separately in Konnect.
const PLUGIN_GROUPS_IN_USE = PluginGroupArray.filter((group: string) => {
  if (group === PluginGroup.CUSTOM_PLUGINS || group === PluginGroup.DEPLOYMENT ||
    group === PluginGroup.WEBSOCKET) {
    return false
  }

  return true
})

describe('<PluginSelect />', () => {
  beforeEach(async () => {
    await page.viewport(1024, 576)
  })

  describe('Kong Manager', () => {
    const interceptKM = (params?: {
      mockData?: object
    }) => mockRequest({
      method: 'get',
      url: `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/kong`,
      status: 200,
      body: params?.mockData ?? kmAvailablePlugins,
    })

    it('should show the select page', async () => {
      const getAvailablePlugins = await interceptKM()

      const screen = await renderComponent(PluginSelect, {
        props: {
          config: baseConfigKM,
        },
      })

      await waitForRequests(getAvailablePlugins)

      await expect.element(screen.getByCss('.kong-ui-entities-plugin-select-form')).toBeVisible()
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-select-form .plugins-results-container')).toBeVisible()
      await expect.element(screen.getByCss('.plugins-filter-input-container')).toBeVisible()
      await expect.element(screen.getByCss('.plugin-select-grid')).toBeVisible()
      await expect.element(screen.getByTestId(`${firstShownPlugin}-card`)).toBeVisible()

      // plugin group collapses show
      for (const pluginGroup of PLUGIN_GROUPS_IN_USE) {
        await expect.element(screen.getByCss('[data-testid="collapse-title"]').filter({ hasText: pluginGroup }).first()).toBeInTheDocument()
      }
      // renders all plugins
      for (const pluginName in kmAvailablePlugins.plugins.available_on_server) {
        await expect.element(screen.getByTestId(`${pluginName}-card`)).toBeInTheDocument()
      }
    })

    it('should show highlighted plugins', async () => {
      const getAvailablePlugins = await interceptKM()

      const screen = await renderComponent(PluginSelect, {
        props: {
          config: baseConfigKM,
          highlightedPluginIds: ['basic-auth'],
        },
      })

      await waitForRequests(getAvailablePlugins)

      const highlightedPlugins = screen.getByTestId('Highlighted plugins-collapse')
      await expect.element(highlightedPlugins).toBeVisible()

      await expect.element(highlightedPlugins.getByTestId('collapse-trigger-content')).not.toBeInTheDocument()
      await expect.element(highlightedPlugins.getByTestId('basic-auth-card')).toBeVisible()

      // highlighted plugins should be hidden
      await screen.getByTestId('plugins-filter').fill('gnok')
      await expect.element(highlightedPlugins).not.toBeInTheDocument()
    })

    it('should show highlighted plugins and collapse trigger', async () => {
      const getAvailablePlugins = await interceptKM()

      const highlightedPluginIds = ['basic-auth', 'hmac-auth', 'ip-restriction', 'rate-limiting', 'syslog']

      const screen = await renderComponent(PluginSelect, {
        props: {
          config: baseConfigKM,
          highlightedPluginIds,
        },
      })

      await waitForRequests(getAvailablePlugins)

      const highlightedPlugins = screen.getByTestId('Highlighted plugins-collapse')
      await expect.element(highlightedPlugins).toBeVisible()

      await expect.element(highlightedPlugins.getByTestId('collapse-trigger-content')).toBeVisible()
      await expect.element(highlightedPlugins.getByTestId('collapse-trigger-content')).toHaveTextContent('View less')

      for (const pluginId of highlightedPluginIds) {
        await expect.element(highlightedPlugins.getByTestId(`${pluginId}-card`)).toBeVisible()
      }

      await highlightedPlugins.getByTestId('collapse-trigger-content').click()
      await expect.element(highlightedPlugins.getByTestId('collapse-trigger-content')).toBeVisible()
      await expect.element(highlightedPlugins.getByTestId('collapse-trigger-content')).toHaveTextContent('View more')

      // highlighted plugins should be hidden
      await screen.getByTestId('plugins-filter').fill('gnok')
      await expect.element(highlightedPlugins).not.toBeInTheDocument()
    })

    it('should correctly render disabled plugins', async () => {
      const disabledPlugins = { 'basic-auth': 'This plugin is disabled' }

      const getAvailablePlugins = await interceptKM()

      const screen = await renderComponent(PluginSelect, {
        props: {
          config: baseConfigKM,
          disabledPlugins,
        },
      })

      await waitForRequests(getAvailablePlugins)

      await expect.element(screen.getByCss('.kong-ui-entities-plugin-select-form')).toBeVisible()
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-select-form .plugins-results-container')).toBeVisible()

      for (const key in disabledPlugins) {
        await expect.element(screen.getByCss(`.plugin-select-card.disabled[data-testid="${key}-card"]`)).toBeVisible()
      }
    })

    it('should correctly hide ignored plugins', async () => {
      const ignoredPlugins = ['basic-auth']

      const getAvailablePlugins = await interceptKM()

      const screen = await renderComponent(PluginSelect, {
        props: {
          config: baseConfigKM,
          ignoredPlugins,
        },
      })

      await waitForRequests(getAvailablePlugins)

      await expect.element(screen.getByCss('.kong-ui-entities-plugin-select-form')).toBeVisible()
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-select-form .plugins-results-container')).toBeVisible()

      for (const pluginName of ignoredPlugins) {
        await expect.element(screen.getByTestId(`${pluginName}-card`)).not.toBeInTheDocument()
      }
    })

    it('should correctly render custom plugins', async () => {
      const getAvailablePlugins = await interceptKM({
        mockData: {
          plugins: {
            enabled_in_cluster: [],
            available_on_server: {
              ...kmAvailablePlugins.plugins.available_on_server,
              'custom-plugin-a': {},
              'custom-plugin-b': {},
            },
          },
        },
      })

      const screen = await renderComponent(PluginSelect, {
        props: {
          config: baseConfigKM,
        },
      })

      await waitForRequests(getAvailablePlugins)

      await expect.element(screen.getByCss('.kong-ui-entities-plugin-select-form')).toBeVisible()
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-select-form .plugins-results-container')).toBeVisible()

      await expect.element(screen.getByCss('.plugin-select-card[data-testid="custom-plugin-a-card"]')).toBeVisible()
      await expect.element(screen.getByCss('.plugin-select-card[data-testid="custom-plugin-b-card"]')).toBeVisible()
    })

    it('should allow filtering of plugins', async () => {
      const getAvailablePlugins = await interceptKM()

      const screen = await renderComponent(PluginSelect, {
        props: {
          config: baseConfigKM,
        },
      })

      await waitForRequests(getAvailablePlugins)

      await expect.element(screen.getByCss('.kong-ui-entities-plugin-select-form')).toBeVisible()
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-select-form .plugins-results-container')).toBeVisible()

      // search
      await expect.element(screen.getByTestId('plugins-filter')).toBeVisible()
      await screen.getByTestId('plugins-filter').fill(firstShownPlugin)

      await expect.element(screen.getByTestId(`${firstShownPlugin}-card`)).toBeVisible()
      await expect.poll(() => screen.getByCss('.plugin-select-card').elements()).toHaveLength(1)
    })

    it('should handle error state - available plugins failed to load', async () => {
      const getAvailablePlugins2 = await mockRequest({
        method: 'get',
        url: `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/kong`,
        status: 500,
        body: {},
      })

      const screen = await renderComponent(PluginSelect, {
        props: {
          config: baseConfigKM,
        },
      })

      await waitForRequests(getAvailablePlugins2)

      await expect.element(screen.getByCss('.kong-ui-entities-plugin-select-form')).toBeVisible()
      await expect.element(screen.getByTestId('plugins-fetch-error')).toBeVisible()
    })

    it('should handle empty state - invalid plugin name', async () => {
      const getAvailablePlugins = await interceptKM()

      const screen = await renderComponent(PluginSelect, {
        props: {
          config: baseConfigKM,
        },
      })

      await waitForRequests(getAvailablePlugins)

      await expect.element(screen.getByCss('.kong-ui-entities-plugin-select-form')).toBeVisible()
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-select-form .plugins-results-container')).toBeVisible()

      // search
      await expect.element(screen.getByTestId('plugins-filter')).toBeVisible()
      await screen.getByTestId('plugins-filter').fill('xxxxx')

      await expect.element(screen.getByTestId('plugins-empty-state')).toBeVisible()
    })

    it('click event should be emitted when Plugin was clicked and navigateOnClick is false', async () => {
      const getAvailablePlugins = await interceptKM()
      const onPluginClickedSpy = vi.fn()

      const screen = await renderComponent(PluginSelect, {
        props: {
          config: baseConfigKM,
          onPluginClicked: onPluginClickedSpy,
          navigateOnClick: false,
        },
      })

      await waitForRequests(getAvailablePlugins)

      await expect.element(screen.getByTestId(`${firstShownPlugin}-card`)).toBeVisible()
      await screen.getByTestId(`${firstShownPlugin}-card`).click()

      await expect.poll(() => onPluginClickedSpy).toHaveBeenCalled()
    })
  })

  describe('Konnect', () => {
    // Create a new router instance for each test
    let router: Router
    const interceptKonnect = async () => {
      const getAvailablePlugins = await mockRequest({
        method: 'get',
        url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/v1/available-plugins`,
        status: 200,
        body: konnectAvailablePlugins,
      })

      const getStreamingCustomPlugins = await mockRequest({
        method: 'get',
        // Match regardless of pagination query (e.g. `?size=1000`) appended by `fetchAllPages`.
        url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/custom-plugins`,
        status: 200,
        body: konnectStreamingCustomPlugins,
      })

      return { getAvailablePlugins, getStreamingCustomPlugins }
    }

    beforeEach(() => {
      // Initialize a new router before each test
      router = createRouter({
        routes: [
          { path: '/', name: 'list-plugin', component: { template: '<div>ListPage</div>' } },
        ],
        history: createMemoryHistory(),
      })
    })

    it('should show the select page tabs', async () => {
      const { getAvailablePlugins } = await interceptKonnect()

      const screen = await renderComponent(PluginSelect, {
        props: {
          config: baseConfigKonnect,
          customPluginSupport: 'schema',
        },
        router,
      })

      await waitForRequests(getAvailablePlugins)

      await expect.element(screen.getByCss('.kong-ui-entities-plugin-select-form')).toBeVisible()
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-select-form .plugins-results-container')).toBeVisible()
      await expect.element(screen.getByCss('.plugins-filter-input-container')).toBeVisible()

      // kong plugins
      await expect.element(screen.getByCss('#kong-tab')).toBeVisible()
      await expect.element(screen.getByCss('.plugin-select-grid')).toBeVisible()
      // kong visible / custom not
      await expect.element(screen.getByTestId(`${firstShownPlugin}-card`)).toBeVisible()
      await expect.element(screen.getByTestId(`${firstShownCustomPlugin}-card`)).not.toBeInTheDocument()

      // renders all plugins (kong)
      for (const pluginName of kongPluginNames) {
        await expect.element(screen.getByTestId(`${pluginName}-card`)).toBeInTheDocument()
      }

      // plugin group collapses show
      for (const pluginGroup of PLUGIN_GROUPS_IN_USE) {
        await expect.element(screen.getByCss('[data-testid="collapse-title"]').filter({ hasText: pluginGroup }).first()).toBeInTheDocument()
      }

      // custom plugins
      await expect.element(screen.getByCss('#custom-tab')).toBeVisible()
      await screen.getByCss('#custom-tab').click()
      await expect.element(screen.getByCss('.custom-plugins-grid')).toBeVisible()
      // kong hidden / custom not
      await expect.element(screen.getByTestId(`${firstShownPlugin}-card`)).not.toBeInTheDocument()
      await expect.element(screen.getByTestId(`${firstShownCustomPlugin}-card`)).toBeVisible()

      // renders all plugins (custom)
      for (const pluginName of customPluginNames) {
        await expect.element(screen.getByTestId(`${pluginName}-card`)).toBeInTheDocument()
      }
    })

    it('should hide custom plugins tab', async () => {
      const { getAvailablePlugins } = await interceptKonnect()

      const screen = await renderComponent(PluginSelect, {
        props: {
          config: baseConfigKonnect,
          customPluginSupport: 'none',
        },
        router,
      })

      await waitForRequests(getAvailablePlugins)

      await expect.element(screen.getByCss('#custom-tab')).not.toBeInTheDocument()
    })

    it('should show disabled custom plugins tab', async () => {
      const { getAvailablePlugins } = await interceptKonnect()

      const screen = await renderComponent(PluginSelect, {
        props: {
          config: baseConfigKonnect,
          customPluginSupport: 'disabled',
        },
        router,
      })

      await waitForRequests(getAvailablePlugins)

      // custom plugins
      await expect.element(screen.getByCss('#custom-tab')).toBeVisible()
      await expect.element(screen.getByCss('#custom-tab .disabled')).toBeInTheDocument()
    })

    it('should show highlighted plugins', async () => {
      const { getAvailablePlugins } = await interceptKonnect()

      const screen = await renderComponent(PluginSelect, {
        props: {
          config: baseConfigKonnect,
          highlightedPluginIds: ['basic-auth'],
        },
      })

      await waitForRequests(getAvailablePlugins)

      const highlightedPlugins = screen.getByTestId('Highlighted plugins-collapse')
      await expect.element(highlightedPlugins).toBeVisible()

      await expect.element(highlightedPlugins.getByTestId('collapse-trigger-content')).not.toBeInTheDocument()
      await expect.element(highlightedPlugins.getByTestId('basic-auth-card')).toBeVisible()

      // highlighted plugins should be hidden
      await screen.getByTestId('plugins-filter').fill('gnok')
      await expect.element(highlightedPlugins).not.toBeInTheDocument()
    })

    it('should show highlighted plugins and collapse trigger', async () => {
      const { getAvailablePlugins } = await interceptKonnect()

      const highlightedPluginIds = ['basic-auth', 'hmac-auth', 'ip-restriction', 'rate-limiting', 'syslog']

      const screen = await renderComponent(PluginSelect, {
        props: {
          config: baseConfigKonnect,
          highlightedPluginIds,
        },
      })

      await waitForRequests(getAvailablePlugins)

      const highlightedPlugins = screen.getByTestId('Highlighted plugins-collapse')
      await expect.element(highlightedPlugins).toBeVisible()

      await expect.element(highlightedPlugins.getByTestId('collapse-trigger-content')).toBeVisible()
      await expect.element(highlightedPlugins.getByTestId('collapse-trigger-content')).toHaveTextContent('View less')

      for (const pluginId of highlightedPluginIds) {
        await expect.element(highlightedPlugins.getByTestId(`${pluginId}-card`)).toBeVisible()
      }

      await highlightedPlugins.getByTestId('collapse-trigger-content').click()
      await expect.element(highlightedPlugins.getByTestId('collapse-trigger-content')).toBeVisible()
      await expect.element(highlightedPlugins.getByTestId('collapse-trigger-content')).toHaveTextContent('View more')

      // highlighted plugins should be hidden
      await screen.getByTestId('plugins-filter').fill('gnok')
      await expect.element(highlightedPlugins).not.toBeInTheDocument()
    })

    it('should correctly render disabled plugins', async () => {
      const disabledPlugins = { 'basic-auth': 'This plugin is disabled' }

      const { getAvailablePlugins } = await interceptKonnect()

      const screen = await renderComponent(PluginSelect, {
        props: {
          config: baseConfigKonnect,
          disabledPlugins,
        },
        router,
      })

      await waitForRequests(getAvailablePlugins)

      await expect.element(screen.getByCss('.kong-ui-entities-plugin-select-form')).toBeVisible()
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-select-form .plugins-results-container')).toBeVisible()

      for (const key in disabledPlugins) {
        await expect.element(screen.getByCss(`.plugin-select-card.disabled[data-testid="${key}-card"]`)).toBeVisible()
      }
    })

    it('should correctly render ignored plugins', async () => {
      const ignoredPlugins = ['basic-auth']

      const { getAvailablePlugins } = await interceptKonnect()

      const screen = await renderComponent(PluginSelect, {
        props: {
          config: baseConfigKonnect,
          ignoredPlugins,
        },
        router,
      })

      await waitForRequests(getAvailablePlugins)

      await expect.element(screen.getByCss('.kong-ui-entities-plugin-select-form')).toBeVisible()
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-select-form .plugins-results-container')).toBeVisible()

      for (const pluginName of ignoredPlugins) {
        await expect.element(screen.getByTestId(`${pluginName}-card`)).not.toBeInTheDocument()
      }
    })

    it('should allow filtering of plugins', async () => {
      const { getAvailablePlugins } = await interceptKonnect()

      const screen = await renderComponent(PluginSelect, {
        props: {
          config: baseConfigKonnect,
        },
        router,
      })

      await waitForRequests(getAvailablePlugins)

      await expect.element(screen.getByCss('.kong-ui-entities-plugin-select-form')).toBeVisible()
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-select-form .plugins-results-container')).toBeVisible()

      // search
      await expect.element(screen.getByTestId('plugins-filter')).toBeVisible()
      await screen.getByTestId('plugins-filter').fill(firstShownPlugin)

      await expect.element(screen.getByTestId(`${firstShownPlugin}-card`)).toBeVisible()
      await expect.poll(() => screen.getByCss('.plugin-select-card').elements()).toHaveLength(1)
    })

    it('should handle error state - available plugins failed to load', async () => {
      const getAvailablePlugins = await mockRequest({
        method: 'get',
        url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/v1/available-plugins`,
        status: 500,
        body: {},
      })

      const screen = await renderComponent(PluginSelect, {
        props: {
          config: baseConfigKonnect,
        },
        router,
      })

      await waitForRequests(getAvailablePlugins)

      await expect.element(screen.getByCss('.kong-ui-entities-plugin-select-form')).toBeVisible()
      await expect.element(screen.getByTestId('plugins-fetch-error')).toBeVisible()
    })

    it('should handle empty state - invalid plugin name', async () => {
      const { getAvailablePlugins } = await interceptKonnect()

      const screen = await renderComponent(PluginSelect, {
        props: {
          config: baseConfigKonnect,
        },
        router,
      })

      await waitForRequests(getAvailablePlugins)

      await expect.element(screen.getByCss('.kong-ui-entities-plugin-select-form')).toBeVisible()
      await expect.element(screen.getByCss('.kong-ui-entities-plugin-select-form .plugins-results-container')).toBeVisible()

      // search
      await expect.element(screen.getByTestId('plugins-filter')).toBeVisible()
      await screen.getByTestId('plugins-filter').fill('xxxxx')

      await expect.element(screen.getByTestId('plugins-empty-state')).toBeVisible()
    })

    it('click event should be emitted when Plugin was clicked and navigateOnClick is false', async () => {
      const { getAvailablePlugins } = await interceptKonnect()
      const onPluginClickedSpy = vi.fn()

      const screen = await renderComponent(PluginSelect, {
        props: {
          config: baseConfigKonnect,
          onPluginClicked: onPluginClickedSpy,
          navigateOnClick: false,
        },
        router,
      })

      await waitForRequests(getAvailablePlugins)

      await expect.element(screen.getByTestId(`${firstShownPlugin}-card`)).toBeVisible()
      await screen.getByTestId(`${firstShownPlugin}-card`).click()

      await expect.poll(() => onPluginClickedSpy).toHaveBeenCalled()
    })

    describe('custom plugin actions', () => {
      it('should correctly render custom plugin actions', async () => {
        const { getAvailablePlugins } = await interceptKonnect()

        const screen = await renderComponent(PluginSelect, {
          props: {
            config: baseConfigKonnect,
            customPluginSupport: 'schema',
            canCreateCustomPlugin: () => false,
            canEditCustomPlugin: () => true,
            canDeleteCustomPlugin: () => true,
          },
          router,
        })

        await waitForRequests(getAvailablePlugins)

        // custom plugins
        await expect.element(screen.getByCss('#custom-tab')).toBeVisible()
        await screen.getByCss('#custom-tab').click()
        await expect.element(screen.getByCss('.custom-plugins-grid')).toBeVisible()

        await screen.getByTestId('custom-plugin-actions').nth(0).click()
        await expect.element(screen.getByCss('[data-testid="edit-plugin-schema"]:visible')).toBeVisible()
        await expect.element(screen.getByCss('[data-testid="delete-plugin-schema"]:visible')).toBeVisible()
        // negative test for create
        await expect.element(screen.getByTestId('custom-plugin-create-card')).not.toBeInTheDocument()
      })

      it('should render create card if user has create rights', async () => {
        const { getAvailablePlugins, getStreamingCustomPlugins } = await interceptKonnect()

        const screen = await renderComponent(PluginSelect, {
          props: {
            config: baseConfigKonnect,
            customPluginSupport: 'streaming',
            canCreateCustomPlugin: () => true,
            canEditCustomPlugin: () => false,
            canDeleteCustomPlugin: () => false,
          },
          router,
        })

        await waitForRequests(getAvailablePlugins)
        await waitForRequests(getStreamingCustomPlugins)

        // custom plugins
        await expect.element(screen.getByCss('#custom-tab')).toBeVisible()
        await screen.getByCss('#custom-tab').click()
        await expect.element(screen.getByCss('.custom-plugins-grid')).toBeVisible()

        await expect.element(screen.getByTestId('custom-plugin-create-card')).toBeVisible()
        // negative test for edit and delete
        await expect.element(screen.getByTestId('custom-plugin-actions')).not.toBeInTheDocument()
      })
    })
  })
})
