import { describe, expect, it, vi } from 'vitest'
import { mockRequest, renderComponent, waitForRequests } from '@test-utils/browser'
import schemaCors from '../../fixtures/schemas/cors'
import PluginConfigCard from './PluginConfigCard.vue'
import type { KongManagerPluginEntityConfig, KonnectPluginEntityConfig } from '../types'

const pluginId = '0132e113-3d1a-413b-8d15-e62cbe2cf106'
const pluginType = 'cors'

// One id per scope so each row's link/subtitle can be asserted independently.
const scopedIds = {
  service: 'a2b3c4d5-0000-0000-0000-000000000001',
  route: 'a2b3c4d5-0000-0000-0000-000000000002',
  consumer: 'a2b3c4d5-0000-0000-0000-000000000003',
  consumer_group: 'a2b3c4d5-0000-0000-0000-000000000004',
}

const scopedNames = {
  service: 'my-service',
  route: 'my-route',
  consumer: 'my-consumer',
  consumer_group: 'my-consumer-group',
}

const pluginRecord = {
  config: { origins: null },
  created_at: 1680888086,
  enabled: true,
  id: pluginId,
  instance_name: 'my_instance',
  name: pluginType,
  protocols: ['http', 'https'],
  updated_at: 1701713573,
  consumer: { id: scopedIds.consumer },
  consumer_group: { id: scopedIds.consumer_group },
  route: { id: scopedIds.route },
  service: { id: scopedIds.service },
}

const viewRoutes = {
  getServiceViewRoute: (id: string) => ({ name: 'view-service', params: { id } }),
  getRouteViewRoute: (id: string) => ({ name: 'view-route', params: { id } }),
  getConsumerViewRoute: (id: string) => ({ name: 'view-consumer', params: { id } }),
  getConsumerGroupViewRoute: (id: string) => ({ name: 'view-consumer_group', params: { id } }),
}

const baseConfigKonnect: KonnectPluginEntityConfig = {
  app: 'konnect',
  apiBaseUrl: '/us/kong-api',
  controlPlaneId: 'f0acb165-ff05-4788-aa06-6909b8d1694e',
  entityId: pluginId,
  pluginType,
  ...viewRoutes,
}

const baseConfigKM: KongManagerPluginEntityConfig = {
  app: 'kongManager',
  workspace: 'default',
  apiBaseUrl: '/kong-manager',
  entityId: pluginId,
  pluginType,
  ...viewRoutes,
}

describe('<PluginConfigCard />', () => {
  describe('Konnect', () => {
    const konnectBase = `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities`

    const interceptSchema = () => mockRequest({
      method: 'get',
      url: `${konnectBase}/schemas/plugins/${pluginType}`,
      status: 200,
      body: schemaCors,
    })

    const interceptPlugin = () => mockRequest({
      method: 'get',
      url: `${konnectBase}/plugins/${pluginId}*`,
      status: 200,
      body: pluginRecord,
    })

    /** Each scoped entity's own lookup, so a missing name can be simulated per scope. */
    const interceptScopedEntities = async (overrides: Record<string, any> = {}) => {
      const getService = await mockRequest({
        method: 'get',
        url: `${konnectBase}/services/${scopedIds.service}`,
        status: 200,
        body: { id: scopedIds.service, name: scopedNames.service, ...overrides.service },
      })
      const getRoute = await mockRequest({
        method: 'get',
        url: `${konnectBase}/routes/${scopedIds.route}`,
        status: 200,
        body: { id: scopedIds.route, name: scopedNames.route, ...overrides.route },
      })
      const getConsumer = await mockRequest({
        method: 'get',
        url: `${konnectBase}/consumers/${scopedIds.consumer}`,
        status: 200,
        body: { id: scopedIds.consumer, username: scopedNames.consumer, ...overrides.consumer },
      })
      const getConsumerGroup = await mockRequest({
        method: 'get',
        url: `${konnectBase}/consumer_groups/${scopedIds.consumer_group}`,
        status: 200,
        body: { id: scopedIds.consumer_group, name: scopedNames.consumer_group, ...overrides.consumer_group },
      })
      return { getService, getRoute, getConsumer, getConsumerGroup }
    }

    const mountCard = (props: Record<string, any> = {}) => {
      return renderComponent(PluginConfigCard, {
        props: {
          config: baseConfigKonnect,
          showNameAsLink: true,
          ...props,
        },
      })
    }

    describe('scope names', () => {
      it('labels the scope rows without the "ID" suffix', async () => {
        const getPluginSchema = await interceptSchema()
        const getPlugin = await interceptPlugin()
        await interceptScopedEntities()

        const screen = await mountCard()
        await waitForRequests(getPluginSchema)
        await waitForRequests(getPlugin)

        await expect.element(screen.getByTestId('service-label')).toHaveTextContent('Service')
        await expect.element(screen.getByTestId('service-label')).not.toHaveTextContent('Service ID')
        await expect.element(screen.getByTestId('route-label')).toHaveTextContent('Route')
        await expect.element(screen.getByTestId('route-label')).not.toHaveTextContent('Route ID')
        await expect.element(screen.getByTestId('consumer-label')).toHaveTextContent('Consumer')
        await expect.element(screen.getByTestId('consumer-label')).not.toHaveTextContent('Consumer ID')
        await expect.element(screen.getByTestId('consumer_group-label')).toHaveTextContent('Consumer group')
        await expect.element(screen.getByTestId('consumer_group-label')).not.toHaveTextContent('Consumer group ID')
      })

      it('renders the resolved name as a link with the id as its subtitle', async () => {
        const getPluginSchema = await interceptSchema()
        const getPlugin = await interceptPlugin()
        const { getService, getRoute, getConsumer, getConsumerGroup } = await interceptScopedEntities()

        const screen = await mountCard()
        await waitForRequests(getPluginSchema)
        await waitForRequests(getPlugin)
        await expect.poll(() => getService.length).toBeGreaterThanOrEqual(1)
        await expect.poll(() => getRoute.length).toBeGreaterThanOrEqual(1)
        await expect.poll(() => getConsumer.length).toBeGreaterThanOrEqual(1)
        await expect.poll(() => getConsumerGroup.length).toBeGreaterThanOrEqual(1)

        // The consumer's display name comes from `username`, not `name`.
        for (const scope of ['service', 'route', 'consumer', 'consumer_group'] as const) {
          const value = screen.getByTestId(`${scope}-property-value`)
          await expect.element(value.getByCss('.navigation-link')).toHaveTextContent(scopedNames[scope])
          await expect.element(value.getByCss('.navigation-subtitle')).toHaveTextContent(new RegExp(`^${scopedIds[scope]}$`))
          // The pre-flag emit-only button is replaced by a real link.
          await expect.element(value.getByCss('.navigation-button')).not.toBeInTheDocument()
        }
      })

      it('falls back to the bare id when the lookup returns no name', async () => {
        const getPluginSchema = await interceptSchema()
        const getPlugin = await interceptPlugin()
        const { getService } = await interceptScopedEntities({ service: { name: null } })

        const screen = await mountCard()
        await waitForRequests(getPluginSchema)
        await waitForRequests(getPlugin)
        await waitForRequests(getService)

        const value = screen.getByTestId('service-property-value')
        await expect.element(value.getByCss('.navigation-link')).toHaveTextContent(scopedIds.service)
        // No name resolved means no id to repeat underneath.
        await expect.element(value.getByCss('.navigation-subtitle')).not.toBeInTheDocument()
      })

      it('skips the name lookups when showNameAsLink is off', async () => {
        const getPluginSchema = await interceptSchema()
        const getPlugin = await interceptPlugin()
        const { getService } = await interceptScopedEntities()

        const screen = await mountCard({ showNameAsLink: false })
        await waitForRequests(getPluginSchema)
        await waitForRequests(getPlugin)

        await expect.element(screen.getByTestId('service-copy-uuid')).toBeVisible()
        expect(getService).toHaveLength(0)
      })
    })

    it('emits navigation-click when no route getter is supplied', async () => {
      const getPluginSchema = await interceptSchema()
      const getPlugin = await interceptPlugin()
      await interceptScopedEntities()
      const onNavigationClick = vi.fn()

      const screen = await mountCard({
        config: { ...baseConfigKonnect, getServiceViewRoute: undefined },
        'onNavigation-click': onNavigationClick,
      })
      await waitForRequests(getPluginSchema)
      await waitForRequests(getPlugin)

      await screen.getByTestId('service-property-value').getByCss('.navigation-button').click()

      await expect.poll(() => onNavigationClick).toHaveBeenCalledWith(scopedIds.service, 'service')
    })
  })

  describe('Kong Manager', () => {
    const kmBase = `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}`

    const interceptAll = async () => {
      const getPluginSchema = await mockRequest({
        method: 'get',
        url: `${kmBase}/schemas/plugins/${pluginType}`,
        status: 200,
        body: schemaCors,
      })
      const getPlugin = await mockRequest({
        method: 'get',
        url: `${kmBase}/plugins/${pluginId}*`,
        status: 200,
        body: pluginRecord,
      })
      const getService = await mockRequest({
        method: 'get',
        url: `${kmBase}/services/${scopedIds.service}`,
        status: 200,
        body: { id: scopedIds.service, name: scopedNames.service },
      })
      return { getPluginSchema, getPlugin, getService }
    }

    it('resolves the scope name', async () => {
      const { getPluginSchema, getPlugin, getService } = await interceptAll()

      const screen = await renderComponent(PluginConfigCard, {
        props: { config: baseConfigKM, showNameAsLink: true },
      })

      await waitForRequests(getPluginSchema)
      await waitForRequests(getPlugin)
      await waitForRequests(getService)

      const value = screen.getByTestId('service-property-value')
      await expect.element(value.getByCss('.navigation-link')).toHaveTextContent(scopedNames.service)
      await expect.element(value.getByCss('.navigation-subtitle')).toHaveTextContent(new RegExp(`^${scopedIds.service}$`))
    })
  })
})
