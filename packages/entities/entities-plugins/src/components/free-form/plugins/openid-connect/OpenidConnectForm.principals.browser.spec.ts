import { describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { h } from 'vue'
import { closest, mockRequest, renderComponent, waitForRequests } from '@test-utils/browser'
import { Form } from '@kong-ui-public/freeform'
import '@kong-ui-public/freeform/style.css'
import type { FieldError } from '@kong-ui-public/freeform'
import PrincipalLookupSettings from './PrincipalLookupSettings.vue'
import { KONG_IDENTITY_METHODS, createModel, createPrincipalsModel, createSchema, mountForm, mountPrincipalsForm, clickTab, waitFor, errorSummaryLink, forceClick, expandSettings, expandAdditionalSettings, DEFAULT_PRINCIPALS_MODEL, AUTH_METHOD_VALUES } from './test-utils/form'
import type { MountedForm } from './test-utils/form'

describe('OpenidConnectForm', () => {

  // ── N: Kong Identity Principals UI ─────────────────────────────────────────

  describe('Kong Identity principals section', () => {
    it('renders the mode radio cards and defaults to Kong Identity on create', async () => {
      const { screen } = await mountPrincipalsForm()

      await expect.element(screen.getByTestId('oidc-principals-section')).toBeVisible()
      await expect.element(await closest(screen.getByTestId('oidc-auth-mode-kong-identity'), '.k-radio')).toHaveClass('checked')
      await expect.element(await closest(screen.getByTestId('oidc-auth-mode-external'), '.k-radio')).not.toHaveClass('checked')
      await expect.element(screen.getByTestId('principals-directory-select')).toBeInTheDocument()
      // Plain common fields are replaced by the guided experience
      await expect.element(screen.getByTestId('ff-array-config.client_id')).not.toBeInTheDocument()
    })

    describe('an error on the authorization server', () => {
      const errors: FieldError[] = [{ path: 'config.issuer', message: 'required field missing' }]

      it('shows it on the select and links to it', async () => {
        const { screen } = await mountPrincipalsForm({ fieldErrors: errors })

        const select = await closest(screen.getByTestId('principals-directory-select'), '.k-select')
        await expect.element(select).toHaveTextContent('required field missing')
        await errorSummaryLink(screen, 'config.issuer').click()
        await expect.element(select.getByCss(':focus')).toBeInTheDocument()
      })

      it('switches back to the Common tab to reveal it', async () => {
        const { screen } = await mountPrincipalsForm({ fieldErrors: errors })
        await expect.element(screen.getByTestId('principals-directory-select')).toBeInTheDocument()

        await clickTab(screen, 'authorization')
        await expect.element(screen.getByTestId('principals-directory-select')).not.toBeInTheDocument()
        await errorSummaryLink(screen, 'config.issuer').click()
        const select = await closest(screen.getByTestId('principals-directory-select'), '.k-select')
        await expect.element(select.getByCss(':focus')).toBeInTheDocument()
      })
    })

    describe('errors on the clients', () => {
      const errors: FieldError[] = [
        { path: 'config.client_id.0', message: 'required field missing' },
        { path: 'config.client_id.1', message: 'required field missing' },
        { path: 'config.client_secret.1', message: 'required field missing' },
      ]
      // Two client rows, both empty
      const clients = { client_id: [null, null], client_secret: [null, null] }

      it('shows them on the Kong Identity client rows and links to them', async () => {
        const { screen } = await mountPrincipalsForm({
          formsConfig: { isKongIdentityAuthServersAvailable: false },
          model: createPrincipalsModel(clients),
          fieldErrors: errors,
        })

        await expect.poll(() => screen.getByTestId('principals-client-id-input').elements()).toHaveLength(2)
        await expect.element(await closest(screen.getByTestId('principals-client-id-input').nth(1), '.k-input')).toHaveTextContent('required field missing')
        for (const error of errors) {
          await expect.element(errorSummaryLink(screen, error.path)).toBeInTheDocument()
        }
        await errorSummaryLink(screen, 'config.client_secret.1').click()
        const secretInput = await closest(screen.getByTestId('principals-client-secret').nth(1), '.k-input')
        await expect.element(secretInput.getByCss('input')).toHaveFocus()
      })

      it('shows them on the External client rows and links to them', async () => {
        const { screen } = await mountPrincipalsForm({
          isEditing: true,
          model: createPrincipalsModel({ id: 'plugin-id', issuer: 'https://accounts.example.com', ...clients }),
          fieldErrors: errors,
        })

        await expect.poll(() => screen.getByTestId('external-client-id').elements()).toHaveLength(2)
        await expect.element(await closest(screen.getByTestId('external-client-secret').nth(1), '.k-input')).toHaveTextContent('required field missing')
        await errorSummaryLink(screen, 'config.client_id.1').click()
        await expect.element(screen.getByTestId('external-client-id').nth(1)).toHaveFocus()
      })

      it('moves the errors of the rows after a removed one along with them', async () => {
        const { screen } = await mountPrincipalsForm({
          formsConfig: { isKongIdentityAuthServersAvailable: false },
          model: createPrincipalsModel({ client_id: [null, null, null], client_secret: [null, null, null] }),
          fieldErrors: [
            { path: 'config.client_id.0', message: 'required field missing' },
            { path: 'config.client_id.2', message: 'required field missing' },
            { path: 'config.client_secret.2', message: 'required field missing' },
          ],
        })
        await expect.poll(() => screen.getByTestId('principals-client-id-input').elements()).toHaveLength(3)

        await screen.getByTestId('remove-client-action').first().click()
        await expect.poll(() => screen.getByTestId('principals-client-id-input').elements()).toHaveLength(2)
        // The first row's error goes with it; the third row's errors are now the second row's
        await expect.element(screen.getByTestId('ff-error-summary-item-config.client_id.0')).not.toBeInTheDocument()
        await expect.element(screen.getByTestId('ff-error-summary-item-config.client_id.2')).not.toBeInTheDocument()
        await expect.element(errorSummaryLink(screen, 'config.client_id.1')).toBeInTheDocument()
        await expect.element(errorSummaryLink(screen, 'config.client_secret.1')).toBeInTheDocument()
        await expect.element(await closest(screen.getByTestId('principals-client-secret').nth(1), '.k-input')).toHaveTextContent('required field missing')
      })

      it('drops the client errors once only an empty row is left', async () => {
        const issuerError = { path: 'config.issuer', message: 'required field missing' }
        const { screen } = await mountPrincipalsForm({
          formsConfig: { isKongIdentityAuthServersAvailable: false },
          model: createPrincipalsModel(clients),
          fieldErrors: [...errors, issuerError],
        })
        await expect.poll(() => screen.getByTestId('principals-client-id-input').elements()).toHaveLength(2)

        // The empty row left is no value at all, so nothing is wrong with it
        await screen.getByTestId('remove-client-action').first().click()
        await expect.poll(() => screen.getByTestId('principals-client-id-input').elements()).toHaveLength(1)
        await expect.element(screen.getByCss('[data-testid^="ff-error-summary-item-config.client_"]')).not.toBeInTheDocument()
        await expect.element(screen.getByTestId('ff-error-summary-item-config.issuer')).toBeInTheDocument()
      })

      it('switches back to the Common tab to reveal them', async () => {
        const { screen } = await mountPrincipalsForm({
          formsConfig: { isKongIdentityAuthServersAvailable: false },
          model: createPrincipalsModel(clients),
          fieldErrors: errors,
        })
        await expect.poll(() => screen.getByTestId('principals-client-id-input').elements()).toHaveLength(2)

        await clickTab(screen, 'advanced')
        await expect.element(screen.getByTestId('principals-client-id-input')).not.toBeInTheDocument()
        await errorSummaryLink(screen, 'config.client_id.1').click()
        await expect.element(screen.getByTestId('principals-client-id-input').nth(1)).toHaveFocus()
      })
    })

    it('does not render the section on Kong Manager even when the schema has principals', async () => {
      const { screen } = await mountForm({
        app: 'kongManager',
        withPrincipals: true,
        model: createPrincipalsModel(),
      })

      await expect.element(screen.getByTestId('oidc-principals-section')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-array-config.client_id')).toBeInTheDocument()
    })

    it('does not render the section when the schema has no principals record', async () => {
      const { screen } = await mountForm()

      await expect.element(screen.getByTestId('oidc-principals-section')).not.toBeInTheDocument()
    })

    it('never renders the bare principals record in the Advanced tab', async () => {
      const { screen } = await mountPrincipalsForm()

      await clickTab(screen, 'advanced')
      await expect.element(screen.getByTestId('ff-object-config.principals')).not.toBeInTheDocument()
    })

    it('auto-selects the Kong Identity auth methods (+ session) on create', async () => {
      const { onFormChange, lastFormChange } = await mountPrincipalsForm()

      await waitFor(() => {
        const call = onFormChange.mock.calls.find((args: any[]) => Array.isArray(args[0]?.config?.auth_methods))
        expect(call, 'auth methods call not found').not.toBeUndefined()
      })
      await expect.poll(() => [...lastFormChange().config.auth_methods].sort()).toEqual([...KONG_IDENTITY_METHODS, 'session'].sort())
    })

    it('switching to External selects all auth methods (+ session) and shows paired client inputs', async () => {
      const { screen, lastFormChange } = await mountPrincipalsForm()

      await screen.getByTestId('oidc-auth-mode-external').click({ force: true })

      await expect.element(screen.getByTestId('external-client-id')).toHaveAttribute('autocomplete', 'new-password')
      await expect.element(screen.getByTestId('external-client-secret')).toHaveAttribute('autocomplete', 'new-password')
      await expect.element(screen.getByTestId('external-client-secret')).toHaveAttribute('type', 'password')
      await expect.element(screen.getByTestId('ff-config.issuer')).toBeInTheDocument()

      await expect.poll(() => [...lastFormChange().config.auth_methods].sort()).toEqual([...AUTH_METHOD_VALUES, 'session'].sort())
      await expect.poll(() => lastFormChange().config.principals.enabled).toBe(false)
      await expect.poll(() => lastFormChange().config.principals.directory).toBe('default')
    })

    it('uses SecretInput for client secrets when opted in', async () => {
      const { screen } = await mountPrincipalsForm({ useSecretInput: true })

      await expect.element(screen.getByTestId('principals-client-secret')).toHaveAttribute('type', 'text')
      await expect.element(screen.getByTestId('principals-client-secret')).toHaveStyle('-webkit-text-security: disc')

      await screen.getByTestId('oidc-auth-mode-external').click({ force: true })
      await expect.element(screen.getByTestId('external-client-secret')).toHaveAttribute('type', 'text')
      await expect.element(screen.getByTestId('external-client-secret')).toHaveStyle('-webkit-text-security: disc')
    })

    it.each([false, true])('shows schema tooltips only on the first external client row (useSecretInput: %s)', async (useSecretInput) => {
      const { screen } = await mountPrincipalsForm({ useSecretInput })
      await screen.getByTestId('oidc-auth-mode-external').click({ force: true })
      await screen.getByTestId('add-external-client-action').click()

      for (const [name, description] of [['id', 'The client id(s)'], ['secret', 'The client secret.']]) {
        const inputs = screen.getByTestId(`external-client-${name}`)
        const first = await closest(inputs.first(), '.external-client-field')
        const second = await closest(inputs.nth(1), '.external-client-field')
        const paragraph = first.getByCss('.ff-label-tooltip-info p')
        await expect.element(paragraph).toHaveTextContent(description)
        await expect.element(paragraph).toHaveStyle({ margin: '0px' })
        await expect.element(second.getByCss('[role="tooltip"]')).not.toBeInTheDocument()
      }
    })

    it('adds and removes external client rows', async () => {
      const { screen } = await mountPrincipalsForm()

      await screen.getByTestId('oidc-auth-mode-external').click({ force: true })
      await screen.getByTestId('add-external-client-action').click()

      await expect.poll(() => screen.getByTestId('external-client-id').elements()).toHaveLength(2)

      await screen.getByTestId('remove-external-client-action').first().click()
      await expect.poll(() => screen.getByTestId('external-client-id').elements()).toHaveLength(1)
    })

    describe('keeps per-row state with its row when a middle row is removed', () => {
      const model = createPrincipalsModel({
        id: 'plugin-id',
        issuer: 'https://accounts.example.com',
        client_id: ['id-1', 'id-2', 'id-3'],
        client_secret: ['secret-1', 'secret-2', 'secret-3'],
      })

      it('for External client rows', async () => {
        const { screen } = await mountPrincipalsForm({ isEditing: true, model })
        await expect.poll(() => screen.getByTestId('external-client-secret').elements()).toHaveLength(3)

        await closest(screen.getByTestId('external-client-secret').nth(2), '.k-input')
          .then(input => input.getByCss('.mask-value-toggle-button').click())
        await expect.element(screen.getByTestId('external-client-secret').nth(2)).toHaveAttribute('type', 'text')
        await screen.getByTestId('remove-external-client-action').nth(1).click()
        await expect.poll(() => screen.getByTestId('external-client-secret').elements()).toHaveLength(2)

        await expect.element(screen.getByTestId('external-client-secret').nth(0)).toHaveValue('secret-1')
        await expect.element(screen.getByTestId('external-client-secret').nth(0)).toHaveAttribute('type', 'password')
        await expect.element(screen.getByTestId('external-client-secret').nth(1)).toHaveValue('secret-3')
        await expect.element(screen.getByTestId('external-client-secret').nth(1)).toHaveAttribute('type', 'text')
      })

      it('for Kong Identity client rows', async () => {
        const { screen } = await mountPrincipalsForm({
          formsConfig: { isKongIdentityAuthServersAvailable: false },
          model: createPrincipalsModel({ client_id: ['id-1', 'id-2', 'id-3'], client_secret: ['secret-1', 'secret-2', 'secret-3'] }),
        })
        await expect.poll(() => screen.getByTestId('principals-client-secret').elements()).toHaveLength(3)

        await closest(screen.getByTestId('principals-client-secret').nth(2), '.k-input')
          .then(input => input.getByCss('.mask-value-toggle-button').click())
        await expect.element(screen.getByTestId('principals-client-secret').nth(2)).toHaveAttribute('type', 'text')
        await screen.getByTestId('remove-client-action').nth(1).click()
        await expect.poll(() => screen.getByTestId('principals-client-secret').elements()).toHaveLength(2)

        await expect.element(screen.getByTestId('principals-client-secret').nth(0)).toHaveValue('secret-1')
        await expect.element(screen.getByTestId('principals-client-secret').nth(0)).toHaveAttribute('type', 'password')
        await expect.element(screen.getByTestId('principals-client-secret').nth(1)).toHaveValue('secret-3')
        await expect.element(screen.getByTestId('principals-client-secret').nth(1)).toHaveAttribute('type', 'text')
      })
    })

    it('on edit, restores the matching auth server + client from the API, infers Kong Identity mode, keeps saved auth_methods, and prefills issuer + client on selection', async () => {
      const { screen, onFormChange, lastFormChange, getAuthServers, getAuthServerClients } = await mountPrincipalsForm({
        isEditing: true,
        model: createPrincipalsModel({
          id: 'plugin-id',
          issuer: 'https://my-server.us.identity.konghq.com',
          auth_methods: ['bearer'],
          client_id: ['client-1-id'],
        }),
      }, [
        { id: 'server-1', name: 'My Auth Server', issuer: 'https://my-server.us.identity.konghq.com' },
        { id: 'server-2', name: 'Other Auth Server', issuer: 'https://other-server.us.identity.konghq.com' },
      ], [
        { id: 'client-1', name: 'My Client', client_id: 'client-1-id' },
      ])

      // The existing issuer matches server-1, so the select auto-restores it (no click
      // needed) and its clients are fetched — mode is inferred as Kong Identity, the saved
      // client_id stays selected, and the saved auth_methods must survive the edit-load.
      await waitForRequests(getAuthServers)
      await waitForRequests(getAuthServerClients)

      await expect.element(await closest(screen.getByTestId('oidc-auth-mode-kong-identity'), '.k-radio')).toHaveClass('checked')
      await expect.element(screen.getByTestId('principals-client-select')).toHaveValue('My Client')
      for (const args of onFormChange.mock.calls) {
        if (Array.isArray(args[0]?.config?.auth_methods)) {
          expect(args[0].config.auth_methods).toEqual(['bearer'])
        }
      }

      // Switching to a different server resets the client selection and prefills issuer;
      // picking a client from that server's freshly-fetched list prefills client_id
      await screen.getByTestId('principals-directory-select').click()
      await screen.getByTestId('select-item-server-2').click()

      await screen.getByTestId('principals-client-select').click()
      await screen.getByTestId('select-item-client-1-id').click()

      await expect.poll(() => lastFormChange().config.issuer).toBe('https://other-server.us.identity.konghq.com')
      await expect.poll(() => lastFormChange().config.client_id).toEqual(['client-1-id'])
    })

    it('ignores the clients of a previously selected server when its response arrives last', async () => {
      const { screen, getAuthServers } = await mountPrincipalsForm({}, [
        { id: 'server-1', name: 'Server One', issuer: 'https://one.us.identity.konghq.com' },
        { id: 'server-2', name: 'Server Two', issuer: 'https://two.us.identity.konghq.com' },
      ])
      await mockRequest({ method: 'get', url: '**/v1/auth-servers/server-1/clients', body: { data: [{ id: 'c1', name: 'Client One', client_id: 'client-one' }] }, delay: 800 })
      await mockRequest({ method: 'get', url: '**/v1/auth-servers/server-2/clients', body: { data: [{ id: 'c2', name: 'Client Two', client_id: 'client-two' }] }, delay: 50 })

      await expect.poll(() => getAuthServers.length).toBeGreaterThanOrEqual(1)

      await screen.getByTestId('principals-directory-select').click()
      await screen.getByTestId('select-item-server-1').click()
      await screen.getByTestId('principals-directory-select').click()
      await screen.getByTestId('select-item-server-2').click()

      // Server 1's slow response has arrived by now
      await new Promise(resolve => setTimeout(resolve, 1200))

      await screen.getByTestId('principals-client-select').click()
      await expect.element(screen.getByTestId('select-item-client-two')).toBeInTheDocument()
      await expect.element(screen.getByTestId('select-item-client-one')).not.toBeInTheDocument()
    })

    it('falls back to a free-text issuer input without auth servers access', async () => {
      const { screen } = await mountPrincipalsForm({ formsConfig: { isKongIdentityAuthServersAvailable: false } })

      await expect.element(screen.getByTestId('kong-identity-issuer-input')).toBeInTheDocument()
      await expect.element(screen.getByTestId('principals-directory-select')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('principals-client-id-input')).toHaveAttribute('autocomplete', 'new-password')
      await expect.element(screen.getByTestId('principals-client-secret')).toHaveAttribute('autocomplete', 'new-password')
    })

    it('infers External mode from a non-Kong-Identity issuer on edit', async () => {
      const { screen } = await mountPrincipalsForm({
        isEditing: true,
        model: createPrincipalsModel({
          id: 'plugin-id',
          issuer: 'https://accounts.example.com',
          auth_methods: ['bearer'],
        }),
      })

      await expect.element(await closest(screen.getByTestId('oidc-auth-mode-external'), '.k-radio')).toHaveClass('checked')
      await expect.element(screen.getByTestId('external-client-id')).toBeInTheDocument()
    })

    it('infers Kong Identity mode from an identity.konghq issuer on edit and keeps saved auth_methods', async () => {
      const { screen, onFormChange } = await mountPrincipalsForm({
        isEditing: true,
        model: createPrincipalsModel({
          id: 'plugin-id',
          issuer: 'https://my-server.us.identity.konghq.com',
          auth_methods: ['bearer'],
        }),
      })

      await expect.element(await closest(screen.getByTestId('oidc-auth-mode-kong-identity'), '.k-radio')).toHaveClass('checked')

      // Edit-load must not reset the saved auth_methods
      for (const args of onFormChange.mock.calls) {
        if (Array.isArray(args[0]?.config?.auth_methods)) {
          expect(args[0].config.auth_methods).toEqual(['bearer'])
        }
      }
    })

    it('adopts the host-resolved principals directory name on create', async () => {
      const { onFormChange } = await mountPrincipalsForm({ formsConfig: { principalsDirectoryName: 'my-directory' } })

      await waitFor(() => {
        const call = onFormChange.mock.calls.find((args: any[]) => args[0]?.config?.principals?.directory === 'my-directory')
        expect(call, 'directory adoption call not found').not.toBeUndefined()
      })
    })

    it('adopts the host-resolved principals directory name when the model has no principals record', async () => {
      const { onFormChange } = await mountPrincipalsForm({
        model: createModel(),
        aiManager: true,
        emptyFieldValue: 'undefined',
        formsConfig: { principalsDirectoryName: 'my-directory' },
      })

      await waitFor(() => {
        const call = onFormChange.mock.calls.find((args: any[]) => args[0]?.config?.principals?.directory === 'my-directory')
        expect(call, 'directory adoption call not found').not.toBeUndefined()
      })
    })

    it('resets client_id/client_secret to null (not an array) when the auth server changes', async () => {
      const { screen, lastFormChange, getAuthServers } = await mountPrincipalsForm({
        model: createPrincipalsModel({
          client_id: ['old-client'],
          client_secret: ['old-secret'],
        }),
      }, [
        { id: 'server-1', name: 'My Auth Server', issuer: 'https://my-server.us.identity.konghq.com' },
      ])

      await expect.poll(() => getAuthServers.length).toBeGreaterThanOrEqual(1)

      await screen.getByTestId('principals-directory-select').click()
      await screen.getByTestId('select-item-server-1').click()

      await expect.poll(() => lastFormChange().config.client_id).toBeNull()
      await expect.poll(() => lastFormChange().config.client_secret).toBeNull()
    })

    it('caches and restores client_id, client_secret, and issuer when toggling between Kong Identity and External', async () => {
      const { screen } = await mountPrincipalsForm({ formsConfig: { isKongIdentityAuthServersAvailable: false } })

      await screen.getByTestId('kong-identity-issuer-input').fill('https://my-issuer.example.com')
      await screen.getByTestId('principals-client-id-input').fill('kong-client-id')
      await screen.getByTestId('principals-client-secret').fill('kong-client-secret')

      await screen.getByTestId('oidc-auth-mode-external').click({ force: true })

      // Entering External mode for the first time starts blank...
      await expect.element(screen.getByTestId('external-client-id')).toHaveValue('')
      await expect.element(screen.getByTestId('external-client-secret')).toHaveValue('')
      await expect.element(screen.getByTestId('ff-config.issuer')).toHaveValue('')

      await screen.getByTestId('external-client-id').fill('external-client-id')
      await screen.getByTestId('external-client-secret').fill('external-client-secret')
      await screen.getByTestId('ff-config.issuer').fill('https://external-issuer.example.com')

      await screen.getByTestId('oidc-auth-mode-kong-identity').click({ force: true })

      // ...and toggling back to Kong Identity restores what was entered there before leaving.
      await expect.element(screen.getByTestId('kong-identity-issuer-input')).toHaveValue('https://my-issuer.example.com')
      await expect.element(screen.getByTestId('principals-client-id-input')).toHaveValue('kong-client-id')
      await expect.element(screen.getByTestId('principals-client-secret')).toHaveValue('kong-client-secret')

      await screen.getByTestId('oidc-auth-mode-external').click({ force: true })

      // External's own entries are restored too, not cleared a second time.
      await expect.element(screen.getByTestId('external-client-id')).toHaveValue('external-client-id')
      await expect.element(screen.getByTestId('external-client-secret')).toHaveValue('external-client-secret')
      await expect.element(screen.getByTestId('ff-config.issuer')).toHaveValue('https://external-issuer.example.com')
    })

    it('keeps empty client fields empty when toggling between Kong Identity and External', async () => {
      const { screen, lastFormChange } = await mountPrincipalsForm({ formsConfig: { isKongIdentityAuthServersAvailable: false } })
      await expect.element(screen.getByTestId('principals-client-id-input')).toBeInTheDocument()

      const expectEmptyClients = async () => {
        // The inputs show an empty field as one empty row; the model keeps it empty, not `[null]`
        await expect.poll(() => lastFormChange().config.client_id ?? null).toBeNull()
        await expect.poll(() => lastFormChange().config.client_secret ?? null).toBeNull()
      }

      await screen.getByTestId('oidc-auth-mode-external').click({ force: true })
      await expect.element(screen.getByTestId('external-client-id')).toBeInTheDocument()
      await expectEmptyClients()

      await screen.getByTestId('oidc-auth-mode-kong-identity').click({ force: true })
      await expect.element(screen.getByTestId('principals-client-id-input')).toBeInTheDocument()
      await expectEmptyClients()

      await screen.getByTestId('oidc-auth-mode-external').click({ force: true })
      await expect.element(screen.getByTestId('external-client-id')).toBeInTheDocument()
      await expectEmptyClients()
    })
  })

  // ── O: Principal lookup settings ───────────────────────────────────────────

  describe('principal lookup settings', () => {
    it('renders the principal lookup and the additional settings as two labelled sections, in that order', async () => {
      const { screen } = await mountPrincipalsForm()

      await expect.element(screen.getByTestId('principals-lookup-settings').getByTestId('collapse-trigger-content'))
        .toHaveTextContent('Configure principal lookup')
      await expect.element(screen.getByTestId('principals-additional-settings').getByTestId('collapse-trigger-content'))
        .toHaveTextContent('Configure additional settings')

      // The additional settings follow the principal lookup
      const lookup = screen.getByTestId('principals-lookup-settings')
      await expect.element(lookup).toBeInTheDocument()
      await expect.poll(() => {
        for (let sibling = lookup.element().nextElementSibling; sibling; sibling = sibling.nextElementSibling) {
          if (sibling.matches('[data-testid="principals-additional-settings"]')) {
            return true
          }
        }
        return false
      }).toBe(true)
    })

    it('keeps the principal lookup fields in the first section and the auth methods in the second', async () => {
      const { screen } = await mountPrincipalsForm()

      const lookup = screen.getByTestId('principals-lookup-settings')
      await expect.element(lookup.getByTestId('principals-lookup-method')).toBeInTheDocument()
      await expect.element(lookup.getByTestId('principals-match-consumer-groups')).toBeInTheDocument()
      await expect.element(lookup.getByTestId('auth-methods-multiselect')).not.toBeInTheDocument()
      await expect.element(lookup.getByTestId('session-radio-use')).not.toBeInTheDocument()

      const additional = screen.getByTestId('principals-additional-settings')
      await expect.element(additional.getByTestId('auth-methods-multiselect')).toBeInTheDocument()
      await expect.element(additional.getByTestId('session-radio-use')).toBeInTheDocument()
      await expect.element(additional.getByTestId('principals-lookup-method')).not.toBeInTheDocument()
    })

    it('reveals the fields of each section only once that section is expanded', async () => {
      const { screen } = await mountPrincipalsForm()

      // Both sections start collapsed
      await expect.element(screen.getByTestId('principals-lookup-method')).not.toBeVisible()
      await expect.element(screen.getByTestId('auth-methods-multiselect')).not.toBeVisible()

      await expandSettings(screen)
      await expect.element(screen.getByTestId('principals-lookup-method')).toBeVisible()
      await expect.element(screen.getByTestId('auth-methods-multiselect')).not.toBeVisible()

      await expandAdditionalSettings(screen)
      await expect.element(screen.getByTestId('auth-methods-multiselect')).toBeVisible()
      await expect.element(screen.getByTestId('session-radio-use')).toBeVisible()
    })

    it('restricts the multiselect to the 4 Kong Identity methods in Kong Identity mode', async () => {
      const { screen } = await mountPrincipalsForm()

      await expandAdditionalSettings(screen)
      await screen.getByTestId('auth-methods-multiselect').click()
      for (const method of KONG_IDENTITY_METHODS) {
        await expect.element(screen.getByCss(`[data-testid="multiselect-item-${method}"]`)).toBeInTheDocument()
      }
      await expect.element(screen.getByCss('[data-testid="multiselect-item-authorization_code"]')).not.toBeInTheDocument()
    })

    // The section description belongs to the toggle, not to the method select
    // below it: it says what the lookup does, not how it matches.
    it('describes the lookup under its toggle, above the fields it reveals', async () => {
      const { screen } = await mountPrincipalsForm()

      await expandSettings(screen)
      const description = screen.getByTestId('principals-lookup-description')
      await expect.element(description).toBeVisible()
      await expect.element(description).toHaveTextContent('queries Kong Identity for the subject principal')
      await expect.poll(() => {
        for (let sibling = description.element().nextElementSibling; sibling; sibling = sibling.nextElementSibling) {
          if (sibling.querySelector('[data-testid="principals-lookup-method"]')) {
            return true
          }
        }
        return false
      }).toBe(true)
    })

    // The failure choice governs the subject principal and the actors alike, so it
    // leads the section: the fields below it all concern the subject alone.
    it('puts the lookup-failure choice above the subject-only fields', async () => {
      const { screen } = await mountPrincipalsForm()

      await expandSettings(screen)
      const group = await closest(screen.getByTestId('principals-error-on-miss-true'), '.principals-field-group')
      const next = group.element().nextElementSibling
      expect(next?.querySelector('[data-testid="principals-token-claim"]') ?? null).not.toBeNull()
    })

    // The claim is the first thing the user picks; the method only says what the
    // claim's value is matched against.
    it('puts the token claim input above the lookup method select', async () => {
      const { screen } = await mountPrincipalsForm()

      await expandSettings(screen)
      const group = await closest(screen.getByTestId('principals-token-claim'), '.principals-field-group')
      const first = group.element().querySelector('[data-testid="principals-token-claim"], [data-testid="principals-lookup-method"]')
      expect(first?.getAttribute('data-testid')).toBe('principals-token-claim')
    })

    it('enabling principal lookup flips config.principals.enabled', async () => {
      const { screen, lastFormChange } = await mountPrincipalsForm()

      await expandSettings(screen)
      await forceClick(screen.getByTestId('use-principal-lookup'))

      await expect.poll(() => lastFormChange().config.principals.enabled).toBe(true)
    })

    // The switch's label is a real `<label for>`, so its text is part of the
    // control's hit area. A nested KLabel used to make it a `<label>` inside a
    // `<label>`, which silently dropped that.
    it('flips config.principals.enabled when the toggle label text is clicked', async () => {
      const { screen, lastFormChange } = await mountPrincipalsForm()

      await expandSettings(screen)
      await screen.getByTestId('principals-lookup-label').click()
      await expect.element(screen.getByTestId('use-principal-lookup')).toBeChecked()

      await expect.poll(() => lastFormChange().config.principals.enabled).toBe(true)
    })

    // The info icon sits inside that same label: it opens the tooltip and must
    // not double as a way to flip the switch.
    it('does not flip the toggle when its info icon is clicked', async () => {
      const { screen } = await mountPrincipalsForm()

      await expandSettings(screen)
      await expect.element(screen.getByTestId('use-principal-lookup')).not.toBeChecked()
      const labelParent = page.elementLocator(screen.getByTestId('principals-lookup-label').element().parentElement!)
      await labelParent.getByCss('.tooltip-trigger-icon').click()
      await expect.element(screen.getByTestId('use-principal-lookup')).not.toBeChecked()
    })

    it('pre-fills the default `sub` token claim into the model when none is set', async () => {
      const { screen, lastFormChange } = await mountPrincipalsForm()

      await expandSettings(screen)
      await expect.element(screen.getByTestId('principals-token-claim')).toHaveValue('sub')

      await expect.poll(() => lastFormChange().config.principals.principal_claim).toEqual(['sub'])
    })

    it('keeps a saved token claim instead of pre-filling it', async () => {
      const { screen } = await mountPrincipalsForm({
        isEditing: true,
        model: createPrincipalsModel({
          principals: { ...DEFAULT_PRINCIPALS_MODEL, principal_claim: ['user', 'employee_id'] },
        }),
      })

      await expandSettings(screen)
      await expect.element(screen.getByTestId('principals-token-claim')).toHaveValue('user.employee_id')
    })

    // A real create carries no `principals` record: the schema marks it optional
    // with no default of its own, and AI Manager mounts this form with an empty
    // config whenever the auth strategy type switches to OIDC. The other cases
    // here mount with the record already filled in, which hid this.
    for (const emptyFieldValue of ['null', 'undefined'] as const) {
      it(`fills in the lookup defaults when the model has no principals record (emptyFieldValue: '${emptyFieldValue}')`, async () => {
        const { screen, lastFormChange } = await mountPrincipalsForm({ model: createModel(), emptyFieldValue })

        await expandSettings(screen)
        await expect.element(screen.getByTestId('principals-token-claim')).toHaveValue('sub')
        await forceClick(screen.getByTestId('use-principal-lookup'))

        await expect.poll(() => lastFormChange().config.principals).toMatchObject({
          enabled: true,
          directory: 'default',
          error_on_miss: true,
          match_consumer: true,
          match_consumer_groups: true,
          principal_claim: ['sub'],
        })
      })
    }

    // Switching AI Manager's auth strategy type away from OIDC and back remounts
    // this form on the config entered so far.
    it('keeps the principals config already on a new record and fills in only what is missing', async () => {
      const { screen, lastFormChange } = await mountPrincipalsForm({
        model: createModel({ principals: { principal_claim: ['email'], match_consumer: false } }),
      })

      await expandSettings(screen)
      await expect.element(screen.getByTestId('principals-token-claim')).toHaveValue('email')
      await forceClick(screen.getByTestId('use-principal-lookup'))

      await expect.poll(() => lastFormChange().config.principals).toMatchObject({
        enabled: true,
        error_on_miss: true,
        match_consumer: false,
        match_consumer_groups: true,
        principal_claim: ['email'],
      })
    })

    // The `jit` record is seeded by the section's own prefill, which needs the
    // `principals` record to exist first: a create that arrives with a populated
    // config but no principals record is the AI Manager path.
    it('prefills jit when the model has no principals record', async () => {
      const { screen, lastFormChange } = await mountPrincipalsForm({ withJit: true, model: createModel() })

      await expandSettings(screen)
      await expect.element(screen.getByTestId('principals-jit-all-claims')).toBeChecked()

      await expect.poll(() => lastFormChange().config.principals.jit).toEqual({ all_claims: true, claims: null })
    })

    it('does not pre-fill the token claim when editing a record that has none', async () => {
      const { screen, onFormChange } = await mountPrincipalsForm({ isEditing: true })

      await expandSettings(screen)
      await expect.element(screen.getByTestId('principals-token-claim')).toHaveValue('')

      // Edit-load must leave the saved (unset) claim alone rather than dirtying the form
      await waitFor(() => {
        for (const args of onFormChange.mock.calls) {
          expect(args[0]?.config?.principals?.principal_claim ?? null).toBeNull()
        }
      })
    })

    it('does not re-prefill the token claim after the user clears it', async () => {
      const { screen, lastFormChange } = await mountPrincipalsForm()

      await expandSettings(screen)
      await forceClick(screen.getByTestId('use-principal-lookup'))
      await screen.getByTestId('principals-token-claim').clear()
      await expect.element(screen.getByTestId('principals-token-claim')).toHaveValue('')

      await expect.poll(() => lastFormChange().config.principals.principal_claim).toBeNull()
    })

    it('writes the token claim as a dot-notation path array', async () => {
      const { screen, lastFormChange } = await mountPrincipalsForm()

      await expandSettings(screen)
      await forceClick(screen.getByTestId('use-principal-lookup'))
      await screen.getByTestId('principals-token-claim').clear()
      await screen.getByTestId('principals-token-claim').fill('user.employee_id')

      await expect.poll(() => lastFormChange().config.principals.principal_claim).toEqual(['user', 'employee_id'])
    })

    it('treats escaped periods in the token claim as literal dots', async () => {
      const { screen, lastFormChange } = await mountPrincipalsForm()

      await expandSettings(screen)
      await forceClick(screen.getByTestId('use-principal-lookup'))
      await screen.getByTestId('principals-token-claim').clear()
      await screen.getByTestId('principals-token-claim').fill('workload\\.id')

      await expect.poll(() => lastFormChange().config.principals.principal_claim).toEqual(['workload.id'])
    })

    it('unsets the token claim (null, not []) when the input is cleared', async () => {
      const { screen, lastFormChange } = await mountPrincipalsForm({
        model: createPrincipalsModel({
          principals: { ...DEFAULT_PRINCIPALS_MODEL, principal_claim: ['user'] },
        }),
      })

      await expandSettings(screen)
      await forceClick(screen.getByTestId('use-principal-lookup'))
      await screen.getByTestId('principals-token-claim').clear()

      await expect.poll(() => lastFormChange().config.principals.principal_claim).toBeNull()
    })

    it('shows the custom identity name input only for the custom claim lookup method', async () => {
      const { screen } = await mountPrincipalsForm()

      await expandSettings(screen)
      await forceClick(screen.getByTestId('use-principal-lookup'))
      await expect.element(screen.getByTestId('principals-custom-identity-name')).not.toBeInTheDocument()

      await screen.getByTestId('principals-lookup-method').click()
      await screen.getByTestId('select-item-custom-identity').click()

      await expect.element(screen.getByTestId('principals-custom-identity-name')).toBeInTheDocument()
    })

    it('toggles linked consumers and consumer groups independently', async () => {
      const { screen, lastFormChange } = await mountPrincipalsForm()

      await expandSettings(screen)
      await forceClick(screen.getByTestId('use-principal-lookup'))
      await screen.getByTestId('principals-match-consumer').click({ force: true })

      // Consumer groups stays enabled and keeps its own value
      await expect.element(screen.getByTestId('principals-match-consumer-groups')).toBeEnabled()
      await expect.element(screen.getByTestId('principals-match-consumer-groups')).toBeChecked()

      await expect.poll(() => lastFormChange().config.principals.match_consumer).toBe(false)
      await expect.poll(() => lastFormChange().config.principals.match_consumer_groups).toBe(true)

      await screen.getByTestId('principals-match-consumer-groups').click({ force: true })

      await expect.poll(() => lastFormChange().config.principals.match_consumer).toBe(false)
      await expect.poll(() => lastFormChange().config.principals.match_consumer_groups).toBe(false)
    })

    it('shows the DP version alert when a data plane is older than 3.15', async () => {
      const { screen } = await mountPrincipalsForm({ formsConfig: { dataPlaneVersions: ['3.14.1.0', '3.15.0.0'] } })

      await expandSettings(screen)
      await expect.element(screen.getByTestId('oidc-principals-dp-version-alert')).toBeVisible()
    })

    it('hides the DP version alert when all data planes are 3.15+', async () => {
      const { screen } = await mountPrincipalsForm({ formsConfig: { dataPlaneVersions: ['3.15.0.0', '3.16.0.0'] } })

      await expandSettings(screen)
      await expect.element(screen.getByTestId('oidc-principals-dp-version-alert')).not.toBeInTheDocument()
    })

    it('shows the principals creation guide when lookup is on and the host resolved it visible', async () => {
      const { screen } = await mountPrincipalsForm({ formsConfig: { principalsCreationGuideVisible: true } })

      await expandSettings(screen)
      await forceClick(screen.getByTestId('use-principal-lookup'))
      await expect.element(screen.getByTestId('principals-create-guide')).toBeVisible()
    })
  })

  // ── P: Just-in-time principal provisioning (principals.jit) ─────────────────

  describe('just-in-time principal provisioning (principals.jit)', () => {
    // The jit fields follow the principal lookup toggle, so anything that
    // interacts with them mounts with lookup already on.
    const lookupOnModel = (jit: Record<string, any> | null = null) => createPrincipalsModel({
      principals: { ...DEFAULT_PRINCIPALS_MODEL, enabled: true, jit },
    })

    it('renders in gateway-manager when the schema carries jit', async () => {
      const { screen } = await mountPrincipalsForm({ withJit: true })

      await expandSettings(screen)
      await expect.element(screen.getByTestId('principals-jit-all-claims')).toBeInTheDocument()
    })

    it('renders in ai-manager when the schema carries jit', async () => {
      const { screen } = await mountPrincipalsForm({ withJit: true, aiManager: true })

      await expandSettings(screen)
      await expect.element(screen.getByTestId('principals-jit-all-claims')).toBeInTheDocument()
    })

    it('does not render, and leaves the model alone, when the schema has no principals.jit record (schema not rolled out)', async () => {
      const { screen, lastFormChange } = await mountPrincipalsForm()

      await expandSettings(screen)
      await expect.element(screen.getByTestId('principals-jit-all-claims')).not.toBeInTheDocument()

      await expect.poll(() => lastFormChange().config.principals.jit).toBeNull()
    })

    it('disables the radios while the principal lookup toggle is off', async () => {
      const { screen } = await mountPrincipalsForm({ withJit: true })

      await expandSettings(screen)
      await expect.element(screen.getByTestId('principals-jit-all-claims')).toBeDisabled()
      await expect.element(screen.getByTestId('principals-jit-subset-claims')).toBeDisabled()
      await expect.element(screen.getByTestId('principals-jit-custom-claims')).toBeDisabled()

      await forceClick(screen.getByTestId('use-principal-lookup'))
      await expect.element(screen.getByTestId('principals-jit-all-claims')).toBeEnabled()
      await expect.element(screen.getByTestId('principals-jit-subset-claims')).toBeEnabled()
      await expect.element(screen.getByTestId('principals-jit-custom-claims')).toBeEnabled()
    })

    it('renders the radios but disabled when the runtime is below 2.3', async () => {
      const { screen } = await mountPrincipalsForm({
        isEditing: true,
        withJit: true,
        aiManager: true,
        minRuntimeVersion: '2.2',
        model: lookupOnModel({ all_claims: false, claims: null }),
      })

      await expect.element(screen.getByTestId('principals-jit-all-claims')).toBeDisabled()
      await expect.element(screen.getByTestId('principals-jit-subset-claims')).toBeDisabled()
      await expect.element(screen.getByTestId('principals-jit-custom-claims')).toBeDisabled()
    })

    it('renders the radios enabled when the runtime meets 2.3', async () => {
      const { screen } = await mountPrincipalsForm({
        isEditing: true,
        withJit: true,
        aiManager: true,
        minRuntimeVersion: '2.3',
        model: lookupOnModel({ all_claims: false, claims: null }),
      })

      await expect.element(screen.getByTestId('principals-jit-all-claims')).toBeEnabled()
      await expect.element(screen.getByTestId('principals-jit-subset-claims')).toBeEnabled()
      await expect.element(screen.getByTestId('principals-jit-custom-claims')).toBeEnabled()
    })

    // A real create hands the form no draft, so the engine fills the whole model
    // from schema defaults first — including `jit: { all_claims: false }`. The
    // prefill has to win over that fill, not just over a missing record.
    it('prefills share-all-claims on a blank create, over the schema-default fill', async () => {
      const { screen, lastFormChange } = await mountPrincipalsForm({ withJit: true, model: {} })

      await expandSettings(screen)
      await expect.element(screen.getByTestId('principals-jit-all-claims')).toBeChecked()
      await expect.element(screen.getByTestId('principals-jit-subset-claims')).not.toBeChecked()
      await expect.element(screen.getByTestId('principals-jit-custom-claims')).not.toBeChecked()
      await expect.element(screen.getByTestId('principals-jit-claims')).not.toBeInTheDocument()

      await expect.poll(() => lastFormChange().config.principals.jit).toEqual({ all_claims: true, claims: null })
    })

    // Switching the auth mode tears down and recreates the lookup settings, so a
    // setup-time prefill in that component would re-apply over the user's choice.
    it('keeps the sub-and-iss choice across an auth mode switch on create', async () => {
      const { screen, lastFormChange } = await mountPrincipalsForm({ withJit: true, model: {} })

      await expandSettings(screen)
      await forceClick(screen.getByTestId('principals-jit-subset-claims'))

      await screen.getByTestId('oidc-auth-mode-external').click({ force: true })
      await expandSettings(screen)
      await expect.element(screen.getByTestId('principals-jit-all-claims')).not.toBeChecked()
      await expect.element(screen.getByTestId('principals-jit-subset-claims')).toBeChecked()

      await expect.poll(() => lastFormChange().config.principals.jit).toEqual({ all_claims: false, claims: null })
    })

    it('prefills share-all-claims when the host draft carries no jit record', async () => {
      const { screen, lastFormChange } = await mountPrincipalsForm({ withJit: true })

      await expandSettings(screen)
      await expect.element(screen.getByTestId('principals-jit-all-claims')).toBeChecked()
      await expect.element(screen.getByTestId('principals-jit-subset-claims')).not.toBeChecked()
      await expect.element(screen.getByTestId('principals-jit-custom-claims')).not.toBeChecked()

      await expect.poll(() => lastFormChange().config.principals.jit).toEqual({ all_claims: true, claims: null })
    })

    // Below 2.3 all controls are disabled, so a prefilled record would be
    // config the user cannot undo on a runtime that does not understand it.
    it('does not prefill while the version lock is on', async () => {
      const { screen, lastFormChange } = await mountPrincipalsForm({ withJit: true, aiManager: true, minRuntimeVersion: '2.2' })

      await expandSettings(screen)
      await expect.element(screen.getByTestId('principals-jit-all-claims')).not.toBeChecked()
      await expect.element(screen.getByTestId('principals-jit-subset-claims')).not.toBeChecked()
      await expect.element(screen.getByTestId('principals-jit-custom-claims')).not.toBeChecked()
      await expect.element(screen.getByTestId('principals-jit-claims')).not.toBeInTheDocument()

      await expect.poll(() => lastFormChange().config.principals.jit).toBeNull()
    })

    it('prefills share-all-claims when editing a plugin saved before jit existed', async () => {
      const { screen, lastFormChange } = await mountPrincipalsForm({
        isEditing: true,
        withJit: true,
        model: createPrincipalsModel(),
      })

      await expandSettings(screen)
      await expect.element(screen.getByTestId('principals-jit-all-claims')).toBeChecked()

      await expect.poll(() => lastFormChange().config.principals.jit).toEqual({ all_claims: true, claims: null })
    })

    it('custom claims radio shows the input, stash-restores the list, and subset writes claims: null', async () => {
      const { screen, lastFormChange } = await mountPrincipalsForm({ withJit: true, model: lookupOnModel() })

      await expandSettings(screen)
      await screen.getByTestId('principals-jit-custom-claims').click({ force: true })
      await expect.element(screen.getByTestId('principals-jit-claims')).toBeVisible()
      await expect.element(screen.getByTestId('principals-jit-claims')).toHaveValue('')
      await screen.getByTestId('principals-jit-claims').fill('suba, issa')

      await expect.poll(() => lastFormChange().config.principals.jit).toEqual({ all_claims: false, claims: ['suba', 'issa'] })

      // Leaving custom nulls the claims and hides the input…
      await screen.getByTestId('principals-jit-subset-claims').click({ force: true })
      await expect.element(screen.getByTestId('principals-jit-claims')).not.toBeInTheDocument()

      await expect.poll(() => lastFormChange().config.principals.jit).toEqual({ all_claims: false, claims: null })

      // …a second leave-custom click must not clobber the stash (the claims
      // are already empty, so there is nothing new to cache)…
      await screen.getByTestId('principals-jit-all-claims').click({ force: true })
      await screen.getByTestId('principals-jit-subset-claims').click({ force: true })

      await expect.poll(() => lastFormChange().config.principals.jit).toEqual({ all_claims: false, claims: null })

      // …and returning to custom restores what was typed
      await screen.getByTestId('principals-jit-custom-claims').click({ force: true })
      await expect.element(screen.getByTestId('principals-jit-claims')).toBeVisible()
      await expect.element(screen.getByTestId('principals-jit-claims')).toHaveValue('suba, issa')

      await expect.poll(() => lastFormChange().config.principals.jit).toEqual({ all_claims: false, claims: ['suba', 'issa'] })
    })

    it('keeps the custom radio selected while its input is empty (payload stays subset-shaped)', async () => {
      const { screen, lastFormChange } = await mountPrincipalsForm({ withJit: true, model: lookupOnModel() })

      await expandSettings(screen)
      await screen.getByTestId('principals-jit-custom-claims').click({ force: true })
      await expect.element(screen.getByTestId('principals-jit-custom-claims')).toBeChecked()
      await expect.element(screen.getByTestId('principals-jit-claims')).toBeVisible()
      await expect.element(screen.getByTestId('principals-jit-claims')).toHaveValue('')

      await expect.poll(() => lastFormChange().config.principals.jit).toEqual({ all_claims: false, claims: null })

      // Selecting subset explicitly is what flips the choice back
      await screen.getByTestId('principals-jit-subset-claims').click({ force: true })
      await expect.element(screen.getByTestId('principals-jit-subset-claims')).toBeChecked()
      await expect.element(screen.getByTestId('principals-jit-custom-claims')).not.toBeChecked()
      await expect.element(screen.getByTestId('principals-jit-claims')).not.toBeInTheDocument()
    })

    it('writes comma-separated claims as a string array and nulls them when cleared', async () => {
      const { screen, lastFormChange } = await mountPrincipalsForm({ withJit: true, model: lookupOnModel() })

      await expandSettings(screen)
      await screen.getByTestId('principals-jit-custom-claims').click({ force: true })
      await screen.getByTestId('principals-jit-claims').fill('sub, email')

      await expect.poll(() => lastFormChange().config.principals.jit.claims).toEqual(['sub', 'email'])

      await screen.getByTestId('principals-jit-claims').clear()

      await expect.poll(() => lastFormChange().config.principals.jit.claims).toBeNull()
    })

    it('keeps a saved jit record on edit instead of prefilling over it', async () => {
      const { screen, lastFormChange } = await mountPrincipalsForm({
        isEditing: true,
        withJit: true,
        model: lookupOnModel({ all_claims: false, claims: ['email'] }),
      })

      await expandSettings(screen)
      await expect.element(screen.getByTestId('principals-jit-custom-claims')).toBeChecked()
      await expect.element(screen.getByTestId('principals-jit-claims')).toHaveValue('email')

      await expect.poll(() => lastFormChange().config.principals.jit).toEqual({ all_claims: false, claims: ['email'] })

      // Leaving custom nulls the list; returning to custom restores it
      await screen.getByTestId('principals-jit-all-claims').click({ force: true })
      await screen.getByTestId('principals-jit-custom-claims').click({ force: true })

      await expect.poll(() => lastFormChange().config.principals.jit).toEqual({ all_claims: false, claims: ['email'] })
    })
  })

  // ── Q: Delegated principals (principals.actors) ─────────────────────────────

  describe('delegated principals (principals.actors)', () => {
    // The actors fields follow the principal lookup toggle, so anything that
    // interacts with them mounts with lookup already on.
    const lookupOnModel = (actors: Record<string, any> | null = null) => createPrincipalsModel({
      principals: { ...DEFAULT_PRINCIPALS_MODEL, enabled: true, ...(actors ? { actors } : {}) },
    })

    // Open the block and add `extraRows` rows on top of the one it starts with.
    const enableActors = async (screen: MountedForm['screen'], extraRows = 0) => {
      await expandSettings(screen)
      await forceClick(screen.getByTestId('principals-actors-enabled'))
      for (let i = 0; i < extraRows; i++) {
        await screen.getByTestId('add-actor-source-action').click()
      }
    }

    // Every row's select keeps its items in the DOM, so pick from the open one.
    const selectSourceType = async (screen: MountedForm['screen'], row: number, type: 'client_id' | 'claim' | 'act_chain') => {
      await screen.getByTestId('principals-actors-source-type').nth(row).click()
      await screen.getByCss(`[data-testid="select-item-${type}"]:visible`).click()
    }

    const sourcesErrors = (screen: MountedForm['screen']) => screen.getByTestId('ff-field-errors-config.principals.actors.sources')

    it('does not render, and leaves the model alone, when the schema has no actors record', async () => {
      const { screen, lastFormChange } = await mountPrincipalsForm({ model: lookupOnModel() })

      await expandSettings(screen)
      await expect.element(screen.getByTestId('principals-actors-enabled')).not.toBeInTheDocument()

      await expect.poll(() => lastFormChange().config.principals.actors ?? null).toBeNull()
    })

    it('renders in gateway-manager when the schema carries actors', async () => {
      const { screen } = await mountPrincipalsForm({ withActors: true })

      await expandSettings(screen)
      await expect.element(screen.getByTestId('principals-actors-enabled')).toBeInTheDocument()
    })

    it('renders in ai-manager when the schema carries actors', async () => {
      const { screen } = await mountPrincipalsForm({ withActors: true, aiManager: true })

      await expandSettings(screen)
      await expect.element(screen.getByTestId('principals-actors-enabled')).toBeInTheDocument()
    })

    // The gateway rejects actors.enabled without principals.enabled, so the
    // toggle is inert until principal lookup is on.
    it('disables the toggle while the principal lookup toggle is off', async () => {
      const { screen } = await mountPrincipalsForm({ withActors: true })

      await expandSettings(screen)
      await expect.element(screen.getByTestId('principals-actors-enabled')).toBeDisabled()

      await forceClick(screen.getByTestId('use-principal-lookup'))
      await expect.element(screen.getByTestId('principals-actors-enabled')).toBeEnabled()
    })

    it('renders the toggle but disabled when the runtime is below 2.4', async () => {
      const { screen } = await mountPrincipalsForm({
        isEditing: true,
        withActors: true,
        aiManager: true,
        minRuntimeVersion: '2.3',
        model: lookupOnModel(),
      })

      await expect.element(screen.getByTestId('principals-actors-enabled')).toBeDisabled()
    })

    it('renders the toggle enabled when the runtime meets 2.4', async () => {
      const { screen } = await mountPrincipalsForm({
        isEditing: true,
        withActors: true,
        aiManager: true,
        minRuntimeVersion: '2.4',
        model: lookupOnModel(),
      })

      await expect.element(screen.getByTestId('principals-actors-enabled')).toBeEnabled()
    })

    // Same as the lookup toggle above: the label text is part of the switch's
    // hit area.
    it('flips the actors toggle when its label text is clicked', async () => {
      const { screen, lastFormChange } = await mountPrincipalsForm({ withActors: true, model: lookupOnModel() })

      await expandSettings(screen)
      await screen.getByTestId('principals-actors-label').click()
      await expect.element(screen.getByTestId('principals-actors-enabled')).toBeChecked()

      await expect.poll(() => lastFormChange().config.principals.actors.enabled).toBe(true)
    })

    // A locked toggle stays locked from its label too, not just from the switch.
    it('does not flip the actors toggle from its label while the version lock disables it', async () => {
      const { screen } = await mountPrincipalsForm({
        isEditing: true,
        withActors: true,
        aiManager: true,
        minRuntimeVersion: '2.3',
        model: lookupOnModel(),
      })

      await expandSettings(screen)
      await expect.element(screen.getByTestId('principals-actors-enabled')).toBeDisabled()
      // `force`, because Playwright doesn't click a disabled control's label
      await screen.getByTestId('principals-actors-label').click({ force: true })
      await expect.element(screen.getByTestId('principals-actors-enabled')).not.toBeChecked()
    })

    // `actor` is the gateway's word and `Look up actor principals` is the
    // toggle's, so the section states the link in plain sight under it. Asserted
    // because it is the only place the two terms are tied together outside a
    // tooltip.
    it('explains that an actor is a delegated principal, visibly rather than in a tooltip', async () => {
      const { screen } = await mountPrincipalsForm({ withActors: true, model: lookupOnModel() })

      await enableActors(screen)
      await expect.element(screen.getByTestId('principals-actors-description')).toBeVisible()
      await expect.element(screen.getByTestId('principals-actors-description'))
        .toHaveTextContent('delegated to act for the authenticated subject principal')
    })

    // The record is optional and never prefilled: it only exists once the user
    // turns the block on, and it opens with one row to fill in.
    it('leaves the record absent until the toggle creates it, with one source row', async () => {
      const { screen, lastFormChange } = await mountPrincipalsForm({ withActors: true, model: lookupOnModel() })

      await expandSettings(screen)
      await expect.element(screen.getByTestId('principals-actors-source-type')).not.toBeInTheDocument()

      await expect.poll(() => lastFormChange().config.principals.actors ?? null).toBeNull()

      await forceClick(screen.getByTestId('principals-actors-enabled'))
      await expect.poll(() => screen.getByTestId('principals-actors-source-type').elements()).toHaveLength(1)

      await expect.poll(() => lastFormChange().config.principals.actors.enabled).toBe(true)
      await expect.poll(() => lastFormChange().config.principals.actors.sources).toHaveLength(1)
    })

    it('adds source rows up to the schema maximum of 5 and removes them again', async () => {
      const { screen } = await mountPrincipalsForm({ withActors: true, model: lookupOnModel() })

      await enableActors(screen, 4)
      await expect.poll(() => screen.getByTestId('principals-actors-source-type').elements()).toHaveLength(5)
      await expect.element(screen.getByTestId('add-actor-source-action')).toBeDisabled()

      await screen.getByTestId('remove-actor-source-action').first().click()
      await expect.poll(() => screen.getByTestId('principals-actors-source-type').elements()).toHaveLength(4)
      await expect.element(screen.getByTestId('add-actor-source-action')).toBeEnabled()
    })

    it('shows the claim input only for a claim source and writes a dot-notation path', async () => {
      const { screen, lastFormChange } = await mountPrincipalsForm({ withActors: true, model: lookupOnModel() })

      await enableActors(screen)
      await expect.element(screen.getByTestId('principals-actors-source-claim')).not.toBeInTheDocument()

      await selectSourceType(screen, 0, 'claim')
      await expect.element(screen.getByTestId('principals-actors-source-claim')).toBeVisible()
      await screen.getByTestId('principals-actors-source-claim').fill('agent\\.id.sub')

      await expect.poll(() => lastFormChange().config.principals.actors.sources[0]).toMatchObject({
        type: 'claim',
        claim: ['agent.id', 'sub'],
      })

      // The claim is rejected for any other type, so it never rides along
      await selectSourceType(screen, 0, 'client_id')
      await expect.element(screen.getByTestId('principals-actors-source-claim')).not.toBeInTheDocument()

      await expect.poll(() => lastFormChange().config.principals.actors.sources[0].claim ?? null).toBeNull()
    })

    it('shows max depth only for an act chain source, seeded with the schema default', async () => {
      const { screen, lastFormChange } = await mountPrincipalsForm({ withActors: true, model: lookupOnModel() })

      await enableActors(screen)
      await expect.element(screen.getByTestId('principals-actors-source-max-depth')).not.toBeInTheDocument()

      await selectSourceType(screen, 0, 'act_chain')
      await expect.element(screen.getByTestId('principals-actors-source-max-depth')).toHaveValue(5)

      await expect.poll(() => lastFormChange().config.principals.actors.sources[0].max_depth).toBe(5)

      await screen.getByTestId('principals-actors-source-max-depth').fill('3')

      await expect.poll(() => lastFormChange().config.principals.actors.sources[0].max_depth).toBe(3)

      await selectSourceType(screen, 0, 'client_id')
      await expect.element(screen.getByTestId('principals-actors-source-max-depth')).not.toBeInTheDocument()
    })

    it('flags a second client ID source before the gateway does', async () => {
      const { screen } = await mountPrincipalsForm({ withActors: true, model: lookupOnModel() })

      await enableActors(screen, 1)
      await selectSourceType(screen, 0, 'client_id')
      await expect.element(sourcesErrors(screen)).not.toBeInTheDocument()

      await selectSourceType(screen, 1, 'client_id')
      await expect.element(sourcesErrors(screen)).toHaveTextContent("Only one 'client_id' token claim source is allowed.")

      // Multiple claim sources are allowed, so switching one clears the error
      await selectSourceType(screen, 1, 'claim')
      await expect.element(sourcesErrors(screen)).not.toBeInTheDocument()
    })

    // One source is the common case, and the list can't go empty while the block
    // is on, so the last row offers nothing to remove.
    it('hides the remove button once a single source row is left', async () => {
      const { screen, lastFormChange } = await mountPrincipalsForm({ withActors: true, model: lookupOnModel() })

      await enableActors(screen, 1)
      await expect.poll(() => screen.getByTestId('remove-actor-source-action').elements()).toHaveLength(2)

      await screen.getByTestId('remove-actor-source-action').first().click()
      await expect.poll(() => screen.getByTestId('principals-actors-source-type').elements()).toHaveLength(1)
      await expect.element(screen.getByTestId('remove-actor-source-action')).not.toBeInTheDocument()

      await expect.poll(() => lastFormChange().config.principals.actors.sources).toHaveLength(1)
    })

    // Unreachable from the UI now that the last row stays, but a record saved
    // through decK or the API can still arrive with none.
    it('asks for at least one source when a saved record has none', async () => {
      const { screen } = await mountPrincipalsForm({
        isEditing: true,
        withActors: true,
        model: lookupOnModel({ enabled: true, principal_by: null, sources: null }),
      })

      await expandSettings(screen)
      await expect.element(screen.getByTestId('principals-actors-source-type')).not.toBeInTheDocument()
      await expect.element(sourcesErrors(screen)).toHaveTextContent('Add at least one actor source')
    })

    // An absent `principal_by` means the actors inherit the subject's lookup, so
    // the dropdown states that choice instead of leaving it to an empty input.
    it('starts the actor lookup method on inherit and reveals the name only for custom', async () => {
      const { screen, lastFormChange } = await mountPrincipalsForm({ withActors: true, model: lookupOnModel() })

      await enableActors(screen)
      await expect.element(screen.getByTestId('principals-actors-principal-by-method')).toBeInTheDocument()
      await expect.element(screen.getByTestId('principals-actors-principal-by')).not.toBeInTheDocument()

      await expect.poll(() => lastFormChange().config.principals.actors.principal_by ?? null).toBeNull()

      await screen.getByTestId('principals-actors-principal-by-method').click()
      await screen.getByCss('[data-testid="select-item-custom"]:visible').click()
      await expect.element(screen.getByTestId('principals-actors-principal-by')).toBeVisible()
      await screen.getByTestId('principals-actors-principal-by').fill('Agent_ID')

      await expect.poll(() => lastFormChange().config.principals.actors.principal_by).toBe('Agent_ID')

      // Going back to inherit unsets the name rather than shipping the last one typed
      await screen.getByTestId('principals-actors-principal-by-method').click()
      await screen.getByCss('[data-testid="select-item-inherit"]:visible').click()
      await expect.element(screen.getByTestId('principals-actors-principal-by')).not.toBeInTheDocument()

      await expect.poll(() => lastFormChange().config.principals.actors.principal_by).toBeNull()
    })

    it('restores a saved record on edit and clears the rows when turned back off', async () => {
      const { screen, lastFormChange } = await mountPrincipalsForm({
        isEditing: true,
        withActors: true,
        model: lookupOnModel({
          enabled: true,
          principal_by: 'Agent_ID',
          sources: [{ type: 'claim', claim: ['agent', 'id'], max_depth: null }],
        }),
      })

      await expandSettings(screen)
      await expect.element(screen.getByTestId('principals-actors-enabled')).toBeChecked()
      await expect.element(screen.getByTestId('principals-actors-source-claim')).toHaveValue('agent.id')
      await expect.element(screen.getByTestId('principals-actors-principal-by')).toHaveValue('Agent_ID')

      await forceClick(screen.getByTestId('principals-actors-enabled'))
      await expect.element(screen.getByTestId('principals-actors-source-type')).not.toBeInTheDocument()

      await expect.poll(() => lastFormChange().config.principals.actors).toMatchObject({
        enabled: false,
        sources: null,
        principal_by: null,
      })

      // Turning it back on in the same session restores what was entered
      await forceClick(screen.getByTestId('principals-actors-enabled'))
      await expect.element(screen.getByTestId('principals-actors-source-claim')).toHaveValue('agent.id')

      await expect.poll(() => lastFormChange().config.principals.actors.principal_by).toBe('Agent_ID')
      await expect.poll(() => lastFormChange().config.principals.actors.sources[0].claim).toEqual(['agent', 'id'])
    })

    it('shows the actors errors of a failed save on their own controls', async () => {
      const { screen } = await mountPrincipalsForm({
        isEditing: true,
        withActors: true,
        model: lookupOnModel({
          enabled: true,
          principal_by: 'Agent_ID',
          sources: [{ type: 'claim', claim: ['agent'], max_depth: null }],
        }),
        fieldErrors: [
          { path: 'config.principals.actors', message: 'sources is required when enabled' },
          { path: 'config.principals.actors.sources.0.claim', message: 'unknown claim' },
          { path: 'config.principals.actors.principal_by', message: 'unknown identity' },
        ],
      })

      await expect.element(screen.getByTestId('ff-field-errors-config.principals.actors'))
        .toHaveTextContent('sources is required when enabled')
      const claimInput = await closest(screen.getByTestId('principals-actors-source-claim'), '.k-input')
      await expect.element(claimInput).toHaveTextContent('unknown claim')
      const principalByInput = await closest(screen.getByTestId('principals-actors-principal-by'), '.k-input')
      await expect.element(principalByInput).toHaveTextContent('unknown identity')
    })
  })
})

// ── R: The additional settings collapse without the principal lookup one ──────

// `showPrincipalsFields` has no call site yet — it always defaults to true — so
// the host slot's independence from the principal lookup content is covered on
// the component itself.
describe('PrincipalLookupSettings without the principal lookup content', () => {
  const renderLookupSettings = (showPrincipalsFields: boolean) => renderComponent(() => h(
    Form,
    { schema: createSchema(true), data: createPrincipalsModel() },
    {
      default: () => h(
        PrincipalLookupSettings,
        { showPrincipalsFields },
        { default: () => h('div', { 'data-testid': 'hosted-advanced-settings' }, 'auth methods') },
      ),
    },
  ))

  it('renders both collapses while the principal lookup content is shown', async () => {
    const screen = await renderLookupSettings(true)

    await expect.element(screen.getByTestId('principals-lookup-settings')).toBeInTheDocument()
    await expect.element(screen.getByTestId('principals-additional-settings')).toBeInTheDocument()
  })

  it('drops the principal lookup collapse but keeps the additional settings one', async () => {
    const screen = await renderLookupSettings(false)

    await expect.element(screen.getByTestId('principals-lookup-settings')).not.toBeInTheDocument()
    await expect.element(screen.getByTestId('principals-additional-settings')).toBeInTheDocument()

    await expandAdditionalSettings(screen)
    await expect.element(screen.getByTestId('hosted-advanced-settings')).toBeVisible()
  })
})
