import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { FieldError } from '@kong-ui-public/freeform'
import { createModel, mountForm, clickTab, waitFor, errorSummaryLink } from './test-utils/form'

describe('OpenidConnectForm', () => {
  // ── C: Tab structure ─────────────────────────────────────────────────────

  describe('tab structure', () => {
    it('renders three tab triggers: Common, Authorization, Advanced', async () => {
      const { screen } = await mountForm()

      await expect.element(screen.getByTestId('oidc-tab-common')).toBeVisible()
      await expect.element(screen.getByTestId('oidc-tab-common')).toHaveTextContent('Common')
      await expect.element(screen.getByTestId('oidc-tab-authorization')).toBeVisible()
      await expect.element(screen.getByTestId('oidc-tab-authorization')).toHaveTextContent('Authorization')
      await expect.element(screen.getByTestId('oidc-tab-advanced')).toBeVisible()
      await expect.element(screen.getByTestId('oidc-tab-advanced')).toHaveTextContent('Advanced')
    })

    it('shows Common tab content by default', async () => {
      const { screen } = await mountForm()

      // Common tab fields are visible without any click
      await expect.element(screen.getByTestId('ff-array-config.client_id')).toBeInTheDocument()
    })

    it('switches to Authorization tab content on click', async () => {
      const { screen } = await mountForm()

      await clickTab(screen, 'authorization')

      await expect.element(screen.getByTestId('ff-array-config.scopes_claim')).toBeInTheDocument()
    })

    it('switches to Advanced tab content on click', async () => {
      const { screen } = await mountForm()

      await clickTab(screen, 'advanced')

      await expect.element(screen.getByTestId('ff-config.authorization_endpoint')).toBeInTheDocument()
    })
  })

  describe('field errors in inactive tabs', () => {
    const errors: FieldError[] = [
      { path: 'config.client_id', message: 'required field missing' },
      { path: 'config.scopes_claim', message: 'unknown claim' },
      { path: 'config.authorization_endpoint', message: 'must be a URL' },
    ]

    it('matches the errors of the fields in inactive tabs', async () => {
      const { screen } = await mountForm({ fieldErrors: errors })

      await expect.element(screen.getByTestId('ff-array-config.scopes_claim')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-config.authorization_endpoint')).not.toBeInTheDocument()
      // A matched error links to its field
      for (const error of errors) {
        await expect.element(errorSummaryLink(screen, error.path)).toBeInTheDocument()
      }
    })

    it('switches to the tab of a field it reveals', async () => {
      const { screen } = await mountForm({ fieldErrors: errors })

      await errorSummaryLink(screen, 'config.scopes_claim').click()
      await expect.element(screen.getByTestId('ff-array-config.scopes_claim')).toBeVisible()
      await expect.element(screen.getByTestId('ff-field-errors-config.scopes_claim')).toHaveTextContent('unknown claim')

      await errorSummaryLink(screen, 'config.authorization_endpoint').click()
      await expect.element(screen.getByTestId('ff-config.authorization_endpoint')).toBeVisible()
      await expect.element(screen.getByTestId('ff-config.authorization_endpoint')).toHaveFocus()

      await errorSummaryLink(screen, 'config.client_id').click()
      await expect.element(screen.getByTestId('ff-array-config.client_id')).toBeVisible()
      await expect.element(screen.getByTestId('ff-config.authorization_endpoint')).not.toBeInTheDocument()
    })
  })

  // ── L: consumer_claim migration ───────────────────────────────────────────

  describe('consumer_claim → consumer_claims migration', () => {
    it('calls onFormChange with migrated consumer_claims on mount when consumer_claims is null', async () => {
      const { onFormChange } = await mountForm({
        model: createModel({
          consumer_claim: ['sub'],
          consumer_claims: null,
        }),
      })

      // Find the migration call: it's the one whose consumer_claims is a non-empty
      // array of arrays. Form @change emits also include consumer_claims (as null,
      // pulled straight from the model), so we have to filter by shape, not by
      // "is defined".
      await waitFor(() => {
        const migrationCall = onFormChange.mock.calls.find(
          (args: any[]) => Array.isArray(args[0]?.config?.consumer_claims)
            && args[0].config.consumer_claims.length > 0,
        )
        expect(migrationCall, 'migration call not found').not.toBeUndefined()
        expect(migrationCall![0].config.consumer_claims).toEqual([['sub']])
      })
    })

    it('does not overwrite existing consumer_claims', async () => {
      const { onFormChange } = await mountForm({
        model: createModel({
          consumer_claim: ['sub'],
          consumer_claims: [['username']],
        }),
      })

      for (const args of onFormChange.mock.calls) {
        if (args[0]?.config?.consumer_claims !== undefined) {
          expect(args[0].config.consumer_claims).toEqual([['username']])
        }
      }
    })

    it('does not call onFormChange for migration when consumer_claim is null', async () => {
      const { onFormChange } = await mountForm({
        model: createModel({
          consumer_claim: null,
          consumer_claims: null,
        }),
      })

      const hasMigrationCall = onFormChange.mock.calls.some(
        (args: any[]) => args[0]?.config?.consumer_claims != null,
      )
      expect(hasMigrationCall).toBe(false)
    })
  })

  // ── M: AIGW credential_claim ↔ credential_claims runtime swap ─────────────

  describe('credential_claim swap by AIGW min runtime version', () => {
    it('renders the deprecated credential_claim and hides credential_claims when minRuntimeVersion < 2.3 (fresh schema)', async () => {
      const { screen } = await mountForm({
        withCredentialClaims: true,
        minRuntimeVersion: '2.2',
      })

      await clickTab(screen, 'advanced')
      // Lifted out of shorthand_fields with the pre-deprecation default (old_default)
      await expect.element(screen.getByTestId('ff-array-config.credential_claim')).toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-array-config.credential_claims')).not.toBeInTheDocument()
    })

    it('reverse-migrates a saved credential_claims into credential_claim, and the migration survives user edits', async () => {
      const { screen, onFormChange } = await mountForm({
        withCredentialClaims: true,
        minRuntimeVersion: '2.2',
        model: createModel({
          issuer: 'https://issuer.example.com',
          credential_claim: null,
          credential_claims: [['account', 'id']],
        }),
      })

      // Guarantee at least one engine change so a pending reverse migration
      // flushes even if the mount produced no emission.
      await userEvent.type(screen.getByTestId('ff-config.issuer'), '-edited')

      await waitFor(() => {
        const migrationCall = onFormChange.mock.calls.find(
          (args: any[]) => Array.isArray(args[0]?.config?.credential_claim),
        )
        expect(migrationCall, 'reverse migration call not found').not.toBeUndefined()
        expect(migrationCall![0].config.credential_claim).toEqual(['account', 'id'])
        // A bare partial would let wholesale-replacing hosts (PluginEntityForm)
        // collapse the payload and wipe every other config field — the migration
        // must ship inside a full engine value, carrying the untouched fields.
        expect(migrationCall![0].config.auth_methods).toEqual(createModel().config.auth_methods)
        expect(migrationCall![0].config.audience_claim).toEqual(createModel().config.audience_claim)
        expect(migrationCall![0].config, 'no credential_claims may ship below 2.3').not.toHaveProperty('credential_claims')

        // The migration must also survive the next engine emission: the engine
        // re-seeds only through its model prop, so the patch has to reach the
        // engine-visible model — the FINAL post-edit emission keeps the claim.
        const lastCall = onFormChange.mock.lastCall![0]
        expect(lastCall.config.credential_claim).toEqual(['account', 'id'])
        expect(lastCall.config.issuer).toContain('issuer.example.com')
        expect(lastCall.config, 'no credential_claims may ship below 2.3').not.toHaveProperty('credential_claims')
      })
    })

    it('renders credential_claims and no credential_claim when minRuntimeVersion >= 2.3', async () => {
      const { screen } = await mountForm({
        withCredentialClaims: true,
        minRuntimeVersion: '2.3',
      })

      await clickTab(screen, 'advanced')
      await expect.element(screen.getByTestId('ff-array-config.credential_claims')).toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-array-config.credential_claim')).not.toBeInTheDocument()
    })

    it('fails open to the plural-only behavior when no minRuntimeVersion is set', async () => {
      const { screen } = await mountForm({ withCredentialClaims: true })

      await clickTab(screen, 'advanced')
      await expect.element(screen.getByTestId('ff-array-config.credential_claims')).toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-array-config.credential_claim')).not.toBeInTheDocument()
    })

    it('lifts credential_claim back into its old position, under consumer_optional', async () => {
      const { screen } = await mountForm({
        withCredentialClaims: true,
        minRuntimeVersion: '2.2',
      })

      await clickTab(screen, 'advanced')
      await expect.element(screen.getByTestId('ff-config.consumer_optional')).toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-array-config.credential_claim')).toBeInTheDocument()
      const claim = screen.getByTestId('ff-array-config.credential_claim').element()
      const optional = screen.getByTestId('ff-config.consumer_optional').element()
      // consumer_optional must render directly before the lifted field
      // (the fresh schema replaced the singular with the plural in place).
      expect(
        optional.compareDocumentPosition(claim) & Node.DOCUMENT_POSITION_FOLLOWING,
        'credential_claim renders after consumer_optional',
      ).not.toBe(0)
    })

    it('pre-fills the lifted credential_claim with the pre-deprecation default on create', async () => {
      // The draft already carries config keys (auth_methods), so the engine's
      // schema-default fill is skipped (hasValue) — the fill must be explicit.
      const { onFormChange } = await mountForm({
        withCredentialClaims: true,
        minRuntimeVersion: '2.2',
        model: createModel(),
      })

      await waitFor(() => {
        const fillCall = onFormChange.mock.calls.find(
          (args: any[]) => Array.isArray(args[0]?.config?.credential_claim),
        )
        expect(fillCall, 'default fill emission not found').not.toBeUndefined()
        expect(fillCall![0].config.credential_claim).toEqual(['sub'])
      })
    })

    it('stale schema (regular credential_claim, no credential_claims) still renders credential_claim below 2.3', async () => {
      const { screen } = await mountForm({ minRuntimeVersion: '2.2' })

      await clickTab(screen, 'advanced')
      await expect.element(screen.getByTestId('ff-array-config.credential_claim')).toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-array-config.credential_claims')).not.toBeInTheDocument()
    })
  })

  describe('credential_claim → credential_claims migration', () => {
    it('calls onFormChange with migrated credential_claims on mount when the schema has credential_claims', async () => {
      const { onFormChange } = await mountForm({
        withCredentialClaims: true,
        model: createModel({
          credential_claim: ['sub'],
          credential_claims: null,
        }),
      })

      await waitFor(() => {
        const migrationCall = onFormChange.mock.calls.find(
          (args: any[]) => Array.isArray(args[0]?.config?.credential_claims)
            && args[0].config.credential_claims.length > 0,
        )
        expect(migrationCall, 'migration call not found').not.toBeUndefined()
        expect(migrationCall![0].config.credential_claims).toEqual([['sub']])
      })
    })

    it('does not overwrite existing credential_claims', async () => {
      const { onFormChange } = await mountForm({
        withCredentialClaims: true,
        model: createModel({
          credential_claim: ['sub'],
          credential_claims: [['username']],
        }),
      })

      for (const args of onFormChange.mock.calls) {
        if (args[0]?.config?.credential_claims !== undefined) {
          expect(args[0].config.credential_claims).toEqual([['username']])
        }
      }
    })

    it('does not call onFormChange for migration when credential_claim is null', async () => {
      const { onFormChange } = await mountForm({
        withCredentialClaims: true,
        model: createModel({
          credential_claim: null,
          credential_claims: null,
        }),
      })

      const hasMigrationCall = onFormChange.mock.calls.some(
        (args: any[]) => args[0]?.config?.credential_claims != null,
      )
      expect(hasMigrationCall).toBe(false)
    })

    it('does not migrate when the schema has no credential_claims (stale ai-gateway schema)', async () => {
      const { onFormChange } = await mountForm({
        // Base fixture predates credential_claims — same as stale ai-gateway schemas.
        model: createModel({
          credential_claim: ['sub'],
          credential_claims: null,
        }),
      })

      const hasMigrationCall = onFormChange.mock.calls.some(
        (args: any[]) => args[0]?.config?.credential_claims != null,
      )
      expect(hasMigrationCall, 'must not submit unknown credential_claims field').toBe(false)
    })

    it('does not migrate when the singular is not formally deprecated (plural alone, no replaced_with)', async () => {
      const { onFormChange } = await mountForm({
        // A schema that carries credential_claims but does NOT mark
        // credential_claim as deprecated+replaced — the migration must not
        // second-guess the schema's own deprecation metadata.
        withUnmarkedCredentialClaims: true,
        model: createModel({
          credential_claim: ['sub'],
          credential_claims: null,
        }),
      })

      const hasMigrationCall = onFormChange.mock.calls.some(
        (args: any[]) => args[0]?.config?.credential_claims != null,
      )
      expect(hasMigrationCall, 'migration requires the deprecation metadata').toBe(false)
    })

    it('the migrated credential_claims survives user edits (engine re-seed)', async () => {
      // The engine re-seeds only through its model prop; without the patch
      // reaching the engine-visible model, the first user edit would emit the
      // stale engine state (credential_claims: null) over the migrated value.
      const { screen, onFormChange } = await mountForm({
        withCredentialClaims: true,
        model: createModel({
          issuer: 'https://issuer.example.com',
          credential_claim: ['sub'],
          credential_claims: null,
        }),
      })

      await userEvent.type(screen.getByTestId('ff-config.issuer'), '-edited')

      await waitFor(() => {
        const lastCall = onFormChange.mock.lastCall![0]
        expect(lastCall.config.credential_claims).toEqual([['sub']])
        expect(lastCall.config.issuer).toContain('issuer.example.com')
      })
    })

    it('mount migrations preserve root-level keys (e.g. a saved expressions record)', async () => {
      // handleFormChange replaces the engine-visible modelState wholesale — a
      // mount emission carrying only { config } would wipe every other root
      // key from the engine's state, silently dropping a saved expressions
      // record from the payload.
      const { screen, onFormChange } = await mountForm({
        withCredentialClaims: true,
        model: {
          ...createModel({
            issuer: 'https://issuer.example.com',
            credential_claim: ['sub'],
            credential_claims: null,
          }),
          expressions: { minute: 'req.size' },
        },
      })

      await userEvent.type(screen.getByTestId('ff-config.issuer'), '-edited')

      await waitFor(() => {
        const lastCall = onFormChange.mock.lastCall![0]
        expect(lastCall.expressions).toEqual({ minute: 'req.size' })
        expect(lastCall.config.credential_claims).toEqual([['sub']])
      })
    })
  })
})


// ── P: token_exchange jwks_uri conditional visibility (Advanced tab) ──────────

describe('token_exchange subject_token_issuers jwks_uri', () => {
  const issuerItem = {
    issuer_regex: 'https://issuer.example.com',
    verify_signature: false,
    jwks_uri: null,
    allowed_audiences: null,
  }

  it('hides jwks_uri while verify_signature is off and shows it when toggled on', async () => {
    const { screen } = await mountForm({
      model: createModel({
        token_exchange: {
          cache: { enabled: true },
          request: { audience: ['my-api'], scopes: null, empty_audience: false, empty_scopes: false },
          subject_token_issuers: [issuerItem],
        },
      }),
    })

    await clickTab(screen, 'advanced')

    await expect.element(screen.getByTestId('ff-config.token_exchange.subject_token_issuers.0.jwks_uri')).not.toBeVisible()

    await screen.getByTestId('ff-config.token_exchange.subject_token_issuers.0.verify_signature').click({ force: true })

    await expect.element(screen.getByTestId('ff-config.token_exchange.subject_token_issuers.0.jwks_uri')).toBeVisible()
  })
})

// ── Q: config.redis conditional visibility based on session_storage ────────────

describe('config.redis visibility based on session_storage', () => {
  it('hides config.redis when session_storage is not redis', async () => {
    const { screen } = await mountForm({
      model: createModel({ session_storage: 'cookie' }),
    })

    await clickTab(screen, 'advanced')

    await expect.element(screen.getByTestId('redis-config-card')).not.toBeVisible()
  })

  it('shows config.redis when session_storage is redis', async () => {
    const { screen } = await mountForm({
      model: createModel({ session_storage: 'redis' }),
    })

    await clickTab(screen, 'advanced')

    await expect.element(screen.getByTestId('redis-config-card')).toBeVisible()
  })

  it('shows config.redis after switching session_storage to redis', async () => {
    const { screen } = await mountForm({
      model: createModel({ session_storage: 'cookie' }),
    })

    await clickTab(screen, 'advanced')

    await expect.element(screen.getByTestId('redis-config-card')).not.toBeVisible()

    await screen.getByTestId('ff-config.session_storage').first().click()
    await screen.getByCss('[data-testid="select-item-redis"]:visible').click()

    await expect.element(screen.getByTestId('redis-config-card')).toBeVisible()
  })
})
