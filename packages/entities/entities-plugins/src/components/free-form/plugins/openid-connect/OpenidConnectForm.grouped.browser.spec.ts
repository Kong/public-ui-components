import { beforeAll, describe, expect, it } from 'vitest'
import { page } from '@vitest/browser/context'
import type { MountedForm } from './test-utils/form'
import { createModel, mountForm, selectGroup } from './test-utils/form'

/**
 * The `KM_OIDC_GROUPED_CONFIG` path: the task-based left nav + search layout
 * that replaces the Common / Authorization / Advanced tabs. The tab specs keep
 * covering the flag-off path unchanged.
 */
describe('OpenidConnectForm — grouped layout', () => {
  // The default 500px viewport is below the rail's 900px breakpoint, where the
  // nav collapses into a select. Give the specs the two-column layout.
  beforeAll(async () => {
    await page.viewport(1280, 900)
  })

  const mountGrouped = (options: Parameters<typeof mountForm>[0] = {}) =>
    mountForm({ groupedConfig: true, ...options })

  const badge = (screen: MountedForm['screen'], groupId: string) =>
    screen.getByTestId(`oidc-nav-badge-${groupId}`)

  describe('shell', () => {
    it('renders the plugin header and the two-column body', async () => {
      const { screen } = await mountGrouped()

      await expect.element(screen.getByTestId('oidc-plugin-title')).toHaveTextContent('OpenID Connect')
      await expect.element(screen.getByTestId('oidc-nav-rail')).toBeVisible()
      await expect.element(screen.getByTestId('oidc-content-pane')).toBeVisible()
    })

    it('does not render the tabbed layout', async () => {
      const { screen } = await mountGrouped()

      await expect.element(screen.getByTestId('oidc-tab-common')).not.toBeInTheDocument()
    })

    it('keeps the tabs when the flag is off', async () => {
      const { screen } = await mountForm()

      await expect.element(screen.getByTestId('oidc-tab-common')).toBeVisible()
      await expect.element(screen.getByTestId('oidc-nav-rail')).not.toBeInTheDocument()
    })
  })

  describe('navigation', () => {
    it('lands on General', async () => {
      const { screen } = await mountGrouped()

      await expect.element(screen.getByTestId('oidc-group-general')).toBeVisible()
      await expect.element(screen.getByTestId('oidc-nav-general')).toHaveAttribute('aria-current', 'true')
      // The plugin-framework fields, not config ones
      await expect.element(screen.getByTestId('ff-instance_name')).toBeVisible()
    })

    it('switches the content pane when a nav item is selected', async () => {
      const { screen } = await mountGrouped()

      await selectGroup(screen, 'authorization')

      await expect.element(screen.getByTestId('oidc-group-authorization')).toBeVisible()
      await expect.element(screen.getByTestId('oidc-group-general')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-array-config.scopes_claim')).toBeVisible()
      await expect.element(screen.getByTestId('oidc-nav-authorization')).toHaveAttribute('aria-current', 'true')
    })

    it('shows a leaf count badge per group', async () => {
      const { screen } = await mountGrouped()

      // General holds the plugin-entity fields the config index cannot see:
      // enabled, protocols, instance_name and tags (no scope options, no
      // condition flag in this mount).
      await expect.element(badge(screen, 'general')).toHaveTextContent('4')
      await expect.element(badge(screen, 'logout')).toHaveTextContent('12')
      // Caching holds 44 leaves, 11 of them the cluster-cache cloud-auth fields
      // that only render once `auth_provider` picks a cloud — the badge counts
      // what the user can actually reach.
      await expect.element(badge(screen, 'caching')).toHaveTextContent('33')
    })
  })

  describe('search', () => {
    it('switches to the result list and clears on a nav click', async () => {
      const { screen } = await mountGrouped()

      await screen.getByTestId('oidc-search-input').fill('audience')

      await expect.element(screen.getByTestId('oidc-search-results')).toBeVisible()
      await expect.element(screen.getByTestId('oidc-group-general')).not.toBeInTheDocument()
      // Badges become match counts while searching
      await expect.element(badge(screen, 'authorization')).toHaveTextContent('3')

      await selectGroup(screen, 'sessions')

      await expect.element(screen.getByTestId('oidc-group-sessions')).toBeVisible()
      await expect.element(screen.getByTestId('oidc-search-results')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('oidc-search-input')).toHaveValue('')
    })

    it('renders the empty state when nothing matches', async () => {
      const { screen } = await mountGrouped()

      await screen.getByTestId('oidc-search-input').fill('definitely-not-a-field')

      await expect.element(screen.getByTestId('oidc-results-empty'))
        .toHaveTextContent('No settings match “definitely-not-a-field”.')
      await expect.element(screen.getByTestId('oidc-results-count')).toHaveTextContent('0 found')
    })

    it('distinguishes colliding labels by their qualified path', async () => {
      // The session Redis record only renders under `session_storage = redis`,
      // and the index drops what the user cannot reach — so all six "Port"
      // leaves are only in play once storage selects it.
      const { screen } = await mountGrouped({ model: createModel({ session_storage: 'redis' }) })

      await screen.getByTestId('oidc-search-input').fill('Port')

      // Six leaves are labelled just "Port" (REDESIGN.md §7.4) — three of them
      // share both group and subsection, so only the ancestor path tells them apart.
      await expect.element(screen.getByTestId('oidc-result-path-redis.port'))
        .toHaveTextContent('Redis › Port')
      await expect.element(screen.getByTestId('oidc-result-path-redis.sentinel_nodes.port'))
        .toHaveTextContent('Redis › Sentinel nodes › Port')
      await expect.element(screen.getByTestId('oidc-result-path-redis.cluster_nodes.port'))
        .toHaveTextContent('Redis › Cluster nodes › Port')
      await expect.element(screen.getByTestId('oidc-result-path-cluster_cache_redis.port'))
        .toHaveTextContent('Cluster cache Redis › Port')
    })

    it('highlights the match with <mark>, not v-html', async () => {
      const { screen } = await mountGrouped()

      await screen.getByTestId('oidc-search-input').fill('audi')

      await expect.element(screen.getByTestId('oidc-result-audience').getByCss('mark'))
        .toHaveTextContent('Audi')
    })

    it('marks required fields in the results', async () => {
      const { screen } = await mountGrouped()

      await screen.getByTestId('oidc-search-input').fill('issuer')

      await expect.element(screen.getByTestId('oidc-result-required-issuer')).toBeVisible()
    })
  })

  describe('fields', () => {
    it('marks a required field in the group view', async () => {
      const { screen } = await mountGrouped()

      await selectGroup(screen, 'identity')

      // `config.issuer` is `required: true` in the schema; KLabel adds `.required`
      const label = screen.getByTestId('oidc-group-identity').getByCss('label.k-label.required').first()
      await expect.element(label).toBeVisible()
      await expect.element(label).toHaveTextContent('Issuer')
    })

    it('renders a record key as the full object field, not its leaves', async () => {
      const { screen } = await mountGrouped()

      await selectGroup(screen, 'tokens')

      await expect.element(screen.getByTestId('ff-object-config.token_exchange')).toBeInTheDocument()
    })

    it('surfaces the config entity checks of the active group only', async () => {
      const { screen } = await mountGrouped()

      // `upstream_headers` ⊕ `upstream_headers_names` both live in Tokens & headers
      await selectGroup(screen, 'tokens')
      await expect.element(screen.getByTestId('ff-entity-checks-alert'))
        .toHaveTextContent('Upstream headers')

      // Logout owns no field of any `mutually_exclusive` pair
      await selectGroup(screen, 'logout')
      await expect.element(screen.getByTestId('ff-entity-checks-alert')).not.toBeInTheDocument()
    })

    it('binds field values through to onFormChange', async () => {
      const { screen, lastFormChange } = await mountGrouped()

      await selectGroup(screen, 'logout')
      await screen.getByTestId('ff-config.logout_uri_suffix').fill('/sign-out')

      await expect.poll(() => lastFormChange()?.config?.logout_uri_suffix).toBe('/sign-out')
    })
  })

  describe('composite field UIs', () => {
    it('renders the Konnect principals UI whole, pinned in Identity & provider', async () => {
      const { screen } = await mountGrouped({ withPrincipals: true })

      await selectGroup(screen, 'identity')

      await expect.element(screen.getByTestId('oidc-principals-section')).toBeVisible()
      // The fields it owns do not render again as plain fields
      await expect.element(screen.getByTestId('ff-config.issuer')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-array-config.client_id')).not.toBeInTheDocument()

      await selectGroup(screen, 'authentication')
      await expect.element(screen.getByTestId('auth-methods-multiselect')).not.toBeInTheDocument()
    })

    it('renders the owned fields in their taxonomy positions without the principals UI', async () => {
      const { screen } = await mountGrouped({ app: 'kongManager' })

      await selectGroup(screen, 'identity')
      await expect.element(screen.getByTestId('oidc-principals-section')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-config.issuer')).toBeVisible()

      await selectGroup(screen, 'authentication')
      await expect.element(screen.getByTestId(`auth-method-checkbox-${'authorization_code'}`)).toBeVisible()
    })
  })

  describe('render rules and the nav badges', () => {
    /**
     * `isFieldHidden` in the engine is not recursive: the OIDC form's
     * `'config.redis': ['config.session_storage', 'redis']` rule sits on the
     * `redis` *record*, which is never a leaf. The field index resolves that by
     * treating a leaf as hidden when any ancestor's rule hides it — without it
     * the Sessions badge would promise 37 Redis fields the user cannot reach.
     */
    it('excludes the Redis subtree until session_storage selects it', async () => {
      const { screen } = await mountGrouped({ model: createModel({ session_storage: 'cookie' }) })

      await expect.element(badge(screen, 'sessions')).toHaveTextContent('32')

      await selectGroup(screen, 'sessions')
      await expect.element(screen.getByTestId('redis-config-card')).not.toBeVisible()

      await screen.getByTestId('ff-config.session_storage').first().click()
      await screen.getByCss('[data-testid="select-item-redis"]:visible').click()

      await expect.element(badge(screen, 'sessions')).toHaveTextContent('69')
      await expect.element(screen.getByTestId('redis-config-card')).toBeVisible()
    })
  })
})
