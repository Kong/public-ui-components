import { describe, expect, it, vi, beforeEach } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { Locator } from 'vitest/browser'
import { ref, shallowRef } from 'vue'
import { cloneDeep } from 'lodash-es'
import { closest, mockRequest, renderComponent, waitForRequests } from '@test-utils/browser'
import { FORMS_CONFIG } from '../../const'
import OpenidConnectForm from './OpenidConnectForm.vue'
import type { FieldError, FormSchema } from '@kong-ui-public/freeform'
import { REDIS_PARTIAL_INFO } from '../../const'
import { FEATURE_FLAGS, USE_SECRET_INPUT_KEY } from '../../../../constants'
import { PLUGIN_CONTEXT_KEY } from '../../plugin-context'
import { PLUGIN_FORM_FIELD_ERRORS } from '../../field-errors/context'
import schemaOidc from '../../../../../fixtures/schemas/oidc'

// ─── Constants ────────────────────────────────────────────────────────────────

// The 8 credential auth methods; `session` is presented separately (radio group on
// Konnect, switch on Kong Manager) but still stored in config.auth_methods.
const AUTH_METHOD_VALUES = [
  'authorization_code',
  'bearer',
  'client_credentials',
  'password',
  'introspection',
  'userinfo',
  'kong_oauth2',
  'refresh_token',
] as const

const AUTH_METHOD_LABELS: Record<typeof AUTH_METHOD_VALUES[number], string> = {
  authorization_code: 'Authorization code flow',
  bearer: 'Bearer access token',
  client_credentials: 'Client credentials grant',
  password: 'Passwords grant',
  introspection: 'Introspection',
  userinfo: 'UserInfo',
  kong_oauth2: 'Kong OAuth',
  refresh_token: 'Refresh token',
}

const KONG_IDENTITY_METHODS = ['bearer', 'client_credentials', 'introspection', 'userinfo']

// `config.shorthand_fields` holds deprecated aliases the backend keeps in sync with their
// canonical fields (see PluginEntityForm.vue's stripUnknownConfigFields). They live in a
// separate array from `fields[]`, so the free-form renderer never builds `ff-*` testids for
// them. Derive the expected testids from the fixture itself rather than hand-maintaining
// the ~30-entry list.
const SHORTHAND_FIELD_TEST_IDS = (() => {
  const configField = ((schemaOidc as any).fields as any[]).find(f => 'config' in f)
  return (configField.config.shorthand_fields as any[]).map((entry) => {
    const [name, def] = Object.entries(entry)[0] as [string, any]
    const prefix = def.type === 'array' ? 'ff-array-config' : 'ff-config'
    return `${prefix}.${name}`
  })
})()

// Testids for Common tab fields. Array fields render as ArrayField → `ff-array-{path}`;
// scalar fields render as `ff-{path}`.
const COMMON_FIELD_PATHS = ['ff-array-config.client_id', 'ff-array-config.client_secret', 'ff-config.issuer'] as const

// All Authorization tab fields are arrays → `ff-array-{path}`
const AUTH_FIELD_PATHS = [
  'ff-array-config.scopes_claim',
  'ff-array-config.scopes_required',
  'ff-array-config.audience_claim',
  'ff-array-config.audience_required',
  'ff-array-config.roles_claim',
  'ff-array-config.roles_required',
  'ff-array-config.groups_claim',
  'ff-array-config.groups_required',
  'ff-array-config.authenticated_groups_claim',
] as const

// ─── Schema fixtures ──────────────────────────────────────────────────────────

// `config.principals` from the API Gateway 3.15 OIDC schema. The base fixture predates
// 3.15, so principals-specific tests append it to the config record.
const PRINCIPALS_SCHEMA_FIELD = {
  principals: {
    description: 'Configuration for Kong Identity principal hydration after token verification.',
    required: true,
    type: 'record',
    fields: [
      { directory: { default: 'default', description: 'The Kong Identity directory instance to look up against.', match: '^[a-zA-Z0-9_-]+$', type: 'string' } },
      { enabled: { default: false, description: 'When true, query Kong Identity to map a Principal after token verification.', type: 'boolean' } },
      { error_on_miss: { default: true, description: 'When true (default), return 401 on principal lookup miss.', type: 'boolean' } },
      { match_consumer: { default: true, description: 'Load the Consumer attached to the matched Principal.', type: 'boolean' } },
      { match_consumer_groups: { default: true, description: 'Load Consumer Groups attached to the matched Principal.', type: 'boolean' } },
      { principal_by: { description: 'Custom identity name for a type=custom Kong Identity lookup.', len_min: 1, required: false, type: 'string' } },
      { principal_claim: { description: 'Token claim to use for the Kong Identity lookup.', elements: { len_min: 1, type: 'string' }, len_min: 1, required: false, type: 'array' } },
    ],
  },
}

// `config.principals.jit` as the gateway ships it: a required record whose
// `claims` is unset (never `[]`, len_min is 1) and must stay unset while
// `all_claims` is true. `min_ai_gateway_version` is the AI Gateway variant's
// annotation — the same family credential_claims uses — which locks the fields
// below 2.3; the gateway-manager view of the schema drops it.
const JIT_SCHEMA_FIELD = {
  jit: {
    description: "Token claims to share with the Kong Identity principal lookup. Kong Identity, not this plugin, decides whether the claims are used: a trusted IdP with JIT provisioning enabled in Konnect maps them onto a principal provisioned just in time. By default the lookup only carries the principal claim (e.g. 'sub') and no additional claims are shared.",
    min_ai_gateway_version: '2.3',
    required: true,
    type: 'record',
    fields: [
      { all_claims: { default: false, description: 'Send the full set of verified token claims with the Kong Identity principal lookup.', min_ai_gateway_version: '2.3', type: 'boolean' } },
      { claims: { description: 'Send only the named token claims with the Kong Identity principal lookup. The claims are picked from the same source the principal claim is read from. Set all_claims to send every verified claim instead.', elements: { len_min: 1, type: 'string' }, len_min: 1, min_ai_gateway_version: '2.3', required: false, type: 'array' } },
    ],
    entity_checks: [
      {
        conditional: {
          if_field: 'all_claims',
          if_match: { eq: true },
          then_field: 'claims',
          then_match: { len_max: 0 },
          then_err: 'claims should not be set when all_claims is true',
        },
      },
    ],
  },
}


const DEFAULT_PRINCIPALS_MODEL = {
  directory: 'default',
  enabled: false,
  error_on_miss: true,
  match_consumer: true,
  match_consumer_groups: true,
  principal_by: null,
  principal_claim: null,
  jit: null,
}

// The post-2.3 OIDC schema shape: `credential_claims` (string[][]) as a regular
// field, the deprecated `credential_claim` demoted to shorthand_fields (mirrors
// the kong-ee schema — including the old_default that predates the deprecation).
const CREDENTIAL_CLAIMS_SCHEMA_FIELD = {
  credential_claims: {
    description: 'The claims used to derive a virtual credential, for example to be consumed by the rate-limiting plugin, when consumer mapping is not used. Each entry represents a claim path inside the token payload. The paths are evaluated in order, and the first matching claim is used.',
    required: false,
    type: 'array',
    default: [['sub']],
    elements: {
      type: 'array',
      description: 'A path of strings representing the location of the claim in a nested object. For example, to map to `account.id`, set `[ "account", "id" ]`.',
      len_min: 1,
      elements: { type: 'string' },
    },
  },
}

const CREDENTIAL_CLAIM_SHORTHAND = {
  credential_claim: {
    type: 'array',
    elements: { type: 'string' },
    deprecation: {
      replaced_with: [{ path: ['credential_claims'] }],
      message: 'openid-connect: config.credential_claim is deprecated, please use config.credential_claims instead',
      removal_in_version: '4.0',
      old_default: ['sub'],
    },
  },
}

// Use the real OIDC fixture from the Kong Admin API as the FormSchema. The fixture
// is the raw API response shape (`{ fields, entity_checks, supported_partials }`);
// FormSchema additionally requires `type: 'record'` at the root. `PluginConfigurationForm`
// appends and distributes the entity checks of the plugin metadata itself.
const createSchema = (
  withPrincipals = false,
  withCredentialClaims = false,
  withUnmarkedCredentialClaims = false,
  withJit = false,
): FormSchema => {
  const raw: FormSchema = cloneDeep({ type: 'record', ...(schemaOidc as any) })
  if (withPrincipals) {
    const configField = (raw.fields as any[]).find(f => 'config' in f)
    const principals = cloneDeep(PRINCIPALS_SCHEMA_FIELD)
    if (withJit) {
      principals.principals.fields.push(cloneDeep(JIT_SCHEMA_FIELD) as any)
    }
    configField.config.fields.push(principals)
  }
  if (withCredentialClaims) {
    // Fresh shape: the plural replaces the deprecated singular IN PLACE (as
    // kong-ee does) and the singular is demoted to shorthand_fields with
    // replaced_with pointing at the plural.
    const configField = (raw.fields as any[]).find(f => 'config' in f)
    const fields = configField.config.fields as any[]
    const claimIndex = fields.findIndex(f => 'credential_claim' in f)
    fields.splice(claimIndex, 1, cloneDeep(CREDENTIAL_CLAIMS_SCHEMA_FIELD))
    configField.config.shorthand_fields.push(cloneDeep(CREDENTIAL_CLAIM_SHORTHAND))
  }
  if (withUnmarkedCredentialClaims) {
    // The plural field alone — a schema that carries credential_claims but
    // does NOT formally deprecate the singular. Migration must not fire.
    const configField = (raw.fields as any[]).find(f => 'config' in f)
    configField.config.fields.push(cloneDeep(CREDENTIAL_CLAIMS_SCHEMA_FIELD))
  }
  return raw
}

// Minimal VFG schema — only used by StandardLayout for global fields (enabled, name, scope)
// ─── Model fixtures ───────────────────────────────────────────────────────────

// API-format model (nested config, not dash-keyed VFG model)
const createModel = (configOverrides: Record<string, any> = {}) => ({
  config: {
    auth_methods: [...AUTH_METHOD_VALUES, 'session'],
    audience_claim: ['aud'],
    ...configOverrides,
  },
})

const createPrincipalsModel = (configOverrides: Record<string, any> = {}) => createModel({
  principals: cloneDeep(DEFAULT_PRINCIPALS_MODEL),
  ...configOverrides,
})

// ─── Mount helper ─────────────────────────────────────────────────────────────

interface MountOptions {
  isEditing?: boolean
  model?: Record<string, any>
  app?: 'konnect' | 'kongManager'
  /** Extra FORMS_CONFIG fields (dataPlaneVersions, principalsCreationGuideVisible, ...) */
  formsConfig?: Record<string, any>
  /** Append the 3.15 `config.principals` record to the schema */
  withPrincipals?: boolean
  /** Serve the post-2.3 credential shape: credential_claims regular, credential_claim demoted to a deprecated shorthand entry */
  withCredentialClaims?: boolean
  /** Append `config.credential_claims` WITHOUT the deprecation metadata (plural alone) */
  withUnmarkedCredentialClaims?: boolean
  /** Append the AI Gateway 2.3 `config.principals.jit` record to the principals schema */
  withJit?: boolean
  /** Provide the ai-manager plugin context (AI Gateway host) */
  aiManager?: boolean
  /** AIGW minimum runtime version (FormConfig.minRuntimeVersion) */
  minRuntimeVersion?: string
  /** Provide the Identity Principals UI feature flag */
  identityPrincipalsUi?: boolean
  /** Opt in to SecretInput for encrypted free-form fields. */
  useSecretInput?: boolean
  /** The errors of a failed save, shown on the fields and in the error summary */
  fieldErrors?: FieldError[]
}

const mountForm = async (options: MountOptions = {}) => {
  const {
    isEditing = false,
    model = createModel(),
    app = 'konnect',
    formsConfig = {},
    withPrincipals = false,
    withCredentialClaims = false,
    withUnmarkedCredentialClaims = false,
    withJit = false,
    aiManager = false,
    minRuntimeVersion,
    identityPrincipalsUi = false,
    useSecretInput = false,
    fieldErrors,
  } = options

  const onFormChange = vi.fn()

  const screen = await renderComponent(OpenidConnectForm as any, {
    props: {
      schema: createSchema(withPrincipals, withCredentialClaims, withUnmarkedCredentialClaims, withJit),
      formConfig: minRuntimeVersion ? { minRuntimeVersion } : undefined,
      model,
      isEditing,
      pluginName: 'openid-connect',
      onFormChange,
      onValidityChange: vi.fn(),
      'onClick:create-entity': vi.fn(),
      'onClick:learn-more': vi.fn(),
    },
    global: {
      // PluginForm.vue always provides REDIS_PARTIAL_INFO; the OIDC fixture declares
      // `supported_partials: { 'redis-ee': ['config.redis'] }`. FORMS_CONFIG is
      // required by RedisConfigurationSelector inside RedisSelector.
      provide: {
        [REDIS_PARTIAL_INFO as symbol]: {
          redisType: ref('redis-ee'),
          redisPath: ref('config.redis'),
          isEditing,
        },
        [FORMS_CONFIG]: {
          app,
          apiBaseUrl: '/us/kong-api',
          controlPlaneId: '123',
          ...formsConfig,
        },
        ...(aiManager ? { [PLUGIN_CONTEXT_KEY]: { 'openid-connect': { source: 'ai-manager' } } } : {}),
        [FEATURE_FLAGS.KHCP_20393_IDENTITY_PRINCIPALS_UI]: identityPrincipalsUi,
        [USE_SECRET_INPUT_KEY as symbol]: ref(useSecretInput),
        ...(fieldErrors
          ? { [PLUGIN_FORM_FIELD_ERRORS as symbol]: { enabled: ref(true), errors: ref(fieldErrors), schema: shallowRef() } }
          : {}),
      },
    },
  })

  /** The payload of the last `form-change` event */
  const lastFormChange = () => onFormChange.mock.lastCall?.[0]

  return { screen, onFormChange, lastFormChange }
}

type MountedForm = Awaited<ReturnType<typeof mountForm>>

// Konnect + principals schema + feature flag, with auth servers API stubbed.
const mountPrincipalsForm = async (
  options: MountOptions = {},
  servers: Array<Record<string, any>> = [],
  clients: Array<Record<string, any>> = [],
) => {
  const getAuthServers = await mockRequest({ method: 'get', url: '**/v1/auth-servers/_computed', body: { data: servers } })
  const getAuthServerClients = await mockRequest({ method: 'get', url: '**/v1/auth-servers/*/clients', body: { data: clients } })

  const form = await mountForm({
    withPrincipals: true,
    identityPrincipalsUi: true,
    model: createPrincipalsModel(),
    ...options,
  })

  return { ...form, getAuthServers, getAuthServerClients }
}

// ─── Tab navigation helpers ───────────────────────────────────────────────────

// Tabs are navigated via data-testid set in the KTabs anchor slot by the implementation.
// Convention: oidc-tab-{name} where name matches the hash without the '#'.
const clickTab = async (screen: MountedForm['screen'], name: 'common' | 'authorization' | 'advanced') => {
  await screen.getByTestId(`oidc-tab-${name}`).click()
}

/** Retry the assertions in `callback` until they pass, like `.should(callback)` on a spy in Cypress */
const waitFor = <T>(callback: () => T) => vi.waitFor(callback, { timeout: 4000 })

/** The link of an entry in the error summary */
const errorSummaryLink = (screen: MountedForm['screen'], path: string) =>
  screen.getByTestId(`ff-error-summary-item-${path}`).getByCss('.ff-error-summary-link')

/**
 * Click an element that is in the DOM but not visible (a visually hidden input), like `.click({ force: true })` in Cypress.
 * It waits for the element first, because `element()` doesn't retry.
 */
const forceClick = async (locator: Locator) => {
  await expect.element(locator).toBeInTheDocument()
  // Dispatch the event, so a disabled element is clicked too, as Cypress does
  locator.element().dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
}

const expandSettings = async (screen: MountedForm['screen']) => {
  await screen.getByTestId('principals-advanced-settings').getByTestId('collapse-trigger-content').click()
}

// ─── Tests ────────────────────────────────────────────────────────────────────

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
        identityPrincipalsUi: true,
        model: createPrincipalsModel(),
      })

      await expect.element(screen.getByTestId('oidc-principals-section')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-array-config.client_id')).toBeInTheDocument()
    })

    it('does not render the section when the feature flag is off', async () => {
      const { screen } = await mountForm({
        withPrincipals: true,
        identityPrincipalsUi: false,
        model: createPrincipalsModel(),
      })

      await expect.element(screen.getByTestId('oidc-principals-section')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-array-config.client_id')).toBeInTheDocument()
    })

    it('does not render the section when the schema has no principals record', async () => {
      const { screen } = await mountForm({ identityPrincipalsUi: true })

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

    it('adds and removes external client rows', async () => {
      const { screen } = await mountPrincipalsForm()

      await screen.getByTestId('oidc-auth-mode-external').click({ force: true })
      await screen.getByTestId('add-external-client-action').click()

      await expect.poll(() => screen.getByTestId('external-client-id').elements()).toHaveLength(2)

      await screen.getByTestId('remove-external-client-action').first().click()
      await expect.poll(() => screen.getByTestId('external-client-id').elements()).toHaveLength(1)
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
    it('renders the auth methods control inside the additional settings collapse, below principal lookup', async () => {
      const { screen } = await mountPrincipalsForm()

      // Hidden until the collapse is expanded
      await expect.element(screen.getByTestId('auth-methods-multiselect')).not.toBeVisible()
      await expandSettings(screen)
      await expect.element(screen.getByTestId('auth-methods-multiselect')).toBeVisible()
      await expect.element(screen.getByTestId('session-radio-use')).toBeInTheDocument()
      await expect.element(screen.getByTestId('principals-lookup-method')).toBeVisible()
      // Auth methods render below the principal lookup settings
      const group = await closest(screen.getByTestId('principals-match-consumer-groups'), '.principals-field-group')
      await expect.poll(() => {
        for (let sibling = group.element().nextElementSibling; sibling; sibling = sibling.nextElementSibling) {
          if (sibling.querySelector('[data-testid="auth-methods-multiselect"]')) {
            return true
          }
        }
        return false
      }).toBe(true)
    })

    it('restricts the multiselect to the 4 Kong Identity methods in Kong Identity mode', async () => {
      const { screen } = await mountPrincipalsForm()

      await expandSettings(screen)
      await screen.getByTestId('auth-methods-multiselect').click()
      for (const method of KONG_IDENTITY_METHODS) {
        await expect.element(screen.getByCss(`[data-testid="multiselect-item-${method}"]`)).toBeInTheDocument()
      }
      await expect.element(screen.getByCss('[data-testid="multiselect-item-authorization_code"]')).not.toBeInTheDocument()
    })

    it('enabling principal lookup flips config.principals.enabled', async () => {
      const { screen, lastFormChange } = await mountPrincipalsForm()

      await expandSettings(screen)
      await forceClick(screen.getByTestId('use-principal-lookup'))

      await expect.poll(() => lastFormChange().config.principals.enabled).toBe(true)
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
