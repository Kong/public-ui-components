import { describe, expect, it } from 'vitest'
import { closest } from '@test-utils/browser'
import type { FieldError } from '@kong-ui-public/freeform'
import type { MountedForm } from './test-utils/form'
import { AUTH_METHOD_VALUES, createPrincipalsModel, mountForm, mountPrincipalsForm, clickTab, errorSummaryLink, DEFAULT_PRINCIPALS_MODEL } from './test-utils/form'

describe('OpenidConnectForm', () => {

  describe('field errors on the custom controls', () => {
    const authMethodsError: FieldError = { path: 'config.auth_methods', message: 'unsupported auth method' }

    it('shows an auth methods error on the multiselect and links to it (Konnect)', async () => {
      const { screen } = await mountForm({ fieldErrors: [authMethodsError] })

      const multiselect = await closest(screen.getByTestId('auth-methods-multiselect'), '.k-multiselect')
      await expect.element(multiselect).toHaveTextContent('unsupported auth method')
      await clickTab(screen, 'advanced')
      await errorSummaryLink(screen, 'config.auth_methods').click()
      await expect.element(screen.getByTestId('auth-methods-multiselect')).toBeVisible()
      const focusedMultiselect = await closest(screen.getByTestId('auth-methods-multiselect'), '.k-multiselect')
      await expect.element(focusedMultiselect.getByCss(':focus')).toBeInTheDocument()
    })

    it('shows an auth methods error below the checkboxes and links to them (Kong Manager)', async () => {
      const { screen } = await mountForm({ app: 'kongManager', fieldErrors: [authMethodsError] })

      await expect.element(screen.getByTestId('ff-field-errors-config.auth_methods')).toHaveTextContent('unsupported auth method')
      await clickTab(screen, 'advanced')
      await errorSummaryLink(screen, 'config.auth_methods').click()
      await expect.element(screen.getByTestId(`auth-method-checkbox-${AUTH_METHOD_VALUES[0]}`)).toHaveFocus()
    })

    it('shows the errors of an auth method below the checkboxes (Kong Manager)', async () => {
      const { screen } = await mountForm({
        app: 'kongManager',
        fieldErrors: [{ path: 'config.auth_methods.0', message: 'expected one of the auth methods' }],
      })

      await expect.element(screen.getByTestId('ff-field-errors-config.auth_methods')).toHaveTextContent('expected one of the auth methods')
    })

    describe('principals', () => {
      // Lookup on, so the settings are not disabled and a reveal can focus them. With a
      // claim, so the form doesn't prefill one, which would drop its errors.
      const lookupOnModel = (principals: Record<string, any> = {}) => createPrincipalsModel({
        principals: { ...DEFAULT_PRINCIPALS_MODEL, enabled: true, principal_claim: ['sub'], ...principals },
      })

      it('shows a directory error on the mode cards and links to them', async () => {
        const { screen } = await mountPrincipalsForm({
          fieldErrors: [{ path: 'config.principals.directory', message: 'directory not found' }],
        })

        await expect.element(screen.getByTestId('ff-field-errors-config.principals')).toHaveTextContent('directory not found')
        await errorSummaryLink(screen, 'config.principals.directory').click()
        await expect.element(screen.getByTestId('oidc-auth-mode-kong-identity')).toHaveFocus()
      })

      /**
       * The error summary reveals the first error on mount, which opens the lookup settings when it
       * is in them. Collapse them again, to check what shows while they are collapsed. (In Cypress,
       * `not.be.visible` passed on the first frame of the opening fade, while the opacity was 0.)
       */
      const collapseLookupSettings = async (screen: MountedForm['screen']) => {
        const settings = screen.getByCss('.principals-advanced-settings')
        await expect.element(settings.getByTestId('collapse-hidden-content')).toBeVisible()
        await settings.getByTestId('collapse-trigger-content').click()
        await expect.element(settings.getByTestId('collapse-hidden-content')).not.toBeVisible()
      }

      it('shows the principal lookup errors on their controls in the collapsed settings', async () => {
        const errors: FieldError[] = [
          { path: 'config.principals.enabled', message: 'enabled error' },
          { path: 'config.principals.principal_claim', message: 'length must be at least 1' },
          { path: 'config.principals.error_on_miss', message: 'error on miss error' },
          { path: 'config.principals.match_consumer', message: 'match consumer error' },
          { path: 'config.principals.match_consumer_groups', message: 'match consumer groups error' },
        ]
        const { screen } = await mountPrincipalsForm({ model: lookupOnModel(), fieldErrors: errors })
        await collapseLookupSettings(screen)

        await expect.element(screen.getByTestId('principals-token-claim')).not.toBeVisible()
        const tokenClaimInput = await closest(screen.getByTestId('principals-token-claim'), '.k-input')
        await expect.element(tokenClaimInput).toHaveTextContent('length must be at least 1')
        for (const path of ['enabled', 'error_on_miss', 'match_consumer', 'match_consumer_groups']) {
          await expect.element(screen.getByTestId(`ff-field-errors-config.principals.${path}`)).toHaveTextContent(`${path.replace(/_/g, ' ')} error`)
        }
        for (const error of errors) {
          await expect.element(errorSummaryLink(screen, error.path)).toBeInTheDocument()
        }
      })

      it('opens the collapsed settings to reveal a field in them', async () => {
        const { screen } = await mountPrincipalsForm({
          model: lookupOnModel(),
          fieldErrors: [
            { path: 'config.principals.match_consumer_groups', message: 'match consumer groups error' },
            { path: 'config.principals.principal_claim', message: 'length must be at least 1' },
          ],
        })
        await collapseLookupSettings(screen)

        await expect.element(screen.getByTestId('principals-match-consumer-groups')).not.toBeVisible()
        await errorSummaryLink(screen, 'config.principals.match_consumer_groups').click()
        await expect.element(screen.getByTestId('principals-match-consumer-groups')).toBeVisible()
        await expect.element(screen.getByTestId('principals-match-consumer-groups')).toHaveFocus()

        // From another tab, too
        await clickTab(screen, 'authorization')
        await errorSummaryLink(screen, 'config.principals.principal_claim').click()
        await expect.element(screen.getByTestId('principals-token-claim')).toBeVisible()
        await expect.element(screen.getByTestId('principals-token-claim')).toHaveFocus()
      })

      it('shows a custom identity name error on its input', async () => {
        const { screen } = await mountPrincipalsForm({
          model: lookupOnModel({ principal_by: 'my-identity', principal_claim: ['sub'] }),
          isEditing: true,
          fieldErrors: [{ path: 'config.principals.principal_by', message: 'unknown identity' }],
        })

        const identityInput = await closest(screen.getByTestId('principals-custom-identity-name'), '.k-input')
        await expect.element(identityInput).toHaveTextContent('unknown identity')
        await errorSummaryLink(screen, 'config.principals.principal_by').click()
        await expect.element(screen.getByTestId('principals-custom-identity-name')).toBeVisible()
        await expect.element(screen.getByTestId('principals-custom-identity-name')).toHaveFocus()
      })

      it('shows the jit errors on the cards and the claims input', async () => {
        const { screen } = await mountPrincipalsForm({
          withJit: true,
          model: lookupOnModel({ jit: { all_claims: false, claims: ['email'] } }),
          fieldErrors: [
            { path: 'config.principals.jit', message: 'claims should not be set when all_claims is true' },
            { path: 'config.principals.jit.claims', message: 'unsupported claims' },
            { path: 'config.principals.jit.claims.0', message: 'unknown claim' },
          ],
        })

        await expect.element(screen.getByTestId('ff-field-errors-config.principals.jit')).toHaveTextContent('claims should not be set when all_claims is true')
        // The input shows the claims as a whole, so it gets the errors of the items too
        const claimsInput = await closest(screen.getByTestId('principals-jit-claims'), '.k-input')
        await expect.element(claimsInput).toHaveTextContent('unsupported claims')
        await expect.element(claimsInput).toHaveTextContent('unknown claim')
        await errorSummaryLink(screen, 'config.principals.jit.claims').click()
        await expect.element(screen.getByTestId('principals-jit-claims')).toBeVisible()
        await expect.element(screen.getByTestId('principals-jit-claims')).toHaveFocus()
      })
    })
  })
})
