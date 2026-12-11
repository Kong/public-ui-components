import { describe, expect, it, beforeEach } from 'vitest'
import { page } from 'vitest/browser'
import { mockRequest, renderComponent, waitForRequests } from '@test-utils/browser'
import PluginCatalog from './PluginCatalog.vue'
import { PluginGroupArraySortedAlphabetically, type KonnectPluginSelectConfig, type PluginCatalogFilterGroup } from '../types'
import { PluginGroup } from '@kong-ui-public/entities-plugins-metadata'
import { FEATURE_FLAGS } from '../constants'
import {
  konnectAvailablePlugins,
  konnectClonedCustomPlugins,
  konnectStreamingCustomPlugins,
} from '../../fixtures/mockData'
import { createMemoryHistory, createRouter } from 'vue-router'
import { defineComponent, h, ref } from 'vue'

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

describe('<PluginCatalog />', () => {
  let router: ReturnType<typeof createRouter>

  const availablePluginsUrl = `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/v1/available-plugins`
  // Match regardless of pagination query (e.g. `?size=1000`) appended by `fetchAllPages`.
  const customPluginsUrl = `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/custom-plugins`
  const clonedPluginsUrl = `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/cloned-plugins`

  const interceptKonnect = async () => {
    const getAvailablePlugins = await mockRequest({
      method: 'get',
      url: availablePluginsUrl,
      status: 200,
      body: konnectAvailablePlugins,
    })

    const getStreamingCustomPlugins = await mockRequest({
      method: 'get',
      url: customPluginsUrl,
      status: 200,
      body: konnectStreamingCustomPlugins,
    })

    return { getAvailablePlugins, getStreamingCustomPlugins }
  }

  const interceptClonedPlugins = (status = 200) => mockRequest({
    method: 'get',
    url: clonedPluginsUrl,
    status,
    body: status === 200 ? konnectClonedCustomPlugins : { message: 'Unable to load cloned plugins' },
  })

  beforeEach(async () => {
    await page.viewport(1024, 576)
    router = createRouter({
      routes: [
        { path: '/', name: 'list-plugin', component: { template: '<div>ListPage</div>' } },
        { path: '/create-plugin', name: 'create-plugin', component: { template: '<div>CreatePlugin</div>' } },
        { path: '/create-custom-plugin', name: 'create-custom-plugin', component: { template: '<div>CreateCustomPlugin</div>' } },
        { path: '/edit-custom-plugin', name: 'edit-custom-plugin', component: { template: '<div>EditCustomPlugin</div>' } },
      ],
      history: createMemoryHistory(),
    })
  })

  it('should render plugin filter, groups and plugins', async () => {
    const { getAvailablePlugins } = await interceptKonnect()

    const screen = await renderComponent(PluginCatalog, {
      props: {
        config: baseConfigKonnect,
        customPluginSupport: 'schema',
      },
      router,
    })
    await waitForRequests(getAvailablePlugins)
    await expect.element(screen.getByTestId('plugin-catalog')).toBeInTheDocument()
    await expect.element(screen.getByTestId('plugin-filter')).toBeInTheDocument()

    for (const group of PluginGroupArraySortedAlphabetically) {
      await expect.element(screen.getByTestId(`plugin-filter-item-${group}`)).toBeInTheDocument()
    }
  })

  it('should show featured plugins', async () => {
    const { getAvailablePlugins } = await interceptKonnect()

    const screen = await renderComponent(PluginCatalog, {
      props: {
        config: baseConfigKonnect,
        highlightedPluginIds: ['basic-auth'],
      },
    })

    await waitForRequests(getAvailablePlugins)

    // featured group should be visible
    await expect.element(screen.getByTestId('plugin-group-Featured')).toBeVisible()
  })


  it('should render show-all card correctly', async () => {
    const { getAvailablePlugins } = await interceptKonnect()

    const screen = await renderComponent(PluginCatalog, {
      props: {
        config: baseConfigKonnect,
        highlightedPluginIds: ['basic-auth'],
      },
    })

    await waitForRequests(getAvailablePlugins)

    const group = screen.getByTestId('plugin-group-Authentication')
    await expect.element(group).toBeInTheDocument()
    await expect.element(group.getByText(/show all/i)).toBeInTheDocument()
    await group.getByText(/show all/i).click()
    await expect.element(group.getByText(/show all/i)).not.toBeInTheDocument()
  })

  it('should allow filtering of plugins', async () => {
    const { getAvailablePlugins } = await interceptKonnect()

    const screen = await renderComponent(PluginCatalog, {
      props: {
        config: baseConfigKonnect,
        customPluginSupport: 'schema',
      },
      router,
    })
    await waitForRequests(getAvailablePlugins)
    // check Traffic Control filter and Security filter
    await screen.getByTestId(`plugin-filter-checkbox-${PluginGroup.TRAFFIC_CONTROL}`).click()
    await screen.getByTestId(`plugin-filter-checkbox-${PluginGroup.SECURITY}`).click()
    await expect.element(screen.getByTestId(`plugin-group-${PluginGroup.TRAFFIC_CONTROL}`)).toBeInTheDocument()
    await expect.element(screen.getByTestId(`plugin-group-${PluginGroup.SECURITY}`)).toBeInTheDocument()
    await expect.element(screen.getByTestId(`plugin-group-${PluginGroup.AUTHENTICATION}`)).not.toBeInTheDocument()

    // uncheck Traffic Control filter and Security filter
    await screen.getByTestId(`plugin-filter-checkbox-${PluginGroup.TRAFFIC_CONTROL}`).click()
    await screen.getByTestId(`plugin-filter-checkbox-${PluginGroup.SECURITY}`).click()
    await expect.element(screen.getByTestId(`plugin-group-${PluginGroup.AUTHENTICATION}`)).toBeInTheDocument()

    // type in search box
    await screen.getByTestId('plugins-filter-input').fill('jwt')
    await expect.element(screen.getByTestId('jwt-card')).toBeVisible()
    await expect.poll(() => screen.getByTestId('plugin-catalog-card-wrapper').elements()).toHaveLength(2)

    // no search results in AI group
    await screen.getByTestId('plugin-filter-checkbox-AI').click()
    await expect.poll(() => screen.getByTestId('plugin-catalog-card-wrapper').elements()).toHaveLength(0)
    await expect.element(screen.getByTestId('plugins-empty-state')).toHaveTextContent(/No results/i)

  })

  it('should open with the groups and search passed through v-model', async () => {
    const { getAvailablePlugins } = await interceptKonnect()

    const screen = await renderComponent(PluginCatalog, {
      props: {
        config: baseConfigKonnect,
        customPluginSupport: 'schema',
        groups: [PluginGroup.SECURITY, PluginGroup.AUTHENTICATION],
        search: 'jwt',
      },
      router,
    })
    await waitForRequests(getAvailablePlugins)

    await expect.element(screen.getByTestId(`plugin-filter-checkbox-${PluginGroup.AUTHENTICATION}`)).toBeChecked()
    await expect.element(screen.getByTestId(`plugin-filter-checkbox-${PluginGroup.SECURITY}`)).toBeChecked()
    await expect.element(screen.getByTestId(`plugin-filter-checkbox-${PluginGroup.TRAFFIC_CONTROL}`)).not.toBeChecked()
    await expect.element(screen.getByTestId('plugins-filter-input')).toHaveValue('jwt')
    await expect.element(screen.getByTestId('jwt-card')).toBeVisible()
    await expect.element(screen.getByTestId('clear-filter-selection')).toBeEnabled()
  })

  it('should keep a bound v-model in sync and ignore unknown groups', async () => {
    const { getAvailablePlugins } = await interceptKonnect()
    const groups = ref<PluginCatalogFilterGroup[]>([PluginGroup.TRAFFIC_CONTROL, 'Not a group' as PluginCatalogFilterGroup])
    const search = ref('')
    const Host = defineComponent(() => () => h(PluginCatalog, {
      config: baseConfigKonnect,
      customPluginSupport: 'schema',
      groups: groups.value,
      'onUpdate:groups': (value: PluginCatalogFilterGroup[]) => {
        groups.value = value
      },
      search: search.value,
      'onUpdate:search': (value: string) => {
        search.value = value
      },
    }))

    const screen = await renderComponent(Host, { router })
    await waitForRequests(getAvailablePlugins)

    await expect.element(screen.getByTestId(`plugin-group-${PluginGroup.TRAFFIC_CONTROL}`)).toBeInTheDocument()
    await expect.element(screen.getByTestId(`plugin-group-${PluginGroup.AUTHENTICATION}`)).not.toBeInTheDocument()

    await screen.getByTestId(`plugin-filter-checkbox-${PluginGroup.SECURITY}`).click()
    await expect.poll(() => groups.value).toEqual([PluginGroup.TRAFFIC_CONTROL, 'Not a group', PluginGroup.SECURITY])
    await expect.element(screen.getByTestId(`plugin-group-${PluginGroup.SECURITY}`)).toBeInTheDocument()

    await screen.getByTestId('clear-filter-selection').click()
    await expect.poll(() => groups.value).toEqual([])
    await expect.element(screen.getByTestId(`plugin-group-${PluginGroup.AUTHENTICATION}`)).toBeInTheDocument()

    await screen.getByTestId('plugins-filter-input').fill('rate')
    await expect.poll(() => search.value).toBe('rate')
  })

  it('should correctly hide ignored plugins', async () => {
    const ignoredPlugins = ['basic-auth']

    const { getAvailablePlugins } = await interceptKonnect()

    const screen = await renderComponent(PluginCatalog, {
      props: {
        config: baseConfigKonnect,
        ignoredPlugins,
      },
      router,
    })

    await waitForRequests(getAvailablePlugins)

    await expect.element(screen.getByTestId('plugin-catalog')).toBeVisible()

    for (const pluginName of ignoredPlugins) {
      // search for the plugin so it would surface out of its (collapsed) group if it were listed
      await screen.getByTestId('plugins-filter-input').clear()
      await screen.getByTestId('plugins-filter-input').fill(pluginName)
      await expect.element(screen.getByTestId(`${pluginName}-card`)).not.toBeInTheDocument()
    }
  })

  it('should handle error state - available plugins failed to load', async () => {
    const getPluginsError = await mockRequest({
      method: 'get',
      url: availablePluginsUrl,
      status: 500,
      body: {},
    })

    const screen = await renderComponent(PluginCatalog, {
      props: {
        config: baseConfigKonnect,
        customPluginSupport: 'schema',
      },
      router,
    })
    await waitForRequests(getPluginsError)
    await expect.element(screen.getByTestId('kui-icon-wrapper-warning-icon')).toBeInTheDocument()
  })

  it('should handle empty state - invalid plugin id', async () => {
    const { getAvailablePlugins } = await interceptKonnect()

    const screen = await renderComponent(PluginCatalog, {
      props: {
        config: baseConfigKonnect,
        customPluginSupport: 'schema',
      },
      router,
    })
    await waitForRequests(getAvailablePlugins)
    await screen.getByTestId('plugins-filter-input').fill('non-existent-plugin')
    await expect.element(screen.getByTestId('plugin-catalog')).toHaveTextContent(/no plugins found|empty|no results/i)
  })

  it('should render disabled plugin card', async () => {
    const { getAvailablePlugins } = await interceptKonnect()
    const screen = await renderComponent(PluginCatalog, {
      props: {
        config: baseConfigKonnect,
        disabledPlugins: { 'acl': 'ACL is not supported for this entity type' },
      },
      router,
    })

    await waitForRequests(getAvailablePlugins)
    await expect.element(screen.getByTestId('acl-card')).toHaveClass('disabled')
  })

  it('should show only scope-matching featured plugins when entityType is consumers', async () => {
    const { getAvailablePlugins } = await interceptKonnect()

    const screen = await renderComponent(PluginCatalog, {
      props: {
        config: {
          ...baseConfigKonnect,
          entityType: 'consumers',
          entityId: 'consumer-123',
        },
        // mix of consumer-scoped and non-consumer-scoped plugins
        highlightedPluginIds: ['datakit', 'key-auth', 'openid-connect', 'cors', 'rate-limiting-advanced', 'request-transformer'],
      },
      router,
    })

    await waitForRequests(getAvailablePlugins)

    // Featured group should exist with in-scope plugins
    await expect.element(screen.getByTestId('plugin-group-Featured')).toBeVisible()
    await expect.element(screen.getByTestId('rate-limiting-advanced-card').first()).toBeInTheDocument()
    await expect.element(screen.getByTestId('request-transformer-card').first()).toBeInTheDocument()
    // out-of-scope plugins should not appear in Featured
    await expect.element(screen.getByTestId('plugin-group-Featured').getByTestId('key-auth-card')).not.toBeInTheDocument()
  })

  it('should exclude featured group entirely when all highlighted plugins are out of scope', async () => {
    const { getAvailablePlugins } = await interceptKonnect()

    const screen = await renderComponent(PluginCatalog, {
      props: {
        config: {
          ...baseConfigKonnect,
          entityType: 'consumers',
          entityId: 'consumer-123',
        },
        // none of these have CONSUMER scope
        highlightedPluginIds: ['key-auth', 'openid-connect', 'cors'],
      },
      router,
    })

    await waitForRequests(getAvailablePlugins)

    await expect.element(screen.getByTestId('plugin-group-Featured')).not.toBeInTheDocument()
  })

  it('should clear selected filters when clear selection clicked', async () => {
    const { getAvailablePlugins } = await interceptKonnect()

    const screen = await renderComponent(PluginCatalog, {
      props: {
        config: baseConfigKonnect,
        customPluginSupport: 'schema',
      },
      router,
    })

    await waitForRequests(getAvailablePlugins)

    // button disabled when nothing selected
    await expect.element(screen.getByTestId('clear-filter-selection')).toBeDisabled()

    // select a group filter
    await screen.getByTestId(`plugin-filter-checkbox-${PluginGroup.TRAFFIC_CONTROL}`).click()

    // clear selection should now be enabled and clear the checkbox
    await expect.element(screen.getByTestId('clear-filter-selection')).toBeEnabled()
    await screen.getByTestId('clear-filter-selection').click()
    await expect.element(screen.getByTestId(`plugin-filter-checkbox-${PluginGroup.TRAFFIC_CONTROL}`)).not.toBeChecked()
    await expect.element(screen.getByTestId('clear-filter-selection')).toBeDisabled()
  })

  it('should render installed, streamed, and cloned custom plugins in the Custom Plugins group', async () => {
    const { getAvailablePlugins, getStreamingCustomPlugins } = await interceptKonnect()
    const getClonedPlugins = await interceptClonedPlugins()

    const screen = await renderComponent(PluginCatalog, {
      props: {
        config: baseConfigKonnect,
        customPluginSupport: ['schema', 'streaming', 'cloned'],
      },
      global: {
        provide: {
          [FEATURE_FLAGS.KM_2485_CLONED_PLUGINS]: true,
        },
      },
      router,
    })

    await waitForRequests(getAvailablePlugins)
    await waitForRequests(getStreamingCustomPlugins)
    await waitForRequests(getClonedPlugins)

    const group = screen.getByTestId(`plugin-group-${PluginGroup.CUSTOM_PLUGINS}`)
    await expect.element(group.getByTestId('moesif-card')).toBeVisible()
    await expect.element(group.getByTestId('moesif-card')).toHaveTextContent('Installed custom')
    await expect.element(group.getByTestId('plugin-1-card')).toBeVisible()
    await expect.element(group.getByTestId('plugin-1-card')).toHaveTextContent('Streamed custom')
    await expect.element(group.getByTestId('rate-limiting-clone-card')).toBeVisible()
    await expect.element(group.getByTestId('rate-limiting-clone-card')).toHaveTextContent('Cloned from rate-limiting')
  })

  it('should not request or render cloned plugins when the cloned plugin feature flag is disabled', async () => {
    const { getAvailablePlugins, getStreamingCustomPlugins } = await interceptKonnect()
    const getClonedPlugins = await interceptClonedPlugins()

    const screen = await renderComponent(PluginCatalog, {
      props: {
        config: baseConfigKonnect,
        customPluginSupport: ['schema', 'streaming', 'cloned'],
      },
      router,
    })

    await waitForRequests(getAvailablePlugins)
    await waitForRequests(getStreamingCustomPlugins)
    expect(getClonedPlugins).toHaveLength(0)
    await expect.element(screen.getByTestId('rate-limiting-clone-card')).not.toBeInTheDocument()
  })

  it('should hide custom plugin actions when edit and delete permissions are denied', async () => {
    const { getAvailablePlugins, getStreamingCustomPlugins } = await interceptKonnect()

    const screen = await renderComponent(PluginCatalog, {
      props: {
        config: baseConfigKonnect,
        customPluginSupport: 'streaming',
        canEditCustomPlugin: () => false,
        canDeleteCustomPlugin: () => false,
      },
      router,
    })

    await waitForRequests(getAvailablePlugins)
    await waitForRequests(getStreamingCustomPlugins)
    await expect.element(screen.getByTestId('plugin-1-card')).toBeVisible()
    await expect.element(screen.getByTestId('custom-plugin-actions')).not.toBeInTheDocument()
  })

  it('should reload custom plugins after deleting a custom plugin', async () => {
    const { getAvailablePlugins } = await interceptKonnect()
    let deleteRequestCompleted = false

    const getStreamingCustomPlugins = await mockRequest({
      method: 'get',
      url: customPluginsUrl,
      status: 200,
      body: () => (deleteRequestCompleted ? { data: [] } : konnectStreamingCustomPlugins),
    })

    const deleteStreamingCustomPlugin = await mockRequest({
      method: 'delete',
      url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/custom-plugins/plugin-1`,
      status: 204,
      delay: 1000,
      // evaluated once the delay has passed, right before the response is sent
      body: () => {
        deleteRequestCompleted = true
        return null
      },
    })

    const screen = await renderComponent(PluginCatalog, {
      props: {
        config: baseConfigKonnect,
        customPluginSupport: 'streaming',
        canEditCustomPlugin: () => false,
        canDeleteCustomPlugin: () => true,
      },
      router,
    })

    await waitForRequests(getAvailablePlugins)
    await waitForRequests(getStreamingCustomPlugins)
    await expect.element(screen.getByTestId('plugin-1-card')).toBeVisible()
    await screen.getByTestId('plugin-1-card').getByTestId('overflow-actions-button').click()
    await screen.getByTestId('delete-plugin-schema').and(screen.getByCss(':visible')).click()
    const modal = screen.getByTestId('delete-custom-plugin-schema-modal')
    await modal.getByCss('input').fill('plugin-1')
    await modal.getByTestId('modal-action-button').click()

    await expect.element(screen.getByTestId('plugin-1-card')).toBeVisible()
    expect(deleteRequestCompleted).toBe(false)
    await waitForRequests(deleteStreamingCustomPlugin)
    await expect.poll(() => getStreamingCustomPlugins).toHaveLength(2)
    await expect.element(screen.getByTestId('plugin-1-card')).not.toBeInTheDocument()
  })

  it('should keep a custom plugin visible if delete fails', async () => {
    const { getAvailablePlugins, getStreamingCustomPlugins } = await interceptKonnect()

    const deleteStreamingCustomPlugin = await mockRequest({
      method: 'delete',
      url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/custom-plugins/plugin-1`,
      status: 500,
      body: { message: 'delete failed' },
      delay: 1000,
    })

    const screen = await renderComponent(PluginCatalog, {
      props: {
        config: baseConfigKonnect,
        customPluginSupport: 'streaming',
        canEditCustomPlugin: () => false,
        canDeleteCustomPlugin: () => true,
      },
      router,
    })

    await waitForRequests(getAvailablePlugins)
    await waitForRequests(getStreamingCustomPlugins)
    await expect.element(screen.getByTestId('plugin-1-card')).toBeVisible()
    await screen.getByTestId('plugin-1-card').getByTestId('overflow-actions-button').click()
    await screen.getByTestId('delete-plugin-schema').and(screen.getByCss(':visible')).click()
    const modal = screen.getByTestId('delete-custom-plugin-schema-modal')
    await modal.getByCss('input').fill('plugin-1')
    await modal.getByTestId('modal-action-button').click()

    await expect.element(screen.getByTestId('plugin-1-card')).toBeVisible()
    await waitForRequests(deleteStreamingCustomPlugin)
    await expect.element(screen.getByTestId('plugin-1-card')).toBeVisible()
    expect(getStreamingCustomPlugins).toHaveLength(1)
  })

  it('should keep bundled plugins visible and show a warning when a custom plugin list fails', async () => {
    const { getAvailablePlugins } = await interceptKonnect()

    const getStreamingCustomPluginsError = await mockRequest({
      method: 'get',
      url: customPluginsUrl,
      status: 500,
      body: { message: 'Unable to load streamed plugins' },
    })

    const screen = await renderComponent(PluginCatalog, {
      props: {
        config: baseConfigKonnect,
        customPluginSupport: 'streaming',
      },
      router,
    })

    await waitForRequests(getAvailablePlugins)
    await waitForRequests(getStreamingCustomPluginsError)
    await expect.element(screen.getByTestId('basic-auth-card')).toBeVisible()
    await expect.element(screen.getByText('Unable to load streamed plugins')).toBeVisible()
  })
})
