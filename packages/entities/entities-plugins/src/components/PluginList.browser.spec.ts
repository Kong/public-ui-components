import { describe, expect, it, beforeEach } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { Locator } from 'vitest/browser'
import { mockRequest, renderComponent, waitForRequests } from '@test-utils/browser'
import type { App } from 'vue'
import PluginList from './PluginList.vue'
import { ENTITIES_FEATURE_FLAGS } from '@kong-ui-public/entities-shared'
import type { FetcherResponse } from '@kong-ui-public/entities-shared'
import type { FetcherRawResponse } from '../../fixtures/mockData'
import {
  paginate,
  plugins,
  plugins100,
} from '../../fixtures/mockData'
import { usePluginMetaData } from '../composables/usePluginMeta'
import type { KongManagerPluginListConfig, KonnectPluginListConfig } from '../types'
import type { Router } from 'vue-router'
import { createMemoryHistory, createRouter } from 'vue-router'
import { v4 as uuidv4 } from 'uuid'

const viewRoute = 'view-route'
const editRoute = 'edit-route'
const createRoute = 'create-route'
const scopedViewRoute = 'scoped-view-route'
const configureDynamicOrderingRoute = 'configure-dynamic-ordering-route'

const baseConfigKonnect: KonnectPluginListConfig = {
  app: 'konnect',
  controlPlaneId: '1234-abcd-cat-loves-everyone',
  apiBaseUrl: '/us/kong-api',
  createRoute,
  getViewRoute: () => viewRoute,
  getEditRoute: () => editRoute,
  getScopedEntityViewRoute: () => scopedViewRoute,
  getConfigureDynamicOrderingRoute: () => configureDynamicOrderingRoute,
}

const baseConfigKM: KongManagerPluginListConfig = {
  app: 'kongManager',
  workspace: 'default',
  apiBaseUrl: '/kong-manager',
  isExactMatch: false,
  filterSchema: {},
  createRoute,
  getViewRoute: () => viewRoute,
  getEditRoute: () => editRoute,
  getScopedEntityViewRoute: () => scopedViewRoute,
  getConfigureDynamicOrderingRoute: () => configureDynamicOrderingRoute,
}

const konnectPluginsUrl = `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/plugins*`
const konnectSearchUrl = `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/plugins/search*`
const kmPluginsUrl = `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/plugins*`

/** The concatenated text of all the elements a locator finds, like jQuery's `.text()` on a collection */
const textOf = (locator: Locator): string => locator.elements().map((element) => element.textContent ?? '').join('')

const renderList = (props: Record<string, any>, options: Record<string, any> = {}) => renderComponent(PluginList, {
  props: {
    cacheIdentifier: `plugin-list-${uuidv4()}`,
    ...props,
  },
  ...options,
})

describe('<PluginList />', () => {
  describe('actions', () => {
    // Create a new router instance for each test
    let router: Router

    beforeEach(async () => {
      // Initialize a new router before each test
      router = createRouter({
        routes: [
          { path: '/', name: 'list-plugin', component: { template: '<div>ListPage</div>' } },
          { path: `/${viewRoute}`, name: viewRoute, component: { template: '<div>DetailPage</div>' } },
          { path: `/${scopedViewRoute}`, name: scopedViewRoute, component: { template: '<div>DetailPage</div>' } },
        ],
        history: createMemoryHistory(),
      })

      // Mock data for each test in this block. Konnect uses the redesigned table (read-only Scope/Status cells,
      // toggle in the row actions), so tests asserting the legacy cells (badges, switch) run against Kong Manager.
      await mockRequest({
        method: 'get',
        url: konnectPluginsUrl,
        status: 200,
        body: plugins,
      })
      await mockRequest({
        method: 'get',
        url: kmPluginsUrl,
        status: 200,
        body: plugins,
      })
    })

    it('should always show the Copy ID action', async () => {
      const screen = await renderList({
        config: baseConfigKonnect,
        canCreate: () => false,
        canEdit: () => false,
        canDelete: () => false,
        canRetrieve: () => false,
        canToggle: () => false,
      })

      // add padding on right to the container to make the overflow actions button visible
      const list = screen.getByCss('.kong-ui-entities-plugins-list')
      await expect.element(list).toBeInTheDocument()
      list.element().style.paddingRight = '300px'
      await screen.getByTestId('row-actions-dropdown-trigger').nth(0).click()
      window.scrollTo({ left: document.documentElement.scrollWidth, top: 0 }) // scroll all the way to the right
      await expect.element(screen.getByCss('[data-testid="action-entity-copy-id"]:visible')).toBeVisible()
    })

    it('should render correct "Name" cell', async () => {
      const screen = await renderList({
        config: baseConfigKM,
        canCreate: () => false,
        canEdit: () => false,
        canDelete: () => false,
        canRetrieve: () => false,
        canToggle: () => false,
      })

      const basicAuthImg = screen.getByTestId('basic-auth').getByCss('img')
      await expect.element(basicAuthImg).toBeVisible()
      await expect.poll(() => (basicAuthImg.element() as HTMLImageElement).naturalWidth).toBeGreaterThan(0)

      const aclImg = screen.getByTestId('acl').getByCss('img')
      await expect.element(aclImg).toBeVisible()
      await expect.poll(() => (aclImg.element() as HTMLImageElement).naturalWidth).toBeGreaterThan(0)

      await expect.element(screen.getByTestId('basic-auth').getByCss('[data-testid="name"] .info-name'))
        .toHaveTextContent('instance-1')

      await expect.element(screen.getByTestId('basic-auth').getByCss('[data-testid="name"] .info-type'))
        .toHaveTextContent('Basic Authentication')

      await expect.element(screen.getByTestId('acl').getByCss('[data-testid="name"] .info-name'))
        .toHaveTextContent('ACL')

      await expect.element(screen.getByTestId('acl').getByCss('[data-testid="name"] .info-type'))
        .not.toBeInTheDocument()
    })

    it('should render correct "Applied To" badge', async () => {
      const screen = await renderList({
        config: baseConfigKM,
        canCreate: () => false,
        canEdit: () => false,
        canDelete: () => false,
        canRetrieve: () => false,
        canToggle: () => false,
      })

      const basicAuthBadges = screen.getByTestId('basic-auth').getByCss('[data-testid="appliedTo"] .k-badge')
      await expect.poll(() => textOf(basicAuthBadges)).not.toContain('Global')
      await expect.poll(() => textOf(basicAuthBadges)).toContain('Route')
      await expect.poll(() => textOf(basicAuthBadges)).toContain('Consumer')
      await expect.poll(() => textOf(basicAuthBadges)).toContain('Consumer group')
      await expect.poll(() => basicAuthBadges.elements()).toHaveLength(3)

      const aclBadges = screen.getByTestId('acl').getByCss('[data-testid="appliedTo"] .k-badge')
      await expect.poll(() => aclBadges.elements()).toHaveLength(1)
      await expect.poll(() => textOf(aclBadges)).toContain('Global')
    })

    it('should render correct enable state', async () => {
      const screen = await renderList({
        config: baseConfigKM,
        canCreate: () => false,
        canEdit: () => false,
        canDelete: () => false,
        canRetrieve: () => false,
        canToggle: () => false,
      })

      await expect.element(screen.getByTestId('basic-auth').getByCss('[data-testid="enabled"] input')).not.toBeChecked()
      await expect.element(screen.getByTestId('acl').getByCss('[data-testid="enabled"] input')).toBeChecked()
    })

    it('should render "Dynamic" / "Static" ordering badge', async () => {
      const screen = await renderList({
        config: baseConfigKM,
        canCreate: () => false,
        canEdit: () => false,
        canDelete: () => false,
        canRetrieve: () => false,
        canToggle: () => false,
      })

      const basicAuthOrdering = screen.getByTestId('basic-auth').getByCss('[data-testid="ordering"]')
      await expect.element(basicAuthOrdering).toHaveTextContent('Dynamic')
      await expect.element(basicAuthOrdering.getByCss('.k-badge.warning')).toBeInTheDocument()

      const aclOrdering = screen.getByTestId('acl').getByCss('[data-testid="ordering"]')
      await expect.element(aclOrdering).toHaveTextContent('Static')
      await expect.element(aclOrdering.getByCss('.k-badge.info')).toBeInTheDocument()
    })

    it('should render "Last modified" column with formatted date', async () => {
      const screen = await renderList({
        config: baseConfigKonnect,
        canCreate: () => false,
        canEdit: () => false,
        canDelete: () => false,
        canRetrieve: () => false,
        canToggle: () => false,
      })

      // basic-auth has updated_at set; cell should show a non-empty formatted date
      const basicAuthUpdatedAt = screen.getByTestId('basic-auth').getByCss('[data-testid="updated_at"]')
      await expect.element(basicAuthUpdatedAt).toBeInTheDocument()
      await expect.poll(() => basicAuthUpdatedAt.element().textContent?.trim()).not.toBe('')
      await expect.poll(() => basicAuthUpdatedAt.element().textContent?.trim()).not.toBe('Invalid Date')

      // acl has no updated_at, falls back to created_at
      const aclUpdatedAt = screen.getByTestId('acl').getByCss('[data-testid="updated_at"]')
      await expect.element(aclUpdatedAt).toBeInTheDocument()
      await expect.poll(() => aclUpdatedAt.element().textContent?.trim()).not.toBe('')
      await expect.poll(() => aclUpdatedAt.element().textContent?.trim()).not.toBe('Invalid Date')
    })

    it('should render tooltip when toogle is disabled and "getToggleDisabledTooltip" provided', async () => {
      const kTooltipText = 'Some good reason...'
      const screen = await renderList({
        config: { ...baseConfigKM, getToggleDisabledTooltip: () => kTooltipText },
        canCreate: () => false,
        canEdit: () => false,
        canDelete: () => false,
        canRetrieve: () => false,
        canToggle: () => false,
      })

      const switchControl = screen.getByTestId('basic-auth').getByTestId('enabled').getByCss('.switch-control')
      await expect.element(switchControl).toBeInTheDocument()
      switchControl.element().scrollIntoView()
      await switchControl.hover()
      await expect.element(screen.getByTestId('basic-auth').getByCss('.k-tooltip:visible')).toBeVisible()
      await expect.element(screen.getByTestId('basic-auth').getByCss('.k-tooltip:visible')).toHaveTextContent(kTooltipText)
    })

    for (const expected of [false, true]) {
      describe(`${expected ? 'allowed' : 'denied'}`, () => {
        it(`should ${expected ? 'allow' : 'prevent'} row click if canRetrieve evaluates to ${expected}`, async () => {
          expect(router.currentRoute.value.fullPath).not.toContain(viewRoute)

          const screen = await renderList({
            config: baseConfigKonnect,
            canCreate: () => false,
            canEdit: () => false,
            canDelete: () => false,
            canRetrieve: () => expected,
          }, { router })

          await screen.getByCss('table tbody td').nth(0).click()
          if (expected) {
            await expect.poll(() => router.currentRoute.value.fullPath).toContain(viewRoute)
          } else {
            expect(router.currentRoute.value.fullPath).not.toContain(viewRoute)
          }
        })

        it(`should ${expected ? 'show' : 'hide'} the View Details action if canRetrieve evaluates to ${expected}`, async () => {
          const screen = await renderList({
            config: baseConfigKonnect,
            canCreate: () => false,
            canEdit: () => false,
            canDelete: () => false,
            canRetrieve: () => expected,
          })

          await screen.getByTestId('dropdown-trigger').nth(0).click()
          if (expected) {
            await expect.element(screen.getByTestId('action-entity-view').first()).toBeInTheDocument()
          } else {
            await expect.element(screen.getByTestId('action-entity-view')).not.toBeInTheDocument()
          }
        })

        it(`should ${expected ? '' : 'not'} include the Edit action if canEdit evaluates to ${expected}`, async () => {
          const screen = await renderList({
            config: baseConfigKonnect,
            canCreate: () => false,
            canEdit: () => expected,
            canDelete: () => false,
            canRetrieve: () => false,
          })

          await screen.getByTestId('dropdown-trigger').nth(0).click()
          if (expected) {
            await expect.element(screen.getByTestId('action-entity-edit').first()).toBeInTheDocument()
          } else {
            await expect.element(screen.getByTestId('action-entity-edit')).not.toBeInTheDocument()
          }
        })

        it(`should ${expected ? '' : 'not'} include the Delete action if canDelete evaluates to ${expected}`, async () => {
          const screen = await renderList({
            config: baseConfigKonnect,
            canCreate: () => false,
            canEdit: () => false,
            canDelete: () => expected,
            canRetrieve: () => false,
          })

          await screen.getByTestId('dropdown-trigger').nth(0).click()
          if (expected) {
            await expect.element(screen.getByTestId('action-entity-delete').first()).toBeInTheDocument()
          } else {
            await expect.element(screen.getByTestId('action-entity-delete')).not.toBeInTheDocument()
          }
        })

        it(`should ${expected ? '' : ' not'} include "Configure Dynamic Ordering" if canConfigureDynamicOrdering evaluates to ${expected}`, async () => {
          const screen = await renderList({
            config: baseConfigKonnect,
            canCreate: () => false,
            canEdit: () => expected,
            canDelete: () => false,
            canRetrieve: () => expected,
            canConfigureDynamicOrdering: () => expected,
          })

          await screen.getByTestId('dropdown-trigger').nth(0).click()
          if (expected) {
            await expect.element(screen.getByTestId('action-entity-config-dyn-order').first()).toBeInTheDocument()
          } else {
            await expect.element(screen.getByTestId('action-entity-config-dyn-order')).not.toBeInTheDocument()
          }
        })

        it(`should ${expected ? 'allow' : 'prevent'} "Applied To" badge click if canRetrieveScopedEntity evaluates to ${expected}`, async () => {
          expect(router.currentRoute.value.fullPath).not.toContain(scopedViewRoute)

          const screen = await renderList({
            config: baseConfigKM,
            canCreate: () => false,
            canEdit: () => expected,
            canDelete: () => false,
            canRetrieve: () => expected,
            canRetrieveScopedEntity: () => expected,
            canConfigureDynamicOrdering: () => false,
          }, { router })

          await screen.getByCss('table tbody td .k-badge').nth(0).click()
          if (expected) {
            await expect.poll(() => router.currentRoute.value.fullPath).toContain(scopedViewRoute)
          } else {
            expect(router.currentRoute.value.fullPath).not.toContain(scopedViewRoute)
          }
        })

        it(`should ${expected ? 'allow user' : 'prevent user from'} click the status toggler if canToggle evaluates to ${expected}`, async () => {
          const screen = await renderList({
            config: baseConfigKM,
            canCreate: () => false,
            canEdit: () => expected,
            canDelete: () => false,
            canRetrieve: () => false,
            canRetrieveScopedEntity: () => false,
            canConfigureDynamicOrdering: () => false,
            canToggle: () => expected,
          })

          const { getDisplayName } = usePluginMetaData()

          const basicAuthSwitch = screen.getByCss('[data-testid="basic-auth"] .k-input-switch').nth(0)
          await expect.element(basicAuthSwitch).toBeInTheDocument()
          basicAuthSwitch.element().scrollIntoView()
          await basicAuthSwitch.click()
          if (expected) {
            const modal = screen.getByCss('.k-modal')
            await expect.element(modal).toBeInTheDocument()
            await expect.element(modal).toHaveTextContent('Enable plugin')
            await expect.element(modal).toHaveTextContent(getDisplayName('basic-auth'))
            await expect.element(modal).toHaveTextContent('Yes, enable')
            await screen.getByCss('.modal-container button[data-testid="modal-cancel-button"]').click()
          } else {
            await expect.element(screen.getByCss('.k-modal')).not.toBeInTheDocument()
          }

          const aclSwitch = screen.getByCss('[data-testid="acl"] .k-input-switch').nth(0)
          await expect.element(aclSwitch).toBeInTheDocument()
          aclSwitch.element().scrollIntoView()
          await aclSwitch.getByCss('.switch-control').click()
          if (expected) {
            const modal = screen.getByCss('.k-modal')
            await expect.element(modal).toBeInTheDocument()
            await expect.element(modal).toHaveTextContent('Disable plugin')
            await expect.element(modal).toHaveTextContent(getDisplayName('acl'))
            await expect.element(modal).toHaveTextContent('Yes, disable')
          } else {
            await expect.element(screen.getByCss('.k-modal')).not.toBeInTheDocument()
          }
        })
      })
    }
  })

  describe('Kong Manager', () => {
    const interceptKM = (params?: {
      mockData?: FetcherRawResponse
    }) => mockRequest({
      method: 'get',
      url: kmPluginsUrl,
      status: 200,
      body: params?.mockData ?? {
        data: [],
        total: 0,
      },
    })

    const interceptKMMultiPage = (params?: {
      mockData?: FetcherRawResponse[]
    }) => mockRequest({
      method: 'get',
      url: kmPluginsUrl,
      body: (request) => {
        const size = request.query.get('size') ? Number(request.query.get('size')) : 30
        const offset = request.query.get('offset') ? Number(request.query.get('offset')) : 0

        return paginate(params?.mockData ?? [], size, offset) as any
      },
    })

    it('should show empty state and create plugin cta', async () => {
      const getRoutes = await interceptKM()

      const screen = await renderList({
        config: baseConfigKM,
        canCreate: () => true,
        canEdit: () => false,
        canDelete: () => false,
        canRetrieve: () => false,
      })

      await waitForRequests(getRoutes)
      await expect.element(screen.getByCss('.kong-ui-entities-plugins-list')).toBeVisible()
      await expect.element(screen.getByCss('.table-empty-state')).toBeVisible()
      await expect.element(screen.getByTestId('empty-state-action')).toBeVisible()
    })

    it('should hide empty state and create plugin cta if user can not create', async () => {
      const getRoutes = await interceptKM()

      const screen = await renderList({
        config: baseConfigKM,
        canCreate: () => false,
        canEdit: () => false,
        canDelete: () => false,
        canRetrieve: () => false,
      })

      await waitForRequests(getRoutes)
      await expect.element(screen.getByCss('.kong-ui-entities-plugins-list')).toBeVisible()
      await expect.element(screen.getByCss('.table-empty-state')).toBeVisible()
      await expect.element(screen.getByTestId('empty-state-action')).not.toBeInTheDocument()
    })

    it('should handle error state', async () => {
      const testHandleErrorRequest = async (message?: string) => {
        const getRoutes = await mockRequest({
          method: 'get',
          url: kmPluginsUrl,
          status: 500,
          body: message ? { message } : {},
        })

        const screen = await renderList({
          config: baseConfigKM,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        })

        await waitForRequests(getRoutes)
        await expect.element(screen.getByCss('.kong-ui-entities-plugins-list')).toBeVisible()
        await expect.element(screen.getByCss('.table-error-state')).toBeVisible()
        if (message) {
          await expect.element(screen.getByCss('.table-error-state .empty-state-message')).toHaveTextContent(message)
        }

        // Cypress mounting replaced the previously mounted component
        screen.unmount()
      }

      await testHandleErrorRequest()
      await testHandleErrorRequest('Custom error message')
    })

    it('should show plugin items', async () => {
      const getRoutes = await interceptKM({
        mockData: plugins,
      })

      const screen = await renderList({
        config: baseConfigKM,
        canCreate: () => false,
        canEdit: () => false,
        canDelete: () => false,
        canRetrieve: () => false,
      })

      await waitForRequests(getRoutes)
      await expect.element(screen.getByCss('.kong-ui-entities-plugins-list tr[data-testid="basic-auth"]')).toBeInTheDocument()
      await expect.element(screen.getByCss('.kong-ui-entities-plugins-list tr[data-testid="acl"]')).toBeInTheDocument()
    })

    it('should allow switching between pages', async () => {
      const getRoutesMultiPage = await interceptKMMultiPage({
        mockData: plugins100,
      })

      const screen = await renderList({
        config: baseConfigKM,
        canCreate: () => false,
        canEdit: () => false,
        canDelete: () => false,
        canRetrieve: () => false,
      })

      const l = '.kong-ui-entities-plugins-list'
      const p = '[data-testid="table-pagination"]'

      await waitForRequests(getRoutesMultiPage)

      // Page #1
      await expect.poll(() => screen.getByCss(`${l} tbody tr`).elements()).toHaveLength(30)
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-1"]`)).toBeInTheDocument()
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-2"]`)).toBeInTheDocument()
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-29"]`)).toBeInTheDocument()
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-30"]`)).toBeInTheDocument()

      await expect.element(screen.getByCss(`${l} ${p}`)).toBeInTheDocument()
      await expect.element(screen.getByCss(`${l} ${p} [data-testid="previous-button"]`)).toHaveAttribute('disabled')
      await screen.getByCss(`${l} ${p} [data-testid="next-button"]`).click() // next page

      await waitForRequests(getRoutesMultiPage, 2)

      // Page #2
      await expect.poll(() => screen.getByCss(`${l} tbody tr`).elements()).toHaveLength(30)
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-31"]`)).toBeInTheDocument()
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-32"]`)).toBeInTheDocument()
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-59"]`)).toBeInTheDocument()
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-60"]`)).toBeInTheDocument()

      await expect.element(screen.getByCss(`${l} ${p} [data-testid="previous-button"]`)).not.toHaveAttribute('disabled')
      await screen.getByCss(`${l} ${p} [data-testid="next-button"]`).click() // next page

      await waitForRequests(getRoutesMultiPage, 3)

      await screen.getByCss(`${l} ${p} [data-testid="next-button"]`).click() // next page

      // Page #4
      await expect.poll(() => screen.getByCss(`${l} tbody tr`).elements()).toHaveLength(10)
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-91"]`)).toBeInTheDocument()
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-92"]`)).toBeInTheDocument()
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-99"]`)).toBeInTheDocument()
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-100"]`)).toBeInTheDocument()

      await expect.element(screen.getByCss(`${l} ${p} [data-testid="previous-button"]`)).not.toHaveAttribute('disabled')
      await expect.element(screen.getByCss(`${l} ${p} [data-testid="next-button"]`)).toHaveAttribute('disabled')
    })

    it('should allow picking different page sizes and persist the preference', async () => {
      const cacheIdentifier = `plugin-list-${uuidv4()}`

      const getRoutesMultiPage = await interceptKMMultiPage({
        mockData: plugins100,
      })

      const screen = await renderList({
        cacheIdentifier,
        config: baseConfigKM,
        canCreate: () => false,
        canEdit: () => false,
        canDelete: () => false,
        canRetrieve: () => false,
      })

      const l = '.kong-ui-entities-plugins-list'
      const p = '[data-testid="table-pagination"]'

      await waitForRequests(getRoutesMultiPage)

      await expect.poll(() => screen.getByCss(`${l} tbody tr`).elements()).toHaveLength(30)
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-1"]`)).toBeInTheDocument()
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-2"]`)).toBeInTheDocument()
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-29"]`)).toBeInTheDocument()
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-30"]`)).toBeInTheDocument()

      await expect.element(screen.getByCss(`${l} ${p} [data-testid="page-size-dropdown"]`)).toHaveTextContent('30 items per page')
      await screen.getByCss(`${l} ${p} [data-testid="page-size-dropdown"]`).click()
      await screen.getByCss(`${l} ${p} [data-testid="page-size-dropdown"] [value="15"]`).last().click()

      await waitForRequests(getRoutesMultiPage, 2)

      await expect.poll(() => screen.getByCss(`${l} tbody tr`).elements()).toHaveLength(15)
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-1"]`)).toBeInTheDocument()
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-2"]`)).toBeInTheDocument()
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-14"]`)).toBeInTheDocument()
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-15"]`)).toBeInTheDocument()

      // Unmount and mount
      screen.unmount()
      await expect.element(screen.getByCss(l)).not.toBeInTheDocument()
      const remounted = await renderList({
        cacheIdentifier,
        config: baseConfigKM,
        canCreate: () => false,
        canEdit: () => false,
        canDelete: () => false,
        canRetrieve: () => false,
      })

      await expect.poll(() => remounted.getByCss(`${l} tbody tr`).elements()).toHaveLength(15)
      await expect.element(remounted.getByCss(`${l} tbody tr[data-testid="plugin-1"]`)).toBeInTheDocument()
      await expect.element(remounted.getByCss(`${l} tbody tr[data-testid="plugin-2"]`)).toBeInTheDocument()
      await expect.element(remounted.getByCss(`${l} tbody tr[data-testid="plugin-14"]`)).toBeInTheDocument()
      await expect.element(remounted.getByCss(`${l} tbody tr[data-testid="plugin-15"]`)).toBeInTheDocument()

      await expect.element(remounted.getByCss(`${l} ${p} [data-testid="page-size-dropdown"]`)).toHaveTextContent('15 items per page')
      await remounted.getByCss(`${l} ${p} [data-testid="page-size-dropdown"]`).click()
      await remounted.getByCss(`${l} ${p} [data-testid="page-size-dropdown"] [value="50"]`).last().click()

      await waitForRequests(getRoutesMultiPage, 3)

      await expect.poll(() => remounted.getByCss(`${l} tbody tr`).elements()).toHaveLength(50)
      await expect.element(remounted.getByCss(`${l} tbody tr[data-testid="plugin-1"]`)).toBeInTheDocument()
      await expect.element(remounted.getByCss(`${l} tbody tr[data-testid="plugin-2"]`)).toBeInTheDocument()
      await expect.element(remounted.getByCss(`${l} tbody tr[data-testid="plugin-49"]`)).toBeInTheDocument()
      await expect.element(remounted.getByCss(`${l} tbody tr[data-testid="plugin-50"]`)).toBeInTheDocument()

      await expect.element(remounted.getByCss(`${l} ${p} [data-testid="page-size-dropdown"]`)).toHaveTextContent('50 items per page')
    })

    it('should hide `order` column and dropdown item when not supported', async () => {
      const getRoutes = await interceptKM({
        mockData: plugins,
      })

      const screen = await renderList({
        config: {
          ...baseConfigKM,
          gatewayInfo: {
            edition: 'enterprise',
            version: '2.8.0.0',
          },
        },
        canCreate: () => false,
        canEdit: () => false,
        canDelete: () => false,
        canRetrieve: () => false,
      })

      await waitForRequests(getRoutes)
      await expect.element(screen.getByTestId('basic-auth').getByTestId('name')).toBeInTheDocument()
      await expect.element(screen.getByTestId('basic-auth').getByTestId('ordering')).not.toBeInTheDocument()
      await screen.getByTestId('dropdown-trigger').nth(0).click()
      await expect.element(screen.getByTestId('action-entity-config-dyn-order')).not.toBeInTheDocument()
    })
  })

  describe('Konnect', () => {
    const interceptKonnect = (params?: {
      mockData?: FetcherResponse
    }) => mockRequest({
      method: 'get',
      url: konnectPluginsUrl,
      status: 200,
      body: (params?.mockData ?? {
        data: [],
        total: 0,
      }) as any,
    })

    const interceptKonnectMultiPage = (params?: {
      mockData?: FetcherRawResponse[]
    }) => mockRequest({
      method: 'get',
      url: konnectPluginsUrl,
      body: (request) => {
        const size = request.query.get('size') ? Number(request.query.get('size')) : 30
        const offset = request.query.get('offset') ? Number(request.query.get('offset')) : 0

        return paginate(params?.mockData ?? [], size, offset) as any
      },
    })

    it('should show empty state and create plugin cta', async () => {
      const getRoutes = await interceptKonnect()

      const screen = await renderList({
        config: baseConfigKonnect,
        canCreate: () => true,
        canEdit: () => false,
        canDelete: () => false,
        canRetrieve: () => false,
      })

      await waitForRequests(getRoutes)
      await expect.element(screen.getByCss('.kong-ui-entities-plugins-list')).toBeVisible()
      await expect.element(screen.getByTestId('plugins-entity-empty-state')).toBeVisible()
      await expect.element(screen.getByTestId('entity-create-button')).toBeVisible()
    })

    it('should hide empty state and create plugin cta if user can not create', async () => {
      const getRoutes = await interceptKonnect()

      const screen = await renderList({
        config: baseConfigKonnect,
        canCreate: () => false,
        canEdit: () => false,
        canDelete: () => false,
        canRetrieve: () => false,
      })

      await waitForRequests(getRoutes)
      await expect.element(screen.getByCss('.kong-ui-entities-plugins-list')).toBeVisible()
      await expect.element(screen.getByTestId('plugins-entity-empty-state')).toBeVisible()
      await expect.element(screen.getByTestId('entity-create-button')).not.toBeInTheDocument()
    })

    it('should handle error state', async () => {
      const testHandleErrorRequest = async (message?: string) => {
        const getRoutes = await mockRequest({
          method: 'get',
          url: konnectPluginsUrl,
          status: 500,
          body: message ? { message } : {},
        })

        const screen = await renderList({
          config: baseConfigKonnect,
          canCreate: () => false,
          canEdit: () => false,
          canDelete: () => false,
          canRetrieve: () => false,
        })

        await waitForRequests(getRoutes)
        await expect.element(screen.getByCss('.kong-ui-entities-plugins-list')).toBeVisible()
        await expect.element(screen.getByCss('.table-error-state')).toBeVisible()
        if (message) {
          await expect.element(screen.getByCss('.table-error-state .empty-state-message')).toHaveTextContent(message)
        }

        // Cypress mounting replaced the previously mounted component
        screen.unmount()
      }

      await testHandleErrorRequest()
      await testHandleErrorRequest('Custom error message')
    })

    it('should show plugin items', async () => {
      const getRoutes = await interceptKonnect({
        mockData: plugins,
      })

      const screen = await renderList({
        config: baseConfigKonnect,
        canCreate: () => false,
        canEdit: () => false,
        canDelete: () => false,
        canRetrieve: () => false,
      })

      await waitForRequests(getRoutes)
      await expect.element(screen.getByCss('.kong-ui-entities-plugins-list tr[data-testid="basic-auth"]')).toBeInTheDocument()
      await expect.element(screen.getByCss('.kong-ui-entities-plugins-list tr[data-testid="acl"]')).toBeInTheDocument()
    })

    it('should allow switching between pages', async () => {
      const getRoutesMultiPage = await interceptKonnectMultiPage({
        mockData: plugins100,
      })

      const screen = await renderList({
        config: baseConfigKonnect,
        canCreate: () => false,
        canEdit: () => false,
        canDelete: () => false,
        canRetrieve: () => false,
      })

      const l = '.kong-ui-entities-plugins-list'
      const p = '[data-testid="table-pagination"]'

      await waitForRequests(getRoutesMultiPage)

      // Page #1
      await expect.poll(() => screen.getByCss(`${l} tbody tr`).elements()).toHaveLength(30)
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-1"]`)).toBeInTheDocument()
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-2"]`)).toBeInTheDocument()
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-29"]`)).toBeInTheDocument()
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-30"]`)).toBeInTheDocument()

      await expect.element(screen.getByCss(`${l} ${p}`)).toBeInTheDocument()
      await expect.element(screen.getByCss(`${l} ${p} [data-testid="previous-button"]`)).toHaveAttribute('disabled')
      await screen.getByCss(`${l} ${p} [data-testid="next-button"]`).click() // next page

      await waitForRequests(getRoutesMultiPage, 2)

      // Page #2
      await expect.poll(() => screen.getByCss(`${l} tbody tr`).elements()).toHaveLength(30)
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-31"]`)).toBeInTheDocument()
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-32"]`)).toBeInTheDocument()
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-59"]`)).toBeInTheDocument()
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-60"]`)).toBeInTheDocument()

      await expect.element(screen.getByCss(`${l} ${p} [data-testid="previous-button"]`)).not.toHaveAttribute('disabled')
      await screen.getByCss(`${l} ${p} [data-testid="next-button"]`).click() // next page

      await waitForRequests(getRoutesMultiPage, 3)

      await screen.getByCss(`${l} ${p} [data-testid="next-button"]`).click() // next page

      // Page #4
      await expect.poll(() => screen.getByCss(`${l} tbody tr`).elements()).toHaveLength(10)
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-91"]`)).toBeInTheDocument()
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-92"]`)).toBeInTheDocument()
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-99"]`)).toBeInTheDocument()
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-100"]`)).toBeInTheDocument()

      await expect.element(screen.getByCss(`${l} ${p} [data-testid="previous-button"]`)).not.toHaveAttribute('disabled')
      await expect.element(screen.getByCss(`${l} ${p} [data-testid="next-button"]`)).toHaveAttribute('disabled')
    })

    it('should allow picking different page sizes and persist the preference', async () => {
      const cacheIdentifier = `plugin-list-${uuidv4()}`

      const getRoutesMultiPage = await interceptKonnectMultiPage({
        mockData: plugins100,
      })

      const screen = await renderList({
        cacheIdentifier,
        config: baseConfigKonnect,
        canCreate: () => false,
        canEdit: () => false,
        canDelete: () => false,
        canRetrieve: () => false,
      })

      const l = '.kong-ui-entities-plugins-list'
      const p = '[data-testid="table-pagination"]'

      await waitForRequests(getRoutesMultiPage)

      await expect.poll(() => screen.getByCss(`${l} tbody tr`).elements()).toHaveLength(30)
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-1"]`)).toBeInTheDocument()
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-2"]`)).toBeInTheDocument()
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-29"]`)).toBeInTheDocument()
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-30"]`)).toBeInTheDocument()

      await expect.element(screen.getByCss(`${l} ${p} [data-testid="page-size-dropdown"]`)).toHaveTextContent('30 items per page')
      await screen.getByCss(`${l} ${p} [data-testid="page-size-dropdown"]`).click()
      await screen.getByCss(`${l} ${p} [data-testid="page-size-dropdown"] [value="15"]`).last().click()

      await waitForRequests(getRoutesMultiPage, 2)

      await expect.poll(() => screen.getByCss(`${l} tbody tr`).elements()).toHaveLength(15)
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-1"]`)).toBeInTheDocument()
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-2"]`)).toBeInTheDocument()
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-14"]`)).toBeInTheDocument()
      await expect.element(screen.getByCss(`${l} tbody tr[data-testid="plugin-15"]`)).toBeInTheDocument()

      // Unmount and mount
      screen.unmount()
      await expect.element(screen.getByCss(l)).not.toBeInTheDocument()
      const remounted = await renderList({
        cacheIdentifier,
        config: baseConfigKonnect,
        canCreate: () => false,
        canEdit: () => false,
        canDelete: () => false,
        canRetrieve: () => false,
      })

      await expect.poll(() => remounted.getByCss(`${l} tbody tr`).elements()).toHaveLength(15)
      await expect.element(remounted.getByCss(`${l} tbody tr[data-testid="plugin-1"]`)).toBeInTheDocument()
      await expect.element(remounted.getByCss(`${l} tbody tr[data-testid="plugin-2"]`)).toBeInTheDocument()
      await expect.element(remounted.getByCss(`${l} tbody tr[data-testid="plugin-14"]`)).toBeInTheDocument()
      await expect.element(remounted.getByCss(`${l} tbody tr[data-testid="plugin-15"]`)).toBeInTheDocument()

      await expect.element(remounted.getByCss(`${l} ${p} [data-testid="page-size-dropdown"]`)).toHaveTextContent('15 items per page')
      await remounted.getByCss(`${l} ${p} [data-testid="page-size-dropdown"]`).click()
      await remounted.getByCss(`${l} ${p} [data-testid="page-size-dropdown"] [value="50"]`).last().click()

      // Konnect refetches on remount, so the 3rd request (the one the Cypress 3rd wait resolved with) may already be followed by the page-size request
      await expect.poll(() => getRoutesMultiPage.length).toBeGreaterThanOrEqual(3)

      await expect.poll(() => remounted.getByCss(`${l} tbody tr`).elements()).toHaveLength(50)
      await expect.element(remounted.getByCss(`${l} tbody tr[data-testid="plugin-1"]`)).toBeInTheDocument()
      await expect.element(remounted.getByCss(`${l} tbody tr[data-testid="plugin-2"]`)).toBeInTheDocument()
      await expect.element(remounted.getByCss(`${l} tbody tr[data-testid="plugin-49"]`)).toBeInTheDocument()
      await expect.element(remounted.getByCss(`${l} tbody tr[data-testid="plugin-50"]`)).toBeInTheDocument()

      await expect.element(remounted.getByCss(`${l} ${p} [data-testid="page-size-dropdown"]`)).toHaveTextContent('50 items per page')
    })
  })

  describe('Konnect - workspace URL building', () => {
    it('uses workspace-scoped URL when fetching with workspace', async () => {
      const configWithWorkspace = { ...baseConfigKonnect, workspace: 'default' }
      const getWithWorkspace = await mockRequest({
        method: 'get',
        url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/default/plugins*`,
        status: 200,
        body: { data: [], total: 0 },
      })

      const screen = await renderList({
        config: configWithWorkspace,
        canCreate: () => false,
        canEdit: () => false,
        canDelete: () => false,
        canRetrieve: () => false,
      })

      await waitForRequests(getWithWorkspace)
      await expect.element(screen.getByCss('.kong-ui-entities-plugins-list')).toBeVisible()
    })

    it('uses non-default workspace name in fetch URL', async () => {
      const configWithWorkspace = { ...baseConfigKonnect, workspace: 'my-workspace' }
      const getWithMyWorkspace = await mockRequest({
        method: 'get',
        url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/my-workspace/plugins*`,
        status: 200,
        body: { data: [], total: 0 },
      })

      const screen = await renderList({
        config: configWithWorkspace,
        canCreate: () => false,
        canEdit: () => false,
        canDelete: () => false,
        canRetrieve: () => false,
      })

      await waitForRequests(getWithMyWorkspace)
      await expect.element(screen.getByCss('.kong-ui-entities-plugins-list')).toBeVisible()
    })

    it('omits workspace segment when workspace is not provided', async () => {
      const getNoWorkspace = await mockRequest({
        method: 'get',
        url: konnectPluginsUrl,
        status: 200,
        body: { data: [], total: 0 },
      })

      const screen = await renderList({
        config: baseConfigKonnect,
        canCreate: () => false,
        canEdit: () => false,
        canDelete: () => false,
        canRetrieve: () => false,
      })

      await waitForRequests(getNoWorkspace)
      await expect.element(screen.getByCss('.kong-ui-entities-plugins-list')).toBeVisible()
    })
  })

  describe('Konnect - redesigned plugin list', () => {
    it('a plain unfiltered load keeps hitting the plain list endpoint, only switching to /plugins/search once the user actually searches/filters', async () => {
      const listPlugins = await mockRequest({
        method: 'get',
        url: konnectPluginsUrl,
        // The search endpoint's path is a sub-path of the plain list URL pattern above - only stub the plain one here
        when: (request) => !request.url.href.includes('/plugins/search'),
        status: 200,
        body: plugins,
      })

      const searchPlugins = await mockRequest({
        method: 'get',
        url: konnectSearchUrl,
        status: 200,
        body: { data: plugins.data, offset: null },
      })

      const screen = await renderList({
        config: baseConfigKonnect,
        canCreate: () => false,
        canEdit: () => true,
        canDelete: () => false,
        canRetrieve: () => false,
        canToggle: () => true,
      })

      const visibleTestId = (testId: string) => screen.getByCss(`[data-testid="${testId}"]:visible`)

      // Plain load, nothing searched/filtered yet - plain endpoint, not /plugins/search
      await waitForRequests(listPlugins)

      // Column headers: Plugin, Name, Scope, Status, Ordering, Tags, Actions
      await expect.element(screen.getByCss('table thead th').nth(0)).toHaveTextContent('Plugin')
      await expect.element(screen.getByCss('table thead th').nth(1)).toHaveTextContent('Name')
      await expect.element(screen.getByCss('table thead th').nth(2)).toHaveTextContent('Scope')
      await expect.element(screen.getByCss('table thead th').nth(3)).toHaveTextContent('Status')
      await expect.element(screen.getByCss('table thead th').nth(4)).toHaveTextContent('Ordering')

      // Legacy EntityFilter accordion is gone, replaced by a plain search input + KFilterGroup
      await expect.element(screen.getByCss('.kong-ui-entity-filter-input')).not.toBeInTheDocument()
      await expect.poll(() => visibleTestId('search-input').elements()).toHaveLength(1)
      await expect.element(visibleTestId('search-input')).toHaveAttribute('placeholder', 'Search')

      // Name column shows instance_name / "-" when absent
      await expect.element(screen.getByTestId('basic-auth').getByCss('[data-testid="instanceName"]')).toHaveTextContent('instance-1')
      await expect.element(screen.getByTestId('acl').getByCss('[data-testid="instanceName"]')).toHaveTextContent('-')

      // Scope column is plain text, no badge - but still supports multiple values (comma-separated) and
      // clickable links to the scoped entity, same as the legacy Applied To badges
      await expect.element(screen.getByTestId('basic-auth').getByCss('[data-testid="appliedTo"] .k-badge')).not.toBeInTheDocument()
      const basicAuthAppliedTo = screen.getByTestId('basic-auth').getByCss('[data-testid="appliedTo"]')
      await expect.element(basicAuthAppliedTo).toHaveTextContent('Route')
      await expect.element(basicAuthAppliedTo).toHaveTextContent('Consumer')
      await expect.element(basicAuthAppliedTo).toHaveTextContent('Consumer group')
      await expect.poll(() => basicAuthAppliedTo.getByCss('.scope-link').elements()).toHaveLength(3)
      const aclAppliedTo = screen.getByTestId('acl').getByCss('[data-testid="appliedTo"]')
      await expect.element(aclAppliedTo).toHaveTextContent('Global')
      await expect.element(aclAppliedTo.getByCss('.scope-link')).not.toBeInTheDocument()

      // Status column is a read-only badge, no switch
      await expect.element(screen.getByTestId('basic-auth').getByCss('[data-testid="enabled"] .k-input-switch')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('basic-auth').getByCss('[data-testid="enabled"] .k-badge')).toHaveTextContent('Disabled')
      await expect.element(screen.getByTestId('acl').getByCss('[data-testid="enabled"] .k-badge')).toHaveTextContent('Enabled')

      // Ordering column is plain text, no badge
      await expect.element(screen.getByTestId('basic-auth').getByCss('[data-testid="ordering"] .k-badge')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('basic-auth').getByCss('[data-testid="ordering"]')).toHaveTextContent('Dynamic')

      // Typing a search query is what actually switches the fetcher over to /plugins/search
      // Surrounding whitespace is not sent
      await visibleTestId('search-input').fill(' basic ')
      await waitForRequests(searchPlugins)
      expect(searchPlugins[0].url.searchParams.get('filter[name][contains]')).toBe('basic')
      await visibleTestId('search-input').clear()

      // add padding on right to the container to make the overflow actions button visible
      const list = screen.getByCss('.kong-ui-entities-plugins-list')
      list.element().style.paddingRight = '300px'

      await screen.getByCss('[data-testid="basic-auth"] [data-testid="dropdown-trigger"]').click()
      window.scrollTo({ left: document.documentElement.scrollWidth, top: 0 })
      // Dropdown content is teleported out of the row's DOM subtree - only the open row's is visible
      await expect.element(visibleTestId('action-entity-toggle-enabled')).toHaveTextContent('Enable')
      await visibleTestId('action-entity-toggle-enabled').click()
      const modal = screen.getByCss('.k-modal')
      await expect.element(modal).toBeInTheDocument()
      await expect.element(modal).toHaveTextContent('Enable plugin')
    })

    it('filters by multiple scopes using oeq', async () => {
      const listPlugins = await mockRequest({
        method: 'get',
        url: konnectPluginsUrl,
        when: (request) => !request.url.href.includes('/plugins/search'),
        status: 200,
        body: plugins,
      })

      const searchPlugins = await mockRequest({
        method: 'get',
        url: konnectSearchUrl,
        status: 200,
        body: { data: plugins.data, offset: null },
      })

      const screen = await renderList({
        config: baseConfigKonnect,
        canCreate: () => false,
        canEdit: () => false,
        canDelete: () => false,
        canRetrieve: () => false,
        canToggle: () => false,
      })

      await waitForRequests(listPlugins)

      await screen.getByTestId('filter-group-pill-scope').getByCss('[data-testid="interactive-pill-trigger"]').click()
      await screen.getByTestId('scope-filter-select').click()
      await screen.getByCss('.multiselect-popover [data-testid="multiselect-item-route"]').click()
      await screen.getByCss('.multiselect-popover [data-testid="multiselect-item-service"]').click()
      await userEvent.keyboard('{Escape}')
      await screen.getByCss('[data-testid="filter-pill-apply"]:visible').click()

      await waitForRequests(searchPlugins)
      const params = searchPlugins[0].url.searchParams

      expect(params.get('filter[scope][oeq]')).toBe('route,service')
    })

    it('scopes the request to the entity and hides the Scope column/pill on a nested entity page', async () => {
      const nestedConfig: KonnectPluginListConfig = {
        ...baseConfigKonnect,
        entityType: 'routes',
        entityId: 'route-1',
      }

      const plainForEntity = await mockRequest({
        method: 'get',
        url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/routes/route-1/plugins*`,
        status: 200,
        body: plugins,
      })

      const searchPlugins = await mockRequest({
        method: 'get',
        url: konnectSearchUrl,
        status: 200,
        body: { data: plugins.data, offset: null },
      })

      const screen = await renderList({
        config: nestedConfig,
        canCreate: () => false,
        canEdit: () => false,
        canDelete: () => false,
        canRetrieve: () => false,
        canToggle: () => false,
      })

      // Plain nested-page load, nothing searched yet - the plain forEntity endpoint already scopes
      // to the entity via its URL path, so no need to hit /plugins/search until the user searches
      await waitForRequests(plainForEntity)
      await expect.poll(() => textOf(screen.getByCss('table thead th'))).not.toContain('Scope')

      // Once the user searches, the request goes through /plugins/search and still carries the
      // entity scope (now as a forced, hidden filter param) alongside the free-text search
      await screen.getByCss('[data-testid="search-input"]:visible').fill('basic')
      await waitForRequests(searchPlugins)
      expect(searchPlugins[0].url.href).toContain('filter%5Broute%5D%5Beq%5D=route-1')
      expect(searchPlugins[0].url.href).toContain('filter%5Bname%5D%5Bcontains%5D=basic')
    })
  })

  describe('Konnect - ID lookup', () => {
    const id = '00d6b886-e8a9-445e-bab3-ecf6db908d8f'
    const konnectPluginByIdUrl = `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/plugins/${id}*`
    const globalPlugin = {
      config: {},
      enabled: true,
      id,
      name: 'rate-limiting',
      protocols: ['http', 'https'],
      tags: [],
      created_at: 1610617601,
      consumer: null,
      route: null,
      service: null,
    }

    const mockList = async (url: string) => {
      const listPlugins = await mockRequest({
        method: 'get',
        url,
        when: (request) => !request.url.pathname.includes('/plugins/'),
        status: 200,
        body: plugins,
      })
      const searchPlugins = await mockRequest({
        method: 'get',
        url: konnectSearchUrl,
        status: 200,
        body: { data: [], offset: null },
      })

      return { listPlugins, searchPlugins }
    }

    const renderKonnectList = (config: KonnectPluginListConfig) => renderList({
      config,
      canCreate: () => false,
      canEdit: () => false,
      canDelete: () => false,
      canRetrieve: () => false,
      canToggle: () => false,
    })

    it('fetches a whole plugin ID from /plugins/{id} instead of searching', async () => {
      const { listPlugins, searchPlugins } = await mockList(konnectPluginsUrl)
      const pluginById = await mockRequest({ method: 'get', url: konnectPluginByIdUrl, status: 200, body: globalPlugin })

      const screen = await renderKonnectList(baseConfigKonnect)
      await waitForRequests(listPlugins)

      await screen.getByCss('[data-testid="search-input"]:visible').fill(` ${id} `)
      await waitForRequests(pluginById)
      await expect.element(screen.getByTestId('rate-limiting')).toBeInTheDocument()
      await expect.element(screen.getByTestId('basic-auth')).not.toBeInTheDocument()
      expect(searchPlugins).toHaveLength(0)
    })

    it('shows no results when the plugin ID does not exist', async () => {
      const { listPlugins } = await mockList(konnectPluginsUrl)
      const pluginById = await mockRequest({ method: 'get', url: konnectPluginByIdUrl, status: 404, body: { message: 'Not found' } })

      const screen = await renderKonnectList(baseConfigKonnect)
      await waitForRequests(listPlugins)

      await screen.getByCss('[data-testid="search-input"]:visible').fill(id)
      await waitForRequests(pluginById)
      await expect.element(screen.getByText('No results found')).toBeInTheDocument()
    })

    it('hides a plugin found by ID that the nested entity page does not apply', async () => {
      const { listPlugins, searchPlugins } = await mockList(
        `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/routes/route-1/plugins*`,
      )
      const pluginById = await mockRequest({ method: 'get', url: konnectPluginByIdUrl, status: 200, body: globalPlugin })

      const screen = await renderKonnectList({ ...baseConfigKonnect, entityType: 'routes', entityId: 'route-1' })
      await waitForRequests(listPlugins)

      await screen.getByCss('[data-testid="search-input"]:visible').fill(id)
      await waitForRequests(pluginById)
      await expect.element(screen.getByText('No results found')).toBeInTheDocument()
      expect(searchPlugins).toHaveLength(0)
    })
  })
})

describe('<PluginList /> - managed_by column', () => {
  const managedByColumnClass = '.kong-ui-entities-plugins-list'

  const pluginsWithManagedBy: FetcherRawResponse = {
    ...plugins,
    data: plugins.data.map(row => ({
      ...row,
      managed_by: { service: 'gw-manager' },
    })),
  }

  const mountList = (options: { managedByEnabled?: boolean } = {}) => {
    return renderList({
      cacheIdentifier: `plugin-list-managed-by-${uuidv4()}`,
      config: baseConfigKonnect,
      canCreate: () => false,
      canEdit: () => false,
      canDelete: () => false,
      canRetrieve: () => false,
    }, {
      global: options.managedByEnabled
        ? {
          plugins: [{
            install: (app: App) => app.provide(ENTITIES_FEATURE_FLAGS.MANAGED_BY, true),
          }],
        }
        : undefined,
    })
  }

  beforeEach(async () => {
    await mockRequest({
      method: 'get',
      url: konnectPluginsUrl,
      status: 200,
      body: pluginsWithManagedBy,
    })
  })

  it('omits the managed_by column entirely while the flag is off', async () => {
    const screen = await mountList()

    const headers = screen.getByCss(`${managedByColumnClass} thead th`)
    await expect.poll(() => textOf(headers)).toContain('Name')
    await expect.poll(() => textOf(headers)).not.toContain('Managed By')
    await screen.getByTestId('column-visibility-menu-button').click()
    await expect.element(screen.getByTestId('column-visibility-menu-item-managed_by')).not.toBeInTheDocument()
  })

  it('offers managed_by in the visibility menu but keeps it hidden while the flag is on', async () => {
    const screen = await mountList({ managedByEnabled: true })

    const headers = screen.getByCss(`${managedByColumnClass} thead th`)
    await expect.poll(() => textOf(headers)).toContain('Name')
    await expect.poll(() => textOf(headers)).not.toContain('Managed By')
    await screen.getByTestId('column-visibility-menu-button').click()
    await expect.element(screen.getByTestId('column-visibility-menu-item-managed_by')).toBeInTheDocument()
    await expect.element(screen.getByTestId('column-visibility-menu-item-managed_by')).toHaveTextContent('Managed By')
  })

  it('shows the managed_by label once the column is toggled on', async () => {
    const screen = await mountList({ managedByEnabled: true })

    await screen.getByTestId('column-visibility-menu-button').click()
    await screen.getByTestId('column-visibility-menu-item-managed_by').click()
    await screen.getByTestId('apply-button').click()
    await expect.poll(() => textOf(screen.getByCss(`${managedByColumnClass} thead th`))).toContain('Managed By')
    await expect.poll(() => textOf(screen.getByTestId('managed_by'))).toContain('Konnect UI')
  })
})
