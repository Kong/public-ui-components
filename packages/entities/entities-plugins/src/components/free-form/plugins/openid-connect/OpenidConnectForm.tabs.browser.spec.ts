import { describe, expect, it, beforeEach } from 'vitest'
import { closest } from '@test-utils/browser'
import type { MountedForm } from './test-utils/form'
import { AUTH_METHOD_VALUES, AUTH_METHOD_LABELS, KONG_IDENTITY_METHODS, SHORTHAND_FIELD_TEST_IDS, COMMON_FIELD_PATHS, AUTH_FIELD_PATHS, createModel, mountForm, clickTab, forceClick } from './test-utils/form'

describe('OpenidConnectForm', () => {

  // ── E: Common tab field distribution ─────────────────────────────────────

  describe('Common tab', () => {
    let screen: MountedForm['screen']

    beforeEach(async () => {
      ({ screen } = await mountForm())
      // Common tab is active by default — no click needed
    })

    it('renders client_id, client_secret, and issuer inputs', async () => {
      for (const path of COMMON_FIELD_PATHS) {
        await expect.element(screen.getByTestId(path)).toBeVisible()
      }
    })

    it('does not show Authorization tab fields', async () => {
      for (const path of AUTH_FIELD_PATHS) {
        await expect.element(screen.getByTestId(path)).not.toBeInTheDocument()
      }
    })

    it('does not show Advanced tab fields', async () => {
      await expect.element(screen.getByTestId('ff-config.authorization_endpoint')).not.toBeInTheDocument()
    })
  })

  // ── F: Authorization tab field distribution ───────────────────────────────

  describe('Authorization tab', () => {
    let screen: MountedForm['screen']

    beforeEach(async () => {
      ({ screen } = await mountForm())
      await clickTab(screen, 'authorization')
    })

    it('renders all 9 authorization claim fields', async () => {
      for (const path of AUTH_FIELD_PATHS) {
        await expect.element(screen.getByTestId(path)).toBeVisible()
      }
    })

    it('does not show Common tab fields', async () => {
      for (const path of COMMON_FIELD_PATHS) {
        await expect.element(screen.getByTestId(path)).not.toBeInTheDocument()
      }
    })

    it('does not show auth methods controls', async () => {
      await expect.element(screen.getByTestId('auth-methods-multiselect')).not.toBeInTheDocument()
    })

    it('does not show Advanced tab fields', async () => {
      await expect.element(screen.getByTestId('ff-config.authorization_endpoint')).not.toBeInTheDocument()
    })
  })

  // ── G: Advanced tab field distribution ───────────────────────────────────

  describe('Advanced tab', () => {
    let form: MountedForm

    beforeEach(async () => {
      form = await mountForm()
      await clickTab(form.screen, 'advanced')
    })

    it('renders config fields not belonging to Common or Authorization tabs', async () => {
      await expect.element(form.screen.getByTestId('ff-config.authorization_endpoint')).toBeVisible()
    })

    it('renders the client_jwk array field with its docs link', async () => {
      await expect.element(form.screen.getByTestId('ff-array-config.client_jwk')).toBeVisible()
      await expect.element(form.screen.getByCss('a[href="https://developer.konghq.com/plugins/openid-connect/reference/#schema--config-client-jwk"]'))
        .toBeVisible()
    })

    it('renders consumer_claims as an editable field', async () => {
      await expect.element(form.screen.getByTestId('ff-array-config.consumer_claims')).toBeInTheDocument()
    })

    it('does not render any deprecated config.shorthand_fields entries (e.g. consumer_claim)', async () => {
      for (const testId of SHORTHAND_FIELD_TEST_IDS) {
        await expect.element(form.screen.getByTestId(testId)).not.toBeInTheDocument()
      }
    })

    it('does not show Common tab fields', async () => {
      for (const path of COMMON_FIELD_PATHS) {
        await expect.element(form.screen.getByTestId(path)).not.toBeInTheDocument()
      }
    })

    it('does not show Authorization tab fields', async () => {
      for (const path of AUTH_FIELD_PATHS) {
        await expect.element(form.screen.getByTestId(path)).not.toBeInTheDocument()
      }
    })

    it('does not render config.auth_methods as a standard ff-* field', async () => {
      // auth_methods is controlled by the auth methods control in Common tab, never a raw ff field
      await expect.element(form.screen.getByTestId('ff-array-config.auth_methods')).not.toBeInTheDocument()
    })

    it('renders upstream/downstream headers as tabbed array fields', async () => {
      // Replace the form of the `beforeEach` with one that has a model
      form.screen.unmount()
      form = await mountForm({
        model: createModel({
          upstream_headers: [{ header: 'X-User', path: ['user', 'name'] }],
        }),
      })
      await clickTab(form.screen, 'advanced')

      await expect.element(form.screen.getByTestId('ff-array-tabs-config.upstream_headers')).toBeInTheDocument()
      await expect.element(form.screen.getByTestId('ff-array-config.upstream_headers')).toHaveTextContent('#1 Upstream header')
      // Empty arrays still render in tabs appearance (header + add button only)
      await expect.element(form.screen.getByTestId('ff-array-config.downstream_headers'))
        .toHaveAttribute('data-appearance', 'tabs')
    })

    it('renders the error message fields as textareas', async () => {
      await expect.element(form.screen.getByTestId('ff-config.unauthorized_error_message')).toBeInTheDocument()
      expect(form.screen.getByTestId('ff-config.unauthorized_error_message').element().tagName).toBe('TEXTAREA')
      await expect.element(form.screen.getByTestId('ff-config.forbidden_error_message')).toBeInTheDocument()
      expect(form.screen.getByTestId('ff-config.forbidden_error_message').element().tagName).toBe('TEXTAREA')
    })

    it('renders redis sentinel/cluster nodes as tabbed array fields', async () => {
      // Replace the form of the `beforeEach` with one that has a model
      form.screen.unmount()
      form = await mountForm({
        model: createModel({
          cluster_cache_redis: { cluster_nodes: [{ ip: '127.0.0.1', port: 7000 }] },
        }),
      })
      await clickTab(form.screen, 'advanced')

      await expect.element(form.screen.getByTestId('ff-array-tabs-config.cluster_cache_redis.cluster_nodes')).toBeInTheDocument()
      await expect.element(form.screen.getByTestId('ff-array-config.cluster_cache_redis.cluster_nodes'))
        .toHaveTextContent('#1 Cluster node')
    })
  })

  // ── H1: Auth methods — Konnect (multiselect + session radios) ─────────────

  describe('auth methods (Konnect)', () => {
    it('renders the multiselect and session radios instead of checkboxes', async () => {
      const { screen } = await mountForm()

      await expect.element(screen.getByTestId('auth-methods-multiselect')).toBeVisible()
      await expect.element(screen.getByTestId('session-radio-use')).toBeInTheDocument()
      await expect.element(screen.getByTestId('session-radio-no-use')).toBeInTheDocument()
      await expect.element(screen.getByTestId('auth-method-checkbox-bearer')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('session-management-switch')).not.toBeInTheDocument()
    })

    it('selects the "Use sessions" radio when session is in the model', async () => {
      const { screen } = await mountForm({ model: createModel({ auth_methods: ['bearer', 'session'] }) })

      await expect.element(await closest(screen.getByTestId('session-radio-use'), '.k-radio')).toHaveClass('checked')
      await expect.element(await closest(screen.getByTestId('session-radio-no-use'), '.k-radio')).not.toHaveClass('checked')
    })

    it('selects the "Do not use sessions" radio when session is absent', async () => {
      const { screen } = await mountForm({ model: createModel({ auth_methods: ['bearer'] }) })

      await expect.element(await closest(screen.getByTestId('session-radio-no-use'), '.k-radio')).toHaveClass('checked')
    })

    it('turning sessions off removes session from auth_methods without touching other methods', async () => {
      const { screen, lastFormChange } = await mountForm({ model: createModel({ auth_methods: ['bearer', 'session'] }) })

      await screen.getByTestId('session-radio-no-use').click({ force: true })

      await expect.poll(() => lastFormChange().config.auth_methods).toEqual(['bearer'])
    })

    it('turning sessions on appends session to auth_methods', async () => {
      const { screen, lastFormChange } = await mountForm({ model: createModel({ auth_methods: ['bearer'] }) })

      await screen.getByTestId('session-radio-use').click({ force: true })

      await expect.poll(() => lastFormChange().config.auth_methods).toEqual(['bearer', 'session'])
    })

    it('deselecting a method in the multiselect keeps session membership', async () => {
      const { screen, lastFormChange } = await mountForm({ model: createModel({ auth_methods: ['bearer', 'introspection', 'session'] }) })

      await screen.getByTestId('auth-methods-multiselect').click()
      await forceClick(screen.getByCss('[data-testid="multiselect-item-bearer"] button'))

      await expect.poll(() => lastFormChange().config.auth_methods).not.toContain('bearer')
      await expect.poll(() => lastFormChange().config.auth_methods).toContain('introspection')
      await expect.poll(() => lastFormChange().config.auth_methods).toContain('session')
    })

    it('restricts the multiselect to Kong Identity methods when the saved issuer is a Kong Identity issuer', async () => {
      const { screen } = await mountForm({
        isEditing: true,
        model: createModel({
          issuer: 'https://my-server.us.identity.konghq.com',
          auth_methods: ['bearer', 'session'],
          id: 'plugin-id',
        }),
      })

      await screen.getByTestId('auth-methods-multiselect').click()
      for (const method of KONG_IDENTITY_METHODS) {
        await expect.element(screen.getByCss(`[data-testid="multiselect-item-${method}"]`)).toBeInTheDocument()
      }
      for (const method of AUTH_METHOD_VALUES.filter(m => !KONG_IDENTITY_METHODS.includes(m))) {
        await expect.element(screen.getByCss(`[data-testid="multiselect-item-${method}"]`)).not.toBeInTheDocument()
      }
    })

    it('offers all methods when the saved issuer is an external IdP', async () => {
      const { screen } = await mountForm({
        isEditing: true,
        model: createModel({
          issuer: 'https://accounts.example.com',
          auth_methods: ['bearer'],
          id: 'plugin-id',
        }),
      })

      await screen.getByTestId('auth-methods-multiselect').click()
      for (const method of AUTH_METHOD_VALUES) {
        await expect.element(screen.getByCss(`[data-testid="multiselect-item-${method}"]`)).toBeInTheDocument()
      }
    })
  })

  // ── H2: Auth methods — Kong Manager (checkbox list + session switch) ──────

  describe('auth methods (Kong Manager)', () => {
    it('renders 8 method checkboxes with correct labels and a session switch', async () => {
      const { screen } = await mountForm({ app: 'kongManager' })

      for (const [value, label] of Object.entries(AUTH_METHOD_LABELS)) {
        const checkbox = screen.getByTestId(`auth-method-checkbox-${value}`)
        await expect.element(checkbox).toBeInTheDocument()
        await expect.element(await closest(checkbox, '.auth-method')).toHaveTextContent(label)
      }
      await expect.element(screen.getByTestId('session-management-switch')).toBeInTheDocument()
      await expect.element(screen.getByTestId('auth-methods-multiselect')).not.toBeInTheDocument()
    })

    it('checks the checkboxes for methods present in the model', async () => {
      const { screen } = await mountForm({ app: 'kongManager', model: createModel({ auth_methods: ['bearer'] }) })

      await expect.element(screen.getByTestId('auth-method-checkbox-bearer')).toBeChecked()

      for (const value of AUTH_METHOD_VALUES.filter(m => m !== 'bearer')) {
        await expect.element(screen.getByTestId(`auth-method-checkbox-${value}`)).not.toBeChecked()
      }
    })

    it('unchecking a method removes it from auth_methods via onFormChange', async () => {
      const { screen, lastFormChange } = await mountForm({ app: 'kongManager' })

      await screen.getByTestId('auth-method-checkbox-bearer').click({ force: true })

      await expect.poll(() => lastFormChange().config.auth_methods).not.toContain('bearer')
      for (const method of AUTH_METHOD_VALUES.filter(m => m !== 'bearer')) {
        await expect.poll(() => lastFormChange().config.auth_methods).toContain(method)
      }
      await expect.poll(() => lastFormChange().config.auth_methods).toContain('session')
    })

    it('checking an unchecked method adds it to auth_methods via onFormChange', async () => {
      const { screen, lastFormChange } = await mountForm({ app: 'kongManager', model: createModel({ auth_methods: [] }) })

      await screen.getByTestId('auth-method-checkbox-bearer').click({ force: true })

      await expect.poll(() => lastFormChange().config.auth_methods).toContain('bearer')
    })

    it('turns the session switch on when session is in the model', async () => {
      const { screen } = await mountForm({ app: 'kongManager', model: createModel({ auth_methods: ['bearer', 'session'] }) })

      await expect.element(screen.getByTestId('session-management-switch')).toBeChecked()
    })

    it('toggling the session switch off removes session without affecting other methods', async () => {
      const { screen, lastFormChange } = await mountForm({ app: 'kongManager', model: createModel({ auth_methods: ['bearer', 'session'] }) })

      await forceClick(screen.getByTestId('session-management-switch'))

      await expect.poll(() => lastFormChange().config.auth_methods).toEqual(['bearer'])
    })

    it('unchecking all methods with session on yields auth_methods: ["session"]', async () => {
      const { screen, lastFormChange } = await mountForm({ app: 'kongManager', model: createModel({ auth_methods: ['bearer', 'session'] }) })

      await screen.getByTestId('auth-method-checkbox-bearer').click({ force: true })

      await expect.poll(() => lastFormChange().config.auth_methods).toEqual(['session'])
    })
  })

  // ── H3: auth_methods must not be clobbered by unrelated edits (KM-4.2) ────

  describe('auth_methods stability', () => {
    it('editing an unrelated field preserves auth_methods from the model', async () => {
      const { screen, lastFormChange } = await mountForm({ model: createModel({ auth_methods: ['bearer', 'session'] }) })

      await screen.getByTestId('ff-config.issuer').fill('https://accounts.example.com')

      await expect.poll(() => lastFormChange().config.issuer).toBe('https://accounts.example.com')
      await expect.poll(() => lastFormChange().config.auth_methods).toEqual(['bearer', 'session'])
    })
  })

  // ── I: Edit mode pre-population ───────────────────────────────────────────

  describe('edit mode pre-population', () => {
    it('pre-populates issuer from the model', async () => {
      const { screen } = await mountForm({
        isEditing: true,
        model: createModel({ issuer: 'https://issuer.example.com' }),
      })

      await expect.element(screen.getByTestId('ff-config.issuer')).toHaveValue('https://issuer.example.com')
    })

    it('reflects saved auth_methods in the Kong Manager checkboxes', async () => {
      const { screen } = await mountForm({
        app: 'kongManager',
        isEditing: true,
        model: createModel({ auth_methods: ['bearer'] }),
      })

      await expect.element(screen.getByTestId('auth-method-checkbox-bearer')).toBeChecked()

      for (const value of AUTH_METHOD_VALUES.filter(m => m !== 'bearer')) {
        await expect.element(screen.getByTestId(`auth-method-checkbox-${value}`)).not.toBeChecked()
      }
    })

    it('pre-populates Authorization tab fields from the model', async () => {
      const { screen } = await mountForm({
        isEditing: true,
        model: createModel({ scopes_claim: ['email'] }),
      })

      await clickTab(screen, 'authorization')
      await expect.element(screen.getByTestId('ff-array-config.scopes_claim')).toBeVisible()
    })
  })

  // ── J: Redis partial (Advanced tab) ──────────────────────────────────────

  describe('redis partial', () => {
    it('shows redis-config-card in the Advanced tab', async () => {
      const { screen } = await mountForm()

      await clickTab(screen, 'advanced')
      // assert only 1 instance exists in advanced tab, make sure cluster_redis is not rendered with redis selector
      await expect.element(screen.getByTestId('redis-config-card')).toBeInTheDocument()
      await expect.poll(() => screen.getByTestId('redis-config-card').elements()).toHaveLength(1)
    })
  })

  // ── K: External documentation links ──────────────────────────────────────

  describe('external documentation links', () => {
    it('Common tab has link to OpenID Connect reference', async () => {
      const { screen } = await mountForm()

      await expect.element(screen.getByCss('a[href="https://developer.konghq.com/plugins/openid-connect/reference/"]'))
        .toBeVisible()
    })

    it('Authorization tab has link to authorization section', async () => {
      const { screen } = await mountForm()

      await clickTab(screen, 'authorization')
      await expect.element(screen.getByCss('a[href="https://developer.konghq.com/plugins/openid-connect/#authorization"]'))
        .toBeVisible()
    })

    it('Advanced tab has link to main OpenID Connect docs', async () => {
      const { screen } = await mountForm()

      await clickTab(screen, 'advanced')
      await expect.element(screen.getByCss('a[href="https://developer.konghq.com/plugins/openid-connect/"]'))
        .toBeVisible()
    })
  })
})
