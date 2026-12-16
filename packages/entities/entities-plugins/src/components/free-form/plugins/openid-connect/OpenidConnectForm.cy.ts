import { h, ref, shallowRef } from 'vue'
import { cloneDeep } from 'lodash-es'
import { FORMS_CONFIG } from '../../const'
import OpenidConnectForm from './OpenidConnectForm.vue'
import PrincipalLookupSettings from './PrincipalLookupSettings.vue'
import { Form } from '@kong-ui-public/freeform'
import type { FieldError, FormSchema } from '@kong-ui-public/freeform'
import { REDIS_PARTIAL_INFO } from '../../const'
import { USE_SECRET_INPUT_KEY } from '../../../../constants'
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


// `config.principals.actors` as the gateway ships it: unlike jit an OPTIONAL
// record (`required = false`), so a config saved before it existed carries no
// value for it at all and the engine never fills one in. `min_ai_gateway_version`
// locks it below AI Gateway 2.4; the gateway-manager view of the schema drops it.
const ACTORS_SCHEMA_FIELD = {
  actors: {
    description: 'Resolve the entities that act on behalf of the subject (for example an AI agent or a workload) as Kong Identity principals. Kong exposes them with `kong.client.get_actors()`. Requires principals.enabled.',
    min_ai_gateway_version: '2.4',
    required: false,
    type: 'record',
    fields: [
      { enabled: { default: false, description: 'When true, resolve the actors named by sources after the subject principal is found.', min_ai_gateway_version: '2.4', type: 'boolean' } },
      { principal_by: { description: 'Custom identity name for the actor lookups. When absent, principals.principal_by applies.', len_min: 1, min_ai_gateway_version: '2.4', required: false, type: 'string' } },
      {
        sources: {
          description: 'Ordered list of places to find actors. The order of the sources is the order of the actors. A source that finds nothing in the token adds no actor.',
          len_max: 5,
          len_min: 1,
          min_ai_gateway_version: '2.4',
          required: false,
          type: 'array',
          elements: {
            type: 'record',
            fields: [
              { type: { description: '`client_id` uses the client id that the plugin selected for the request. `claim` uses the value of the claim in `claim`. `act_chain` uses `act.sub`, `act.act.sub`, and so on (RFC 8693).', one_of: ['client_id', 'claim', 'act_chain'], required: true, type: 'string' } },
              { claim: { description: 'Path of the claim that holds the actor identifier.', elements: { len_min: 1, type: 'string' }, len_min: 1, required: false, type: 'array' } },
              { max_depth: { between: [1, 10], default: 5, description: 'How many links of the act chain to follow.', type: 'integer' } },
            ],
          },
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
  withActors = false,
): FormSchema => {
  const raw: FormSchema = cloneDeep({ type: 'record', ...(schemaOidc as any) })
  if (withPrincipals) {
    const configField = (raw.fields as any[]).find(f => 'config' in f)
    const principals = cloneDeep(PRINCIPALS_SCHEMA_FIELD)
    if (withJit) {
      principals.principals.fields.push(cloneDeep(JIT_SCHEMA_FIELD))
    }
    if (withActors) {
      principals.principals.fields.push(cloneDeep(ACTORS_SCHEMA_FIELD) as any)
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
  /** Append the AI Gateway 2.4 `config.principals.actors` record to the principals schema */
  withActors?: boolean
  /** Provide the ai-manager plugin context (AI Gateway host) */
  aiManager?: boolean
  /** AIGW minimum runtime version (FormConfig.minRuntimeVersion) */
  minRuntimeVersion?: string
  /** Opt in to SecretInput for encrypted free-form fields. */
  useSecretInput?: boolean
  /** The errors of a failed save, shown on the fields and in the error summary */
  fieldErrors?: FieldError[]
}

const mountForm = (options: MountOptions = {}) => {
  const {
    isEditing = false,
    model = createModel(),
    app = 'konnect',
    formsConfig = {},
    withPrincipals = false,
    withCredentialClaims = false,
    withUnmarkedCredentialClaims = false,
    withJit = false,
    withActors = false,
    aiManager = false,
    minRuntimeVersion,
    useSecretInput = false,
    fieldErrors,
  } = options

  cy.mount(OpenidConnectForm, {
    props: {
      schema: createSchema(withPrincipals, withCredentialClaims, withUnmarkedCredentialClaims, withJit, withActors),
      formConfig: minRuntimeVersion ? { minRuntimeVersion } : undefined,
      model,
      isEditing,
      pluginName: 'openid-connect',
      onFormChange: cy.spy().as('onFormChange'),
      onValidityChange: cy.spy().as('onValidityChange'),
      'onClick:create-entity': cy.spy().as('onCreateEntity'),
      'onClick:learn-more': cy.spy().as('onLearnMore'),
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
        [USE_SECRET_INPUT_KEY as symbol]: ref(useSecretInput),
        ...(fieldErrors
          ? { [PLUGIN_FORM_FIELD_ERRORS as symbol]: { enabled: ref(true), errors: ref(fieldErrors), schema: shallowRef() } }
          : {}),
      },
    },
  })
}

// Konnect + principals schema, with auth servers API stubbed.
const mountPrincipalsForm = (
  options: MountOptions = {},
  servers: Array<Record<string, any>> = [],
  clients: Array<Record<string, any>> = [],
) => {
  cy.intercept('GET', '**/v1/auth-servers/_computed', { body: { data: servers } }).as('getAuthServers')
  cy.intercept('GET', '**/v1/auth-servers/*/clients', { body: { data: clients } }).as('getAuthServerClients')

  mountForm({
    withPrincipals: true,
    model: createPrincipalsModel(),
    ...options,
  })
}

// ─── Tab navigation helpers ───────────────────────────────────────────────────

// Tabs are navigated via data-testid set in the KTabs anchor slot by the implementation.
// Convention: oidc-tab-{name} where name matches the hash without the '#'.
const clickTab = (name: 'common' | 'authorization' | 'advanced') => {
  cy.getTestId(`oidc-tab-${name}`).click()
}

const lastFormChange = () => cy.get('@onFormChange').its('lastCall').its('args.0')

// The principals section collapses its content into two sections: the principal
// lookup settings, and the additional settings hosting the auth methods and
// session management. Each describe below keeps its own expander for the first
// one; this is the second.
const expandAdditionalSettings = () => {
  // Revealing the auth methods multiselect makes Chrome report a ResizeObserver
  // loop it could not finish in one frame. It is a warning, not a failure (the
  // notifications are delivered on the next frame), but Cypress fails the test on
  // any uncaught error from the app, so it is filtered out here — as elsewhere in
  // this package, e.g. PluginForm.cy.ts.
  cy.on('uncaught:exception', err => !err.message.includes('ResizeObserver loop'))
  cy.getTestId('principals-additional-settings').findTestId('collapse-trigger-content').click()
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('OpenidConnectForm', () => {
  // ── C: Tab structure ─────────────────────────────────────────────────────

  describe('tab structure', () => {
    it('renders three tab triggers: Common, Authorization, Advanced', () => {
      mountForm()

      cy.getTestId('oidc-tab-common').should('be.visible').and('contain.text', 'Common')
      cy.getTestId('oidc-tab-authorization').should('be.visible').and('contain.text', 'Authorization')
      cy.getTestId('oidc-tab-advanced').should('be.visible').and('contain.text', 'Advanced')
    })

    it('shows Common tab content by default', () => {
      mountForm()

      // Common tab fields are visible without any click
      cy.getTestId('ff-array-config.client_id').should('exist')
    })

    it('switches to Authorization tab content on click', () => {
      mountForm()

      clickTab('authorization')

      cy.getTestId('ff-array-config.scopes_claim').should('exist')
    })

    it('switches to Advanced tab content on click', () => {
      mountForm()

      clickTab('advanced')

      cy.getTestId('ff-config.authorization_endpoint').should('exist')
    })
  })

  describe('field errors in inactive tabs', () => {
    const errors: FieldError[] = [
      { path: 'config.client_id', message: 'required field missing' },
      { path: 'config.scopes_claim', message: 'unknown claim' },
      { path: 'config.authorization_endpoint', message: 'must be a URL' },
    ]

    it('matches the errors of the fields in inactive tabs', () => {
      mountForm({ fieldErrors: errors })

      cy.getTestId('ff-array-config.scopes_claim').should('not.exist')
      cy.getTestId('ff-config.authorization_endpoint').should('not.exist')
      // A matched error links to its field
      for (const error of errors) {
        cy.getTestId(`ff-error-summary-item-${error.path}`).find('.ff-error-summary-link').should('exist')
      }
    })

    it('switches to the tab of a field it reveals', () => {
      mountForm({ fieldErrors: errors })

      cy.getTestId('ff-error-summary-item-config.scopes_claim').find('.ff-error-summary-link').click()
      cy.getTestId('ff-array-config.scopes_claim').should('be.visible')
      cy.getTestId('ff-field-errors-config.scopes_claim').should('contain.text', 'unknown claim')

      cy.getTestId('ff-error-summary-item-config.authorization_endpoint').find('.ff-error-summary-link').click()
      cy.getTestId('ff-config.authorization_endpoint').should('be.visible').and('have.focus')

      cy.getTestId('ff-error-summary-item-config.client_id').find('.ff-error-summary-link').click()
      cy.getTestId('ff-array-config.client_id').should('be.visible')
      cy.getTestId('ff-config.authorization_endpoint').should('not.exist')
    })
  })

  describe('field errors on the custom controls', () => {
    const authMethodsError: FieldError = { path: 'config.auth_methods', message: 'unsupported auth method' }

    it('shows an auth methods error on the multiselect and links to it (Konnect)', () => {
      mountForm({ fieldErrors: [authMethodsError] })

      cy.getTestId('auth-methods-multiselect').closest('.k-multiselect').should('contain.text', 'unsupported auth method')
      clickTab('advanced')
      cy.getTestId('ff-error-summary-item-config.auth_methods').find('.ff-error-summary-link').click()
      cy.getTestId('auth-methods-multiselect').should('be.visible')
      cy.getTestId('auth-methods-multiselect').closest('.k-multiselect').find(':focus').should('exist')
    })

    it('shows an auth methods error below the checkboxes and links to them (Kong Manager)', () => {
      mountForm({ app: 'kongManager', fieldErrors: [authMethodsError] })

      cy.getTestId('ff-field-errors-config.auth_methods').should('contain.text', 'unsupported auth method')
      clickTab('advanced')
      cy.getTestId('ff-error-summary-item-config.auth_methods').find('.ff-error-summary-link').click()
      cy.getTestId(`auth-method-checkbox-${AUTH_METHOD_VALUES[0]}`).should('have.focus')
    })

    it('shows the errors of an auth method below the checkboxes (Kong Manager)', () => {
      mountForm({
        app: 'kongManager',
        fieldErrors: [{ path: 'config.auth_methods.0', message: 'expected one of the auth methods' }],
      })

      cy.getTestId('ff-field-errors-config.auth_methods').should('contain.text', 'expected one of the auth methods')
    })

    describe('principals', () => {
      // Lookup on, so the settings are not disabled and a reveal can focus them. With a
      // claim, so the form doesn't prefill one, which would drop its errors.
      const lookupOnModel = (principals: Record<string, any> = {}) => createPrincipalsModel({
        principals: { ...DEFAULT_PRINCIPALS_MODEL, enabled: true, principal_claim: ['sub'], ...principals },
      })

      it('shows a directory error on the mode cards and links to them', () => {
        mountPrincipalsForm({
          fieldErrors: [{ path: 'config.principals.directory', message: 'directory not found' }],
        })

        cy.getTestId('ff-field-errors-config.principals').should('contain.text', 'directory not found')
        cy.getTestId('ff-error-summary-item-config.principals.directory').find('.ff-error-summary-link').click()
        cy.getTestId('oidc-auth-mode-kong-identity').should('have.focus')
      })

      it('shows the principal lookup errors on their controls in the collapsed settings', () => {
        const errors: FieldError[] = [
          { path: 'config.principals.enabled', message: 'enabled error' },
          { path: 'config.principals.principal_claim', message: 'length must be at least 1' },
          { path: 'config.principals.error_on_miss', message: 'error on miss error' },
          { path: 'config.principals.match_consumer', message: 'match consumer error' },
          { path: 'config.principals.match_consumer_groups', message: 'match consumer groups error' },
        ]
        mountPrincipalsForm({ model: lookupOnModel(), fieldErrors: errors })

        cy.getTestId('principals-token-claim').should('not.be.visible')
        cy.getTestId('principals-token-claim').closest('.k-input').should('contain.text', 'length must be at least 1')
        for (const path of ['enabled', 'error_on_miss', 'match_consumer', 'match_consumer_groups']) {
          cy.getTestId(`ff-field-errors-config.principals.${path}`).should('contain.text', `${path.replace(/_/g, ' ')} error`)
        }
        for (const error of errors) {
          cy.getTestId(`ff-error-summary-item-${error.path}`).find('.ff-error-summary-link').should('exist')
        }
      })

      it('opens the collapsed settings to reveal a field in them', () => {
        mountPrincipalsForm({
          model: lookupOnModel(),
          fieldErrors: [
            { path: 'config.principals.match_consumer_groups', message: 'match consumer groups error' },
            { path: 'config.principals.principal_claim', message: 'length must be at least 1' },
          ],
        })

        cy.getTestId('principals-match-consumer-groups').should('not.be.visible')
        cy.getTestId('ff-error-summary-item-config.principals.match_consumer_groups').find('.ff-error-summary-link').click()
        cy.getTestId('principals-match-consumer-groups').should('be.visible').and('have.focus')

        // From another tab, too
        clickTab('authorization')
        cy.getTestId('ff-error-summary-item-config.principals.principal_claim').find('.ff-error-summary-link').click()
        cy.getTestId('principals-token-claim').should('be.visible').and('have.focus')
      })

      it('shows a custom identity name error on its input', () => {
        mountPrincipalsForm({
          model: lookupOnModel({ principal_by: 'my-identity', principal_claim: ['sub'] }),
          isEditing: true,
          fieldErrors: [{ path: 'config.principals.principal_by', message: 'unknown identity' }],
        })

        cy.getTestId('principals-custom-identity-name').closest('.k-input').should('contain.text', 'unknown identity')
        cy.getTestId('ff-error-summary-item-config.principals.principal_by').find('.ff-error-summary-link').click()
        cy.getTestId('principals-custom-identity-name').should('be.visible').and('have.focus')
      })

      it('shows the jit errors on the cards and the claims input', () => {
        mountPrincipalsForm({
          withJit: true,
          model: lookupOnModel({ jit: { all_claims: false, claims: ['email'] } }),
          fieldErrors: [
            { path: 'config.principals.jit', message: 'claims should not be set when all_claims is true' },
            { path: 'config.principals.jit.claims', message: 'unsupported claims' },
            { path: 'config.principals.jit.claims.0', message: 'unknown claim' },
          ],
        })

        cy.getTestId('ff-field-errors-config.principals.jit').should('contain.text', 'claims should not be set when all_claims is true')
        // The input shows the claims as a whole, so it gets the errors of the items too
        cy.getTestId('principals-jit-claims').closest('.k-input')
          .should('contain.text', 'unsupported claims')
          .and('contain.text', 'unknown claim')
        cy.getTestId('ff-error-summary-item-config.principals.jit.claims').find('.ff-error-summary-link').click()
        cy.getTestId('principals-jit-claims').should('be.visible').and('have.focus')
      })
    })
  })

  // ── E: Common tab field distribution ─────────────────────────────────────

  describe('Common tab', () => {
    beforeEach(() => {
      mountForm()
      // Common tab is active by default — no click needed
    })

    it('renders client_id, client_secret, and issuer inputs', () => {
      for (const path of COMMON_FIELD_PATHS) {
        cy.getTestId(path).should('be.visible')
      }
    })

    it('does not show Authorization tab fields', () => {
      for (const path of AUTH_FIELD_PATHS) {
        cy.getTestId(path).should('not.exist')
      }
    })

    it('does not show Advanced tab fields', () => {
      cy.getTestId('ff-config.authorization_endpoint').should('not.exist')
    })
  })

  // ── F: Authorization tab field distribution ───────────────────────────────

  describe('Authorization tab', () => {
    beforeEach(() => {
      mountForm()
      clickTab('authorization')
    })

    it('renders all 9 authorization claim fields', () => {
      for (const path of AUTH_FIELD_PATHS) {
        cy.getTestId(path).should('be.visible')
      }
    })

    it('does not show Common tab fields', () => {
      for (const path of COMMON_FIELD_PATHS) {
        cy.getTestId(path).should('not.exist')
      }
    })

    it('does not show auth methods controls', () => {
      cy.getTestId('auth-methods-multiselect').should('not.exist')
    })

    it('does not show Advanced tab fields', () => {
      cy.getTestId('ff-config.authorization_endpoint').should('not.exist')
    })
  })

  // ── G: Advanced tab field distribution ───────────────────────────────────

  describe('Advanced tab', () => {
    beforeEach(() => {
      mountForm()
      clickTab('advanced')
    })

    it('renders config fields not belonging to Common or Authorization tabs', () => {
      cy.getTestId('ff-config.authorization_endpoint').should('be.visible')
    })

    it('renders the client_jwk array field with its docs link', () => {
      cy.getTestId('ff-array-config.client_jwk').should('be.visible')
      cy.get('a[href="https://developer.konghq.com/plugins/openid-connect/reference/#schema--config-client-jwk"]')
        .should('be.visible')
    })

    it('renders consumer_claims as an editable field', () => {
      cy.getTestId('ff-array-config.consumer_claims').should('exist')
    })

    it('does not render any deprecated config.shorthand_fields entries (e.g. consumer_claim)', () => {
      for (const testId of SHORTHAND_FIELD_TEST_IDS) {
        cy.getTestId(testId).should('not.exist')
      }
    })

    it('does not show Common tab fields', () => {
      for (const path of COMMON_FIELD_PATHS) {
        cy.getTestId(path).should('not.exist')
      }
    })

    it('does not show Authorization tab fields', () => {
      for (const path of AUTH_FIELD_PATHS) {
        cy.getTestId(path).should('not.exist')
      }
    })

    it('does not render config.auth_methods as a standard ff-* field', () => {
      // auth_methods is controlled by the auth methods control in Common tab, never a raw ff field
      cy.getTestId('ff-array-config.auth_methods').should('not.exist')
    })

    it('renders upstream/downstream headers as tabbed array fields', () => {
      mountForm({
        model: createModel({
          upstream_headers: [{ header: 'X-User', path: ['user', 'name'] }],
        }),
      })
      clickTab('advanced')

      cy.getTestId('ff-array-tabs-config.upstream_headers').should('exist')
      cy.getTestId('ff-array-config.upstream_headers').should('contain.text', '#1 Upstream header')
      // Empty arrays still render in tabs appearance (header + add button only)
      cy.getTestId('ff-array-config.downstream_headers')
        .should('have.attr', 'data-appearance', 'tabs')
    })

    it('renders the error message fields as textareas', () => {
      cy.getTestId('ff-config.unauthorized_error_message').should('have.prop', 'tagName', 'TEXTAREA')
      cy.getTestId('ff-config.forbidden_error_message').should('have.prop', 'tagName', 'TEXTAREA')
    })

    it('renders redis sentinel/cluster nodes as tabbed array fields', () => {
      mountForm({
        model: createModel({
          cluster_cache_redis: { cluster_nodes: [{ ip: '127.0.0.1', port: 7000 }] },
        }),
      })
      clickTab('advanced')

      cy.getTestId('ff-array-tabs-config.cluster_cache_redis.cluster_nodes').should('exist')
      cy.getTestId('ff-array-config.cluster_cache_redis.cluster_nodes')
        .should('contain.text', '#1 Cluster node')
    })
  })

  // ── H1: Auth methods — Konnect (multiselect + session radios) ─────────────

  describe('auth methods (Konnect)', () => {
    it('renders the multiselect and session radios instead of checkboxes', () => {
      mountForm()

      cy.getTestId('auth-methods-multiselect').should('be.visible')
      cy.getTestId('session-radio-use').should('exist')
      cy.getTestId('session-radio-no-use').should('exist')
      cy.getTestId('auth-method-checkbox-bearer').should('not.exist')
      cy.getTestId('session-management-switch').should('not.exist')
    })

    it('selects the "Use sessions" radio when session is in the model', () => {
      mountForm({ model: createModel({ auth_methods: ['bearer', 'session'] }) })

      cy.getTestId('session-radio-use').closest('.k-radio').should('have.class', 'checked')
      cy.getTestId('session-radio-no-use').closest('.k-radio').should('not.have.class', 'checked')
    })

    it('selects the "Do not use sessions" radio when session is absent', () => {
      mountForm({ model: createModel({ auth_methods: ['bearer'] }) })

      cy.getTestId('session-radio-no-use').closest('.k-radio').should('have.class', 'checked')
    })

    it('turning sessions off removes session from auth_methods without touching other methods', () => {
      mountForm({ model: createModel({ auth_methods: ['bearer', 'session'] }) })

      cy.getTestId('session-radio-no-use').click({ force: true })

      lastFormChange().then((payload) => {
        expect(payload.config.auth_methods).to.deep.equal(['bearer'])
      })
    })

    it('turning sessions on appends session to auth_methods', () => {
      mountForm({ model: createModel({ auth_methods: ['bearer'] }) })

      cy.getTestId('session-radio-use').click({ force: true })

      lastFormChange().then((payload) => {
        expect(payload.config.auth_methods).to.deep.equal(['bearer', 'session'])
      })
    })

    it('deselecting a method in the multiselect keeps session membership', () => {
      mountForm({ model: createModel({ auth_methods: ['bearer', 'introspection', 'session'] }) })

      cy.getTestId('auth-methods-multiselect').click()
      cy.get('[data-testid="multiselect-item-bearer"] button').click({ force: true })

      lastFormChange().then((payload) => {
        expect(payload.config.auth_methods).not.to.include('bearer')
        expect(payload.config.auth_methods).to.include('introspection')
        expect(payload.config.auth_methods).to.include('session')
      })
    })

    it('restricts the multiselect to Kong Identity methods when the saved issuer is a Kong Identity issuer', () => {
      mountForm({
        isEditing: true,
        model: createModel({
          issuer: 'https://my-server.us.identity.konghq.com',
          auth_methods: ['bearer', 'session'],
          id: 'plugin-id',
        }),
      })

      cy.getTestId('auth-methods-multiselect').click()
      for (const method of KONG_IDENTITY_METHODS) {
        cy.get(`[data-testid="multiselect-item-${method}"]`).should('exist')
      }
      for (const method of AUTH_METHOD_VALUES.filter(m => !KONG_IDENTITY_METHODS.includes(m))) {
        cy.get(`[data-testid="multiselect-item-${method}"]`).should('not.exist')
      }
    })

    it('offers all methods when the saved issuer is an external IdP', () => {
      mountForm({
        isEditing: true,
        model: createModel({
          issuer: 'https://accounts.example.com',
          auth_methods: ['bearer'],
          id: 'plugin-id',
        }),
      })

      cy.getTestId('auth-methods-multiselect').click()
      for (const method of AUTH_METHOD_VALUES) {
        cy.get(`[data-testid="multiselect-item-${method}"]`).should('exist')
      }
    })
  })

  // ── H2: Auth methods — Kong Manager (checkbox list + session switch) ──────

  describe('auth methods (Kong Manager)', () => {
    it('renders 8 method checkboxes with correct labels and a session switch', () => {
      mountForm({ app: 'kongManager' })

      for (const [value, label] of Object.entries(AUTH_METHOD_LABELS)) {
        cy.getTestId(`auth-method-checkbox-${value}`)
          .should('exist')
          .parents('.auth-method')
          .should('contain.text', label)
      }
      cy.getTestId('session-management-switch').should('exist')
      cy.getTestId('auth-methods-multiselect').should('not.exist')
    })

    it('checks the checkboxes for methods present in the model', () => {
      mountForm({ app: 'kongManager', model: createModel({ auth_methods: ['bearer'] }) })

      cy.getTestId('auth-method-checkbox-bearer').should('be.checked')

      for (const value of AUTH_METHOD_VALUES.filter(m => m !== 'bearer')) {
        cy.getTestId(`auth-method-checkbox-${value}`).should('not.be.checked')
      }
    })

    it('unchecking a method removes it from auth_methods via onFormChange', () => {
      mountForm({ app: 'kongManager' })

      cy.getTestId('auth-method-checkbox-bearer').uncheck({ force: true })

      lastFormChange().then((payload) => {
        expect(payload.config.auth_methods).not.to.include('bearer')
        for (const method of AUTH_METHOD_VALUES.filter(m => m !== 'bearer')) {
          expect(payload.config.auth_methods).to.include(method)
        }
        expect(payload.config.auth_methods).to.include('session')
      })
    })

    it('checking an unchecked method adds it to auth_methods via onFormChange', () => {
      mountForm({ app: 'kongManager', model: createModel({ auth_methods: [] }) })

      cy.getTestId('auth-method-checkbox-bearer').check({ force: true })

      lastFormChange().then((payload) => {
        expect(payload.config.auth_methods).to.include('bearer')
      })
    })

    it('turns the session switch on when session is in the model', () => {
      mountForm({ app: 'kongManager', model: createModel({ auth_methods: ['bearer', 'session'] }) })

      cy.getTestId('session-management-switch').should('be.checked')
    })

    it('toggling the session switch off removes session without affecting other methods', () => {
      mountForm({ app: 'kongManager', model: createModel({ auth_methods: ['bearer', 'session'] }) })

      cy.getTestId('session-management-switch').click({ force: true })

      lastFormChange().then((payload) => {
        expect(payload.config.auth_methods).to.deep.equal(['bearer'])
      })
    })

    it('unchecking all methods with session on yields auth_methods: ["session"]', () => {
      mountForm({ app: 'kongManager', model: createModel({ auth_methods: ['bearer', 'session'] }) })

      cy.getTestId('auth-method-checkbox-bearer').uncheck({ force: true })

      lastFormChange().then((payload) => {
        expect(payload.config.auth_methods).to.deep.equal(['session'])
      })
    })
  })

  // ── H3: auth_methods must not be clobbered by unrelated edits (KM-4.2) ────

  describe('auth_methods stability', () => {
    it('editing an unrelated field preserves auth_methods from the model', () => {
      mountForm({ model: createModel({ auth_methods: ['bearer', 'session'] }) })

      cy.getTestId('ff-config.issuer').type('https://accounts.example.com')

      lastFormChange().then((payload) => {
        expect(payload.config.issuer).to.equal('https://accounts.example.com')
        expect(payload.config.auth_methods).to.deep.equal(['bearer', 'session'])
      })
    })
  })

  // ── I: Edit mode pre-population ───────────────────────────────────────────

  describe('edit mode pre-population', () => {
    it('pre-populates issuer from the model', () => {
      mountForm({
        isEditing: true,
        model: createModel({ issuer: 'https://issuer.example.com' }),
      })

      cy.getTestId('ff-config.issuer').should('have.value', 'https://issuer.example.com')
    })

    it('reflects saved auth_methods in the Kong Manager checkboxes', () => {
      mountForm({
        app: 'kongManager',
        isEditing: true,
        model: createModel({ auth_methods: ['bearer'] }),
      })

      cy.getTestId('auth-method-checkbox-bearer').should('be.checked')

      for (const value of AUTH_METHOD_VALUES.filter(m => m !== 'bearer')) {
        cy.getTestId(`auth-method-checkbox-${value}`).should('not.be.checked')
      }
    })

    it('pre-populates Authorization tab fields from the model', () => {
      mountForm({
        isEditing: true,
        model: createModel({ scopes_claim: ['email'] }),
      })

      clickTab('authorization')
      cy.getTestId('ff-array-config.scopes_claim').should('be.visible')
    })
  })

  // ── J: Redis partial (Advanced tab) ──────────────────────────────────────

  describe('redis partial', () => {
    it('shows redis-config-card in the Advanced tab', () => {
      mountForm()

      clickTab('advanced')
      // assert only 1 instance exists in advanced tab, make sure cluster_redis is not rendered with redis selector
      cy.getTestId('redis-config-card').should('exist').and('have.length', 1)
    })
  })

  // ── K: External documentation links ──────────────────────────────────────

  describe('external documentation links', () => {
    it('Common tab has link to OpenID Connect reference', () => {
      mountForm()

      cy.get('a[href="https://developer.konghq.com/plugins/openid-connect/reference/"]')
        .should('be.visible')
    })

    it('Authorization tab has link to authorization section', () => {
      mountForm()

      clickTab('authorization')
      cy.get('a[href="https://developer.konghq.com/plugins/openid-connect/#authorization"]')
        .should('be.visible')
    })

    it('Advanced tab has link to main OpenID Connect docs', () => {
      mountForm()

      clickTab('advanced')
      cy.get('a[href="https://developer.konghq.com/plugins/openid-connect/"]')
        .should('be.visible')
    })
  })

  // ── L: consumer_claim migration ───────────────────────────────────────────

  describe('consumer_claim → consumer_claims migration', () => {
    it('calls onFormChange with migrated consumer_claims on mount when consumer_claims is null', () => {
      mountForm({
        model: createModel({
          consumer_claim: ['sub'],
          consumer_claims: null,
        }),
      })

      // Find the migration call: it's the one whose consumer_claims is a non-empty
      // array of arrays. Form @change emits also include consumer_claims (as null,
      // pulled straight from the model), so we have to filter by shape, not by
      // "is defined".
      cy.get('@onFormChange').should((spy: any) => {
        const migrationCall = spy.args.find(
          (args: any[]) => Array.isArray(args[0]?.config?.consumer_claims)
            && args[0].config.consumer_claims.length > 0,
        )
        expect(migrationCall, 'migration call not found').not.to.equal(undefined)
        expect(migrationCall[0].config.consumer_claims).to.deep.equal([['sub']])
      })
    })

    it('does not overwrite existing consumer_claims', () => {
      mountForm({
        model: createModel({
          consumer_claim: ['sub'],
          consumer_claims: [['username']],
        }),
      })

      cy.get('@onFormChange').then((spy: any) => {
        for (const args of spy.args) {
          if (args[0]?.config?.consumer_claims !== undefined) {
            expect(args[0].config.consumer_claims).to.deep.equal([['username']])
          }
        }
      })
    })

    it('does not call onFormChange for migration when consumer_claim is null', () => {
      mountForm({
        model: createModel({
          consumer_claim: null,
          consumer_claims: null,
        }),
      })

      cy.get('@onFormChange').then((spy: any) => {
        const hasMigrationCall = spy.args.some(
          (args: any[]) => args[0]?.config?.consumer_claims != null,
        )
        expect(hasMigrationCall).to.equal(false)
      })
    })
  })

  // ── M: AIGW credential_claim ↔ credential_claims runtime swap ─────────────

  describe('credential_claim swap by AIGW min runtime version', () => {
    it('renders the deprecated credential_claim and hides credential_claims when minRuntimeVersion < 2.3 (fresh schema)', () => {
      mountForm({
        withCredentialClaims: true,
        minRuntimeVersion: '2.2',
      })

      clickTab('advanced')
      // Lifted out of shorthand_fields with the pre-deprecation default (old_default)
      cy.getTestId('ff-array-config.credential_claim').should('exist')
      cy.getTestId('ff-array-config.credential_claims').should('not.exist')
    })

    it('reverse-migrates a saved credential_claims into credential_claim, and the migration survives user edits', () => {
      mountForm({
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
      cy.getTestId('ff-config.issuer').type('-edited')

      cy.get('@onFormChange').should((spy: any) => {
        const migrationCall = spy.args.find(
          (args: any[]) => Array.isArray(args[0]?.config?.credential_claim),
        )
        expect(migrationCall, 'reverse migration call not found').not.to.equal(undefined)
        expect(migrationCall[0].config.credential_claim).to.deep.equal(['account', 'id'])
        // A bare partial would let wholesale-replacing hosts (PluginEntityForm)
        // collapse the payload and wipe every other config field — the migration
        // must ship inside a full engine value, carrying the untouched fields.
        expect(migrationCall[0].config.auth_methods).to.deep.equal(createModel().config.auth_methods)
        expect(migrationCall[0].config.audience_claim).to.deep.equal(createModel().config.audience_claim)
        expect(migrationCall[0].config, 'no credential_claims may ship below 2.3').not.to.have.property('credential_claims')

        // The migration must also survive the next engine emission: the engine
        // re-seeds only through its model prop, so the patch has to reach the
        // engine-visible model — the FINAL post-edit emission keeps the claim.
        const lastCall = spy.lastCall.args[0]
        expect(lastCall.config.credential_claim).to.deep.equal(['account', 'id'])
        expect(lastCall.config.issuer).to.contain('issuer.example.com')
        expect(lastCall.config, 'no credential_claims may ship below 2.3').not.to.have.property('credential_claims')
      })
    })

    it('renders credential_claims and no credential_claim when minRuntimeVersion >= 2.3', () => {
      mountForm({
        withCredentialClaims: true,
        minRuntimeVersion: '2.3',
      })

      clickTab('advanced')
      cy.getTestId('ff-array-config.credential_claims').should('exist')
      cy.getTestId('ff-array-config.credential_claim').should('not.exist')
    })

    it('fails open to the plural-only behavior when no minRuntimeVersion is set', () => {
      mountForm({ withCredentialClaims: true })

      clickTab('advanced')
      cy.getTestId('ff-array-config.credential_claims').should('exist')
      cy.getTestId('ff-array-config.credential_claim').should('not.exist')
    })

    it('lifts credential_claim back into its old position, under consumer_optional', () => {
      mountForm({
        withCredentialClaims: true,
        minRuntimeVersion: '2.2',
      })

      clickTab('advanced')
      cy.getTestId('ff-config.consumer_optional').should('exist')
      cy.getTestId('ff-array-config.credential_claim').then(($claim) => {
        cy.getTestId('ff-config.consumer_optional').then(($optional) => {
          // consumer_optional must render directly before the lifted field
          // (the fresh schema replaced the singular with the plural in place).
          expect(
            ($optional[0] as HTMLElement).compareDocumentPosition($claim[0]) & Node.DOCUMENT_POSITION_FOLLOWING,
            'credential_claim renders after consumer_optional',
          ).to.not.equal(0)
        })
      })
    })

    it('pre-fills the lifted credential_claim with the pre-deprecation default on create', () => {
      // The draft already carries config keys (auth_methods), so the engine's
      // schema-default fill is skipped (hasValue) — the fill must be explicit.
      mountForm({
        withCredentialClaims: true,
        minRuntimeVersion: '2.2',
        model: createModel(),
      })

      cy.get('@onFormChange').should((spy: any) => {
        const fillCall = spy.args.find(
          (args: any[]) => Array.isArray(args[0]?.config?.credential_claim),
        )
        expect(fillCall, 'default fill emission not found').not.to.equal(undefined)
        expect(fillCall[0].config.credential_claim).to.deep.equal(['sub'])
      })
    })

    it('stale schema (regular credential_claim, no credential_claims) still renders credential_claim below 2.3', () => {
      mountForm({ minRuntimeVersion: '2.2' })

      clickTab('advanced')
      cy.getTestId('ff-array-config.credential_claim').should('exist')
      cy.getTestId('ff-array-config.credential_claims').should('not.exist')
    })
  })

  describe('credential_claim → credential_claims migration', () => {
    it('calls onFormChange with migrated credential_claims on mount when the schema has credential_claims', () => {
      mountForm({
        withCredentialClaims: true,
        model: createModel({
          credential_claim: ['sub'],
          credential_claims: null,
        }),
      })

      cy.get('@onFormChange').should((spy: any) => {
        const migrationCall = spy.args.find(
          (args: any[]) => Array.isArray(args[0]?.config?.credential_claims)
            && args[0].config.credential_claims.length > 0,
        )
        expect(migrationCall, 'migration call not found').not.to.equal(undefined)
        expect(migrationCall[0].config.credential_claims).to.deep.equal([['sub']])
      })
    })

    it('does not overwrite existing credential_claims', () => {
      mountForm({
        withCredentialClaims: true,
        model: createModel({
          credential_claim: ['sub'],
          credential_claims: [['username']],
        }),
      })

      cy.get('@onFormChange').then((spy: any) => {
        for (const args of spy.args) {
          if (args[0]?.config?.credential_claims !== undefined) {
            expect(args[0].config.credential_claims).to.deep.equal([['username']])
          }
        }
      })
    })

    it('does not call onFormChange for migration when credential_claim is null', () => {
      mountForm({
        withCredentialClaims: true,
        model: createModel({
          credential_claim: null,
          credential_claims: null,
        }),
      })

      cy.get('@onFormChange').then((spy: any) => {
        const hasMigrationCall = spy.args.some(
          (args: any[]) => args[0]?.config?.credential_claims != null,
        )
        expect(hasMigrationCall).to.equal(false)
      })
    })

    it('does not migrate when the schema has no credential_claims (stale ai-gateway schema)', () => {
      mountForm({
        // Base fixture predates credential_claims — same as stale ai-gateway schemas.
        model: createModel({
          credential_claim: ['sub'],
          credential_claims: null,
        }),
      })

      cy.get('@onFormChange').then((spy: any) => {
        const hasMigrationCall = spy.args.some(
          (args: any[]) => args[0]?.config?.credential_claims != null,
        )
        expect(hasMigrationCall, 'must not submit unknown credential_claims field').to.equal(false)
      })
    })

    it('does not migrate when the singular is not formally deprecated (plural alone, no replaced_with)', () => {
      mountForm({
        // A schema that carries credential_claims but does NOT mark
        // credential_claim as deprecated+replaced — the migration must not
        // second-guess the schema's own deprecation metadata.
        withUnmarkedCredentialClaims: true,
        model: createModel({
          credential_claim: ['sub'],
          credential_claims: null,
        }),
      })

      cy.get('@onFormChange').then((spy: any) => {
        const hasMigrationCall = spy.args.some(
          (args: any[]) => args[0]?.config?.credential_claims != null,
        )
        expect(hasMigrationCall, 'migration requires the deprecation metadata').to.equal(false)
      })
    })

    it('the migrated credential_claims survives user edits (engine re-seed)', () => {
      // The engine re-seeds only through its model prop; without the patch
      // reaching the engine-visible model, the first user edit would emit the
      // stale engine state (credential_claims: null) over the migrated value.
      mountForm({
        withCredentialClaims: true,
        model: createModel({
          issuer: 'https://issuer.example.com',
          credential_claim: ['sub'],
          credential_claims: null,
        }),
      })

      cy.getTestId('ff-config.issuer').type('-edited')

      cy.get('@onFormChange').should((spy: any) => {
        const lastCall = spy.lastCall.args[0]
        expect(lastCall.config.credential_claims).to.deep.equal([['sub']])
        expect(lastCall.config.issuer).to.contain('issuer.example.com')
      })
    })

    it('mount migrations preserve root-level keys (e.g. a saved expressions record)', () => {
      // handleFormChange replaces the engine-visible modelState wholesale — a
      // mount emission carrying only { config } would wipe every other root
      // key from the engine's state, silently dropping a saved expressions
      // record from the payload.
      mountForm({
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

      cy.getTestId('ff-config.issuer').type('-edited')

      cy.get('@onFormChange').should((spy: any) => {
        const lastCall = spy.lastCall.args[0]
        expect(lastCall.expressions).to.deep.equal({ minute: 'req.size' })
        expect(lastCall.config.credential_claims).to.deep.equal([['sub']])
      })
    })
  })

  // ── N: Kong Identity Principals UI ─────────────────────────────────────────

  describe('Kong Identity principals section', () => {
    it('renders the mode radio cards and defaults to Kong Identity on create', () => {
      mountPrincipalsForm()

      cy.getTestId('oidc-principals-section').should('be.visible')
      cy.getTestId('oidc-auth-mode-kong-identity').closest('.k-radio').should('have.class', 'checked')
      cy.getTestId('oidc-auth-mode-external').closest('.k-radio').should('not.have.class', 'checked')
      cy.getTestId('principals-directory-select').should('exist')
      // Plain common fields are replaced by the guided experience
      cy.getTestId('ff-array-config.client_id').should('not.exist')
    })

    describe('an error on the authorization server', () => {
      const errors: FieldError[] = [{ path: 'config.issuer', message: 'required field missing' }]

      it('shows it on the select and links to it', () => {
        mountPrincipalsForm({ fieldErrors: errors })

        cy.getTestId('principals-directory-select').closest('.k-select').should('contain.text', 'required field missing')
        cy.getTestId('ff-error-summary-item-config.issuer').find('.ff-error-summary-link').click()
        cy.getTestId('principals-directory-select').closest('.k-select').find(':focus').should('exist')
      })

      it('switches back to the Common tab to reveal it', () => {
        mountPrincipalsForm({ fieldErrors: errors })
        cy.getTestId('principals-directory-select').should('exist')

        clickTab('authorization')
        cy.getTestId('principals-directory-select').should('not.exist')
        cy.getTestId('ff-error-summary-item-config.issuer').find('.ff-error-summary-link').click()
        cy.getTestId('principals-directory-select').closest('.k-select').find(':focus').should('exist')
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

      it('shows them on the Kong Identity client rows and links to them', () => {
        mountPrincipalsForm({
          formsConfig: { isKongIdentityAuthServersAvailable: false },
          model: createPrincipalsModel(clients),
          fieldErrors: errors,
        })

        cy.getTestId('principals-client-id-input').should('have.length', 2)
        cy.getTestId('principals-client-id-input').eq(1).closest('.k-input').should('contain.text', 'required field missing')
        for (const error of errors) {
          cy.getTestId(`ff-error-summary-item-${error.path}`).find('.ff-error-summary-link').should('exist')
        }
        cy.getTestId('ff-error-summary-item-config.client_secret.1').find('.ff-error-summary-link').click()
        cy.getTestId('principals-client-secret').eq(1).closest('.k-input').find('input').should('have.focus')
      })

      it('shows them on the External client rows and links to them', () => {
        mountPrincipalsForm({
          isEditing: true,
          model: createPrincipalsModel({ id: 'plugin-id', issuer: 'https://accounts.example.com', ...clients }),
          fieldErrors: errors,
        })

        cy.getTestId('external-client-id').should('have.length', 2)
        cy.getTestId('external-client-secret').eq(1).closest('.k-input').should('contain.text', 'required field missing')
        cy.getTestId('ff-error-summary-item-config.client_id.1').find('.ff-error-summary-link').click()
        cy.getTestId('external-client-id').eq(1).should('have.focus')
      })

      it('moves the errors of the rows after a removed one along with them', () => {
        mountPrincipalsForm({
          formsConfig: { isKongIdentityAuthServersAvailable: false },
          model: createPrincipalsModel({ client_id: [null, null, null], client_secret: [null, null, null] }),
          fieldErrors: [
            { path: 'config.client_id.0', message: 'required field missing' },
            { path: 'config.client_id.2', message: 'required field missing' },
            { path: 'config.client_secret.2', message: 'required field missing' },
          ],
        })
        cy.getTestId('principals-client-id-input').should('have.length', 3)

        cy.getTestId('remove-client-action').first().click()
        cy.getTestId('principals-client-id-input').should('have.length', 2)
        // The first row's error goes with it; the third row's errors are now the second row's
        cy.getTestId('ff-error-summary-item-config.client_id.0').should('not.exist')
        cy.getTestId('ff-error-summary-item-config.client_id.2').should('not.exist')
        cy.getTestId('ff-error-summary-item-config.client_id.1').find('.ff-error-summary-link').should('exist')
        cy.getTestId('ff-error-summary-item-config.client_secret.1').find('.ff-error-summary-link').should('exist')
        cy.getTestId('principals-client-secret').eq(1).closest('.k-input').should('contain.text', 'required field missing')
      })

      it('drops the client errors once only an empty row is left', () => {
        const issuerError = { path: 'config.issuer', message: 'required field missing' }
        mountPrincipalsForm({
          formsConfig: { isKongIdentityAuthServersAvailable: false },
          model: createPrincipalsModel(clients),
          fieldErrors: [...errors, issuerError],
        })
        cy.getTestId('principals-client-id-input').should('have.length', 2)

        // The empty row left is no value at all, so nothing is wrong with it
        cy.getTestId('remove-client-action').first().click()
        cy.getTestId('principals-client-id-input').should('have.length', 1)
        cy.get('[data-testid^="ff-error-summary-item-config.client_"]').should('not.exist')
        cy.getTestId('ff-error-summary-item-config.issuer').should('exist')
      })

      it('switches back to the Common tab to reveal them', () => {
        mountPrincipalsForm({
          formsConfig: { isKongIdentityAuthServersAvailable: false },
          model: createPrincipalsModel(clients),
          fieldErrors: errors,
        })
        cy.getTestId('principals-client-id-input').should('have.length', 2)

        clickTab('advanced')
        cy.getTestId('principals-client-id-input').should('not.exist')
        cy.getTestId('ff-error-summary-item-config.client_id.1').find('.ff-error-summary-link').click()
        cy.getTestId('principals-client-id-input').eq(1).should('have.focus')
      })
    })

    it('does not render the section on Kong Manager even when the schema has principals', () => {
      mountForm({
        app: 'kongManager',
        withPrincipals: true,
        model: createPrincipalsModel(),
      })

      cy.getTestId('oidc-principals-section').should('not.exist')
      cy.getTestId('ff-array-config.client_id').should('exist')
    })

    it('does not render the section when the schema has no principals record', () => {
      mountForm()

      cy.getTestId('oidc-principals-section').should('not.exist')
    })

    it('never renders the bare principals record in the Advanced tab', () => {
      mountPrincipalsForm()

      clickTab('advanced')
      cy.getTestId('ff-object-config.principals').should('not.exist')
    })

    it('auto-selects the Kong Identity auth methods (+ session) on create', () => {
      mountPrincipalsForm()

      cy.get('@onFormChange').should((spy: any) => {
        const call = spy.args.find((args: any[]) => Array.isArray(args[0]?.config?.auth_methods))
        expect(call, 'auth methods call not found').not.to.equal(undefined)
      })
      lastFormChange().then((payload) => {
        expect(payload.config.auth_methods).to.have.members([...KONG_IDENTITY_METHODS, 'session'])
      })
    })

    it('switching to External selects all auth methods (+ session) and shows paired client inputs', () => {
      mountPrincipalsForm()

      cy.getTestId('oidc-auth-mode-external').click({ force: true })

      cy.getTestId('external-client-id').should('have.attr', 'autocomplete', 'new-password')
      cy.getTestId('external-client-secret')
        .should('have.attr', 'autocomplete', 'new-password')
        .and('have.attr', 'type', 'password')
      cy.getTestId('ff-config.issuer').should('exist')

      lastFormChange().then((payload) => {
        expect(payload.config.auth_methods).to.have.members([...AUTH_METHOD_VALUES, 'session'])
        expect(payload.config.principals.enabled).to.equal(false)
        expect(payload.config.principals.directory).to.equal('default')
      })
    })

    it('uses SecretInput for client secrets when opted in', () => {
      mountPrincipalsForm({ useSecretInput: true })

      cy.getTestId('principals-client-secret')
        .should('have.attr', 'type', 'text')
        .and('have.css', '-webkit-text-security', 'disc')

      cy.getTestId('oidc-auth-mode-external').click({ force: true })
      cy.getTestId('external-client-secret')
        .should('have.attr', 'type', 'text')
        .and('have.css', '-webkit-text-security', 'disc')
    })

    it('adds and removes external client rows', () => {
      mountPrincipalsForm()

      cy.getTestId('oidc-auth-mode-external').click({ force: true })
      cy.getTestId('add-external-client-action').click()

      cy.getTestId('external-client-id').should('have.length', 2)

      cy.getTestId('remove-external-client-action').first().click()
      cy.getTestId('external-client-id').should('have.length', 1)
    })

    it('on edit, restores the matching auth server + client from the API, infers Kong Identity mode, keeps saved auth_methods, and prefills issuer + client on selection', () => {
      mountPrincipalsForm({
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
      cy.wait('@getAuthServers')
      cy.wait('@getAuthServerClients')

      cy.getTestId('oidc-auth-mode-kong-identity').closest('.k-radio').should('have.class', 'checked')
      cy.getTestId('principals-client-select').should('have.value', 'My Client')
      cy.get('@onFormChange').then((spy: any) => {
        for (const args of spy.args) {
          if (Array.isArray(args[0]?.config?.auth_methods)) {
            expect(args[0].config.auth_methods).to.deep.equal(['bearer'])
          }
        }
      })

      // Switching to a different server resets the client selection and prefills issuer;
      // picking a client from that server's freshly-fetched list prefills client_id
      cy.getTestId('principals-directory-select').click()
      cy.getTestId('select-item-server-2').click()

      cy.getTestId('principals-client-select').click()
      cy.getTestId('select-item-client-1-id').click()

      lastFormChange().then((payload) => {
        expect(payload.config.issuer).to.equal('https://other-server.us.identity.konghq.com')
        expect(payload.config.client_id).to.deep.equal(['client-1-id'])
      })
    })

    it('falls back to a free-text issuer input without auth servers access', () => {
      mountPrincipalsForm({ formsConfig: { isKongIdentityAuthServersAvailable: false } })

      cy.getTestId('kong-identity-issuer-input').should('exist')
      cy.getTestId('principals-directory-select').should('not.exist')
      cy.getTestId('principals-client-id-input').should('have.attr', 'autocomplete', 'new-password')
      cy.getTestId('principals-client-secret').should('have.attr', 'autocomplete', 'new-password')
    })

    it('infers External mode from a non-Kong-Identity issuer on edit', () => {
      mountPrincipalsForm({
        isEditing: true,
        model: createPrincipalsModel({
          id: 'plugin-id',
          issuer: 'https://accounts.example.com',
          auth_methods: ['bearer'],
        }),
      })

      cy.getTestId('oidc-auth-mode-external').closest('.k-radio').should('have.class', 'checked')
      cy.getTestId('external-client-id').should('exist')
    })

    it('infers Kong Identity mode from an identity.konghq issuer on edit and keeps saved auth_methods', () => {
      mountPrincipalsForm({
        isEditing: true,
        model: createPrincipalsModel({
          id: 'plugin-id',
          issuer: 'https://my-server.us.identity.konghq.com',
          auth_methods: ['bearer'],
        }),
      })

      cy.getTestId('oidc-auth-mode-kong-identity').closest('.k-radio').should('have.class', 'checked')

      // Edit-load must not reset the saved auth_methods
      cy.get('@onFormChange').then((spy: any) => {
        for (const args of spy.args) {
          if (Array.isArray(args[0]?.config?.auth_methods)) {
            expect(args[0].config.auth_methods).to.deep.equal(['bearer'])
          }
        }
      })
    })

    it('adopts the host-resolved principals directory name on create', () => {
      mountPrincipalsForm({ formsConfig: { principalsDirectoryName: 'my-directory' } })

      cy.get('@onFormChange').should((spy: any) => {
        const call = spy.args.find((args: any[]) => args[0]?.config?.principals?.directory === 'my-directory')
        expect(call, 'directory adoption call not found').not.to.equal(undefined)
      })
    })

    it('resets client_id/client_secret to null (not an array) when the auth server changes', () => {
      mountPrincipalsForm({
        model: createPrincipalsModel({
          client_id: ['old-client'],
          client_secret: ['old-secret'],
        }),
      }, [
        { id: 'server-1', name: 'My Auth Server', issuer: 'https://my-server.us.identity.konghq.com' },
      ])

      cy.wait('@getAuthServers')

      cy.getTestId('principals-directory-select').click()
      cy.getTestId('select-item-server-1').click()

      lastFormChange().then((payload) => {
        expect(payload.config.client_id).to.equal(null)
        expect(payload.config.client_secret).to.equal(null)
      })
    })

    it('caches and restores client_id, client_secret, and issuer when toggling between Kong Identity and External', () => {
      mountPrincipalsForm({ formsConfig: { isKongIdentityAuthServersAvailable: false } })

      cy.getTestId('kong-identity-issuer-input').type('https://my-issuer.example.com')
      cy.getTestId('principals-client-id-input').type('kong-client-id')
      cy.getTestId('principals-client-secret').type('kong-client-secret')

      cy.getTestId('oidc-auth-mode-external').click({ force: true })

      // Entering External mode for the first time starts blank...
      cy.getTestId('external-client-id').should('have.value', '')
      cy.getTestId('external-client-secret').should('have.value', '')
      cy.getTestId('ff-config.issuer').should('have.value', '')

      cy.getTestId('external-client-id').type('external-client-id')
      cy.getTestId('external-client-secret').type('external-client-secret')
      cy.getTestId('ff-config.issuer').type('https://external-issuer.example.com')

      cy.getTestId('oidc-auth-mode-kong-identity').click({ force: true })

      // ...and toggling back to Kong Identity restores what was entered there before leaving.
      cy.getTestId('kong-identity-issuer-input').should('have.value', 'https://my-issuer.example.com')
      cy.getTestId('principals-client-id-input').should('have.value', 'kong-client-id')
      cy.getTestId('principals-client-secret').should('have.value', 'kong-client-secret')

      cy.getTestId('oidc-auth-mode-external').click({ force: true })

      // External's own entries are restored too, not cleared a second time.
      cy.getTestId('external-client-id').should('have.value', 'external-client-id')
      cy.getTestId('external-client-secret').should('have.value', 'external-client-secret')
      cy.getTestId('ff-config.issuer').should('have.value', 'https://external-issuer.example.com')
    })

    it('keeps empty client fields empty when toggling between Kong Identity and External', () => {
      mountPrincipalsForm({ formsConfig: { isKongIdentityAuthServersAvailable: false } })
      cy.getTestId('principals-client-id-input').should('exist')

      const expectEmptyClients = () => {
        cy.get('@onFormChange').its('lastCall.args.0.config').should((config) => {
          // The inputs show an empty field as one empty row; the model keeps it empty, not `[null]`
          expect(config.client_id ?? null).to.equal(null)
          expect(config.client_secret ?? null).to.equal(null)
        })
      }

      cy.getTestId('oidc-auth-mode-external').click({ force: true })
      cy.getTestId('external-client-id').should('exist')
      expectEmptyClients()

      cy.getTestId('oidc-auth-mode-kong-identity').click({ force: true })
      cy.getTestId('principals-client-id-input').should('exist')
      expectEmptyClients()

      cy.getTestId('oidc-auth-mode-external').click({ force: true })
      cy.getTestId('external-client-id').should('exist')
      expectEmptyClients()
    })
  })

  // ── O: Principal lookup settings ───────────────────────────────────────────

  describe('principal lookup settings', () => {
    const expandSettings = () => {
      cy.getTestId('principals-lookup-settings').findTestId('collapse-trigger-content').click()
    }

    it('renders the principal lookup and the additional settings as two labelled sections, in that order', () => {
      mountPrincipalsForm()

      cy.getTestId('principals-lookup-settings').findTestId('collapse-trigger-content')
        .should('contain.text', 'Configure principal lookup')
      cy.getTestId('principals-additional-settings').findTestId('collapse-trigger-content')
        .should('contain.text', 'Configure additional settings')

      // The additional settings follow the principal lookup
      cy.getTestId('principals-lookup-settings')
        .nextAll('[data-testid="principals-additional-settings"]')
        .should('exist')
    })

    it('keeps the principal lookup fields in the first section and the auth methods in the second', () => {
      mountPrincipalsForm()

      cy.getTestId('principals-lookup-settings').within(() => {
        cy.getTestId('principals-lookup-method').should('exist')
        cy.getTestId('principals-match-consumer-groups').should('exist')
        cy.getTestId('auth-methods-multiselect').should('not.exist')
        cy.getTestId('session-radio-use').should('not.exist')
      })
      cy.getTestId('principals-additional-settings').within(() => {
        cy.getTestId('auth-methods-multiselect').should('exist')
        cy.getTestId('session-radio-use').should('exist')
        cy.getTestId('principals-lookup-method').should('not.exist')
      })
    })

    it('reveals the fields of each section only once that section is expanded', () => {
      mountPrincipalsForm()

      // Both sections start collapsed
      cy.getTestId('principals-lookup-method').should('not.be.visible')
      cy.getTestId('auth-methods-multiselect').should('not.be.visible')

      expandSettings()
      cy.getTestId('principals-lookup-method').should('be.visible')
      cy.getTestId('auth-methods-multiselect').should('not.be.visible')

      expandAdditionalSettings()
      cy.getTestId('auth-methods-multiselect').should('be.visible')
      cy.getTestId('session-radio-use').should('be.visible')
    })

    it('restricts the multiselect to the 4 Kong Identity methods in Kong Identity mode', () => {
      mountPrincipalsForm()

      expandAdditionalSettings()
      cy.getTestId('auth-methods-multiselect').click()
      for (const method of KONG_IDENTITY_METHODS) {
        cy.get(`[data-testid="multiselect-item-${method}"]`).should('exist')
      }
      cy.get('[data-testid="multiselect-item-authorization_code"]').should('not.exist')
    })

    // The section description belongs to the toggle, not to the method select
    // below it: it says what the lookup does, not how it matches.
    it('describes the lookup under its toggle, above the fields it reveals', () => {
      mountPrincipalsForm()

      expandSettings()
      cy.getTestId('principals-lookup-description')
        .should('be.visible')
        .and('contain.text', 'queries Kong Identity for the subject principal')
      cy.getTestId('principals-lookup-description')
        .nextAll()
        .find('[data-testid="principals-lookup-method"]')
        .should('exist')
    })

    // The claim is the first thing the user picks; the method only says what the
    // claim's value is matched against.
    it('puts the token claim input above the lookup method select', () => {
      mountPrincipalsForm()

      expandSettings()
      cy.getTestId('principals-token-claim')
        .closest('.principals-field-group')
        .find('[data-testid="principals-token-claim"], [data-testid="principals-lookup-method"]')
        .then(($els) => {
          expect($els.eq(0).attr('data-testid')).to.equal('principals-token-claim')
        })
    })

    it('enabling principal lookup flips config.principals.enabled', () => {
      mountPrincipalsForm()

      expandSettings()
      cy.getTestId('use-principal-lookup').click({ force: true })

      lastFormChange().then((payload) => {
        expect(payload.config.principals.enabled).to.equal(true)
      })
    })

    // The switch's label is a real `<label for>`, so its text is part of the
    // control's hit area. A nested KLabel used to make it a `<label>` inside a
    // `<label>`, which silently dropped that.
    it('flips config.principals.enabled when the toggle label text is clicked', () => {
      mountPrincipalsForm()

      expandSettings()
      cy.getTestId('principals-lookup-label').click()
      cy.getTestId('use-principal-lookup').should('be.checked')

      lastFormChange().then((payload) => {
        expect(payload.config.principals.enabled).to.equal(true)
      })
    })

    // The info icon sits inside that same label: it opens the tooltip and must
    // not double as a way to flip the switch.
    it('does not flip the toggle when its info icon is clicked', () => {
      mountPrincipalsForm()

      expandSettings()
      cy.getTestId('use-principal-lookup').should('not.be.checked')
      cy.getTestId('principals-lookup-label').parent().find('.tooltip-trigger-icon').click()
      cy.getTestId('use-principal-lookup').should('not.be.checked')
    })

    it('pre-fills the default `sub` token claim into the model when none is set', () => {
      mountPrincipalsForm()

      expandSettings()
      cy.getTestId('principals-token-claim').should('have.value', 'sub')

      lastFormChange().then((payload) => {
        expect(payload.config.principals.principal_claim).to.deep.equal(['sub'])
      })
    })

    it('keeps a saved token claim instead of pre-filling it', () => {
      mountPrincipalsForm({
        isEditing: true,
        model: createPrincipalsModel({
          principals: { ...DEFAULT_PRINCIPALS_MODEL, principal_claim: ['user', 'employee_id'] },
        }),
      })

      expandSettings()
      cy.getTestId('principals-token-claim').should('have.value', 'user.employee_id')
    })

    it('does not pre-fill the token claim when editing a record that has none', () => {
      mountPrincipalsForm({ isEditing: true })

      expandSettings()
      cy.getTestId('principals-token-claim').should('have.value', '')

      // Edit-load must leave the saved (unset) claim alone rather than dirtying the form
      cy.get('@onFormChange').should((spy: any) => {
        for (const args of spy.args) {
          expect(args[0]?.config?.principals?.principal_claim ?? null).to.equal(null)
        }
      })
    })

    it('does not re-prefill the token claim after the user clears it', () => {
      mountPrincipalsForm()

      expandSettings()
      cy.getTestId('use-principal-lookup').click({ force: true })
      cy.getTestId('principals-token-claim').clear()
      cy.getTestId('principals-token-claim').should('have.value', '')

      lastFormChange().then((payload) => {
        expect(payload.config.principals.principal_claim).to.equal(null)
      })
    })

    it('writes the token claim as a dot-notation path array', () => {
      mountPrincipalsForm()

      expandSettings()
      cy.getTestId('use-principal-lookup').click({ force: true })
      cy.getTestId('principals-token-claim').clear()
      cy.getTestId('principals-token-claim').type('user.employee_id')

      lastFormChange().then((payload) => {
        expect(payload.config.principals.principal_claim).to.deep.equal(['user', 'employee_id'])
      })
    })

    it('treats escaped periods in the token claim as literal dots', () => {
      mountPrincipalsForm()

      expandSettings()
      cy.getTestId('use-principal-lookup').click({ force: true })
      cy.getTestId('principals-token-claim').clear()
      cy.getTestId('principals-token-claim').type('workload\\.id')

      lastFormChange().then((payload) => {
        expect(payload.config.principals.principal_claim).to.deep.equal(['workload.id'])
      })
    })

    it('unsets the token claim (null, not []) when the input is cleared', () => {
      mountPrincipalsForm({
        model: createPrincipalsModel({
          principals: { ...DEFAULT_PRINCIPALS_MODEL, principal_claim: ['user'] },
        }),
      })

      expandSettings()
      cy.getTestId('use-principal-lookup').click({ force: true })
      cy.getTestId('principals-token-claim').clear()

      lastFormChange().then((payload) => {
        expect(payload.config.principals.principal_claim).to.equal(null)
      })
    })

    it('shows the custom identity name input only for the custom claim lookup method', () => {
      mountPrincipalsForm()

      expandSettings()
      cy.getTestId('use-principal-lookup').click({ force: true })
      cy.getTestId('principals-custom-identity-name').should('not.exist')

      cy.getTestId('principals-lookup-method').click()
      cy.getTestId('select-item-custom-identity').click()

      cy.getTestId('principals-custom-identity-name').should('exist')
    })

    it('toggles linked consumers and consumer groups independently', () => {
      mountPrincipalsForm()

      expandSettings()
      cy.getTestId('use-principal-lookup').click({ force: true })
      cy.getTestId('principals-match-consumer').uncheck({ force: true })

      // Consumer groups stays enabled and keeps its own value
      cy.getTestId('principals-match-consumer-groups').should('not.be.disabled').should('be.checked')

      lastFormChange().then((payload) => {
        expect(payload.config.principals.match_consumer).to.equal(false)
        expect(payload.config.principals.match_consumer_groups).to.equal(true)
      })

      cy.getTestId('principals-match-consumer-groups').uncheck({ force: true })

      lastFormChange().then((payload) => {
        expect(payload.config.principals.match_consumer).to.equal(false)
        expect(payload.config.principals.match_consumer_groups).to.equal(false)
      })
    })

    it('shows the DP version alert when a data plane is older than 3.15', () => {
      mountPrincipalsForm({ formsConfig: { dataPlaneVersions: ['3.14.1.0', '3.15.0.0'] } })

      expandSettings()
      cy.getTestId('oidc-principals-dp-version-alert').should('be.visible')
    })

    it('hides the DP version alert when all data planes are 3.15+', () => {
      mountPrincipalsForm({ formsConfig: { dataPlaneVersions: ['3.15.0.0', '3.16.0.0'] } })

      expandSettings()
      cy.getTestId('oidc-principals-dp-version-alert').should('not.exist')
    })

    it('shows the principals creation guide when lookup is on and the host resolved it visible', () => {
      mountPrincipalsForm({ formsConfig: { principalsCreationGuideVisible: true } })

      expandSettings()
      cy.getTestId('use-principal-lookup').click({ force: true })
      cy.getTestId('principals-create-guide').should('be.visible')
    })
  })

  // ── P: Just-in-time principal provisioning (principals.jit) ─────────────────

  describe('just-in-time principal provisioning (principals.jit)', () => {
    const expandSettings = () => {
      cy.getTestId('principals-lookup-settings').findTestId('collapse-trigger-content').click()
    }

    // The jit fields follow the principal lookup toggle, so anything that
    // interacts with them mounts with lookup already on.
    const lookupOnModel = (jit: Record<string, any> | null = null) => createPrincipalsModel({
      principals: { ...DEFAULT_PRINCIPALS_MODEL, enabled: true, jit },
    })

    it('renders in gateway-manager when the schema carries jit', () => {
      mountPrincipalsForm({ withJit: true })

      expandSettings()
      cy.getTestId('principals-jit-all-claims').should('exist')
    })

    it('renders in ai-manager when the schema carries jit', () => {
      mountPrincipalsForm({ withJit: true, aiManager: true })

      expandSettings()
      cy.getTestId('principals-jit-all-claims').should('exist')
    })

    it('does not render, and leaves the model alone, when the schema has no principals.jit record (schema not rolled out)', () => {
      mountPrincipalsForm()

      expandSettings()
      cy.getTestId('principals-jit-all-claims').should('not.exist')

      lastFormChange().then((payload) => {
        expect(payload.config.principals.jit).to.equal(null)
      })
    })

    it('disables the radios while the principal lookup toggle is off', () => {
      mountPrincipalsForm({ withJit: true })

      expandSettings()
      cy.getTestId('principals-jit-all-claims').should('be.disabled')
      cy.getTestId('principals-jit-subset-claims').should('be.disabled')
      cy.getTestId('principals-jit-custom-claims').should('be.disabled')

      cy.getTestId('use-principal-lookup').click({ force: true })
      cy.getTestId('principals-jit-all-claims').should('not.be.disabled')
      cy.getTestId('principals-jit-subset-claims').should('not.be.disabled')
      cy.getTestId('principals-jit-custom-claims').should('not.be.disabled')
    })

    it('renders the radios but disabled when the runtime is below 2.3', () => {
      mountPrincipalsForm({
        isEditing: true,
        withJit: true,
        aiManager: true,
        minRuntimeVersion: '2.2',
        model: lookupOnModel({ all_claims: false, claims: null }),
      })

      cy.getTestId('principals-jit-all-claims').should('be.disabled')
      cy.getTestId('principals-jit-subset-claims').should('be.disabled')
      cy.getTestId('principals-jit-custom-claims').should('be.disabled')
    })

    it('renders the radios enabled when the runtime meets 2.3', () => {
      mountPrincipalsForm({
        isEditing: true,
        withJit: true,
        aiManager: true,
        minRuntimeVersion: '2.3',
        model: lookupOnModel({ all_claims: false, claims: null }),
      })

      cy.getTestId('principals-jit-all-claims').should('not.be.disabled')
      cy.getTestId('principals-jit-subset-claims').should('not.be.disabled')
      cy.getTestId('principals-jit-custom-claims').should('not.be.disabled')
    })

    // A real create hands the form no draft, so the engine fills the whole model
    // from schema defaults first — including `jit: { all_claims: false }`. The
    // prefill has to win over that fill, not just over a missing record.
    it('prefills share-all-claims on a blank create, over the schema-default fill', () => {
      mountPrincipalsForm({ withJit: true, model: {} })

      expandSettings()
      cy.getTestId('principals-jit-all-claims').should('be.checked')
      cy.getTestId('principals-jit-subset-claims').should('not.be.checked')
      cy.getTestId('principals-jit-custom-claims').should('not.be.checked')
      cy.getTestId('principals-jit-claims').should('not.exist')

      lastFormChange().then((payload) => {
        expect(payload.config.principals.jit).to.deep.equal({ all_claims: true, claims: null })
      })
    })

    // Switching the auth mode tears down and recreates the lookup settings, so a
    // setup-time prefill in that component would re-apply over the user's choice.
    it('keeps the sub-and-iss choice across an auth mode switch on create', () => {
      mountPrincipalsForm({ withJit: true, model: {} })

      expandSettings()
      cy.getTestId('principals-jit-subset-claims').click({ force: true })

      cy.getTestId('oidc-auth-mode-external').click({ force: true })
      expandSettings()
      cy.getTestId('principals-jit-all-claims').should('not.be.checked')
      cy.getTestId('principals-jit-subset-claims').should('be.checked')

      lastFormChange().then((payload) => {
        expect(payload.config.principals.jit).to.deep.equal({ all_claims: false, claims: null })
      })
    })

    it('prefills share-all-claims when the host draft carries no jit record', () => {
      mountPrincipalsForm({ withJit: true })

      expandSettings()
      cy.getTestId('principals-jit-all-claims').should('be.checked')
      cy.getTestId('principals-jit-subset-claims').should('not.be.checked')
      cy.getTestId('principals-jit-custom-claims').should('not.be.checked')

      lastFormChange().then((payload) => {
        expect(payload.config.principals.jit).to.deep.equal({ all_claims: true, claims: null })
      })
    })

    // Below 2.3 all controls are disabled, so a prefilled record would be
    // config the user cannot undo on a runtime that does not understand it.
    it('does not prefill while the version lock is on', () => {
      mountPrincipalsForm({ withJit: true, aiManager: true, minRuntimeVersion: '2.2' })

      expandSettings()
      cy.getTestId('principals-jit-all-claims').should('not.be.checked')
      cy.getTestId('principals-jit-subset-claims').should('not.be.checked')
      cy.getTestId('principals-jit-custom-claims').should('not.be.checked')
      cy.getTestId('principals-jit-claims').should('not.exist')

      lastFormChange().then((payload) => {
        expect(payload.config.principals.jit).to.equal(null)
      })
    })

    it('prefills share-all-claims when editing a plugin saved before jit existed', () => {
      mountPrincipalsForm({
        isEditing: true,
        withJit: true,
        model: createPrincipalsModel(),
      })

      expandSettings()
      cy.getTestId('principals-jit-all-claims').should('be.checked')

      lastFormChange().then((payload) => {
        expect(payload.config.principals.jit).to.deep.equal({ all_claims: true, claims: null })
      })
    })

    it('custom claims radio shows the input, stash-restores the list, and subset writes claims: null', () => {
      mountPrincipalsForm({ withJit: true, model: lookupOnModel() })

      expandSettings()
      cy.getTestId('principals-jit-custom-claims').click({ force: true })
      cy.getTestId('principals-jit-claims').should('be.visible').and('have.value', '')
      cy.getTestId('principals-jit-claims').type('suba, issa')

      lastFormChange().then((payload) => {
        expect(payload.config.principals.jit).to.deep.equal({ all_claims: false, claims: ['suba', 'issa'] })
      })

      // Leaving custom nulls the claims and hides the input…
      cy.getTestId('principals-jit-subset-claims').click({ force: true })
      cy.getTestId('principals-jit-claims').should('not.exist')

      lastFormChange().then((payload) => {
        expect(payload.config.principals.jit).to.deep.equal({ all_claims: false, claims: null })
      })

      // …a second leave-custom click must not clobber the stash (the claims
      // are already empty, so there is nothing new to cache)…
      cy.getTestId('principals-jit-all-claims').click({ force: true })
      cy.getTestId('principals-jit-subset-claims').click({ force: true })

      lastFormChange().then((payload) => {
        expect(payload.config.principals.jit).to.deep.equal({ all_claims: false, claims: null })
      })

      // …and returning to custom restores what was typed
      cy.getTestId('principals-jit-custom-claims').click({ force: true })
      cy.getTestId('principals-jit-claims').should('be.visible').and('have.value', 'suba, issa')

      lastFormChange().then((payload) => {
        expect(payload.config.principals.jit).to.deep.equal({ all_claims: false, claims: ['suba', 'issa'] })
      })
    })

    it('keeps the custom radio selected while its input is empty (payload stays subset-shaped)', () => {
      mountPrincipalsForm({ withJit: true, model: lookupOnModel() })

      expandSettings()
      cy.getTestId('principals-jit-custom-claims').click({ force: true })
      cy.getTestId('principals-jit-custom-claims').should('be.checked')
      cy.getTestId('principals-jit-claims').should('be.visible').and('have.value', '')

      lastFormChange().then((payload) => {
        expect(payload.config.principals.jit).to.deep.equal({ all_claims: false, claims: null })
      })

      // Selecting subset explicitly is what flips the choice back
      cy.getTestId('principals-jit-subset-claims').click({ force: true })
      cy.getTestId('principals-jit-subset-claims').should('be.checked')
      cy.getTestId('principals-jit-custom-claims').should('not.be.checked')
      cy.getTestId('principals-jit-claims').should('not.exist')
    })

    it('writes comma-separated claims as a string array and nulls them when cleared', () => {
      mountPrincipalsForm({ withJit: true, model: lookupOnModel() })

      expandSettings()
      cy.getTestId('principals-jit-custom-claims').click({ force: true })
      cy.getTestId('principals-jit-claims').type('sub, email')

      lastFormChange().then((payload) => {
        expect(payload.config.principals.jit.claims).to.deep.equal(['sub', 'email'])
      })

      cy.getTestId('principals-jit-claims').clear()

      lastFormChange().then((payload) => {
        expect(payload.config.principals.jit.claims).to.equal(null)
      })
    })

    it('keeps a saved jit record on edit instead of prefilling over it', () => {
      mountPrincipalsForm({
        isEditing: true,
        withJit: true,
        model: lookupOnModel({ all_claims: false, claims: ['email'] }),
      })

      expandSettings()
      cy.getTestId('principals-jit-custom-claims').should('be.checked')
      cy.getTestId('principals-jit-claims').should('have.value', 'email')

      lastFormChange().then((payload) => {
        expect(payload.config.principals.jit).to.deep.equal({ all_claims: false, claims: ['email'] })
      })

      // Leaving custom nulls the list; returning to custom restores it
      cy.getTestId('principals-jit-all-claims').click({ force: true })
      cy.getTestId('principals-jit-custom-claims').click({ force: true })

      lastFormChange().then((payload) => {
        expect(payload.config.principals.jit).to.deep.equal({ all_claims: false, claims: ['email'] })
      })
    })
  })

  // ── Q: Delegated principals (principals.actors) ─────────────────────────────

  describe('delegated principals (principals.actors)', () => {
    const expandSettings = () => {
      cy.getTestId('principals-lookup-settings').findTestId('collapse-trigger-content').click()
    }

    // The actors fields follow the principal lookup toggle, so anything that
    // interacts with them mounts with lookup already on.
    const lookupOnModel = (actors: Record<string, any> | null = null) => createPrincipalsModel({
      principals: { ...DEFAULT_PRINCIPALS_MODEL, enabled: true, ...(actors ? { actors } : {}) },
    })

    // Open the block and add `count` rows on top of the one it starts with.
    const enableActors = (extraRows = 0) => {
      expandSettings()
      cy.getTestId('principals-actors-enabled').click({ force: true })
      for (let i = 0; i < extraRows; i++) {
        cy.getTestId('add-actor-source-action').click()
      }
    }

    // Every row's select keeps its items in the DOM, so pick from the open one.
    const selectSourceType = (row: number, type: 'client_id' | 'claim' | 'act_chain') => {
      cy.getTestId('principals-actors-source-type').eq(row).click()
      cy.getTestId(`select-item-${type}`).filter(':visible').click()
    }

    it('does not render, and leaves the model alone, when the schema has no actors record', () => {
      mountPrincipalsForm({ model: lookupOnModel() })

      expandSettings()
      cy.getTestId('principals-actors-enabled').should('not.exist')

      lastFormChange().then((payload) => {
        expect(payload.config.principals.actors ?? null).to.equal(null)
      })
    })

    it('renders in gateway-manager when the schema carries actors', () => {
      mountPrincipalsForm({ withActors: true })

      expandSettings()
      cy.getTestId('principals-actors-enabled').should('exist')
    })

    it('renders in ai-manager when the schema carries actors', () => {
      mountPrincipalsForm({ withActors: true, aiManager: true })

      expandSettings()
      cy.getTestId('principals-actors-enabled').should('exist')
    })

    // The gateway rejects actors.enabled without principals.enabled, so the
    // toggle is inert until principal lookup is on.
    it('disables the toggle while the principal lookup toggle is off', () => {
      mountPrincipalsForm({ withActors: true })

      expandSettings()
      cy.getTestId('principals-actors-enabled').should('be.disabled')

      cy.getTestId('use-principal-lookup').click({ force: true })
      cy.getTestId('principals-actors-enabled').should('not.be.disabled')
    })

    it('renders the toggle but disabled when the runtime is below 2.4', () => {
      mountPrincipalsForm({
        isEditing: true,
        withActors: true,
        aiManager: true,
        minRuntimeVersion: '2.3',
        model: lookupOnModel(),
      })

      cy.getTestId('principals-actors-enabled').should('be.disabled')
    })

    it('renders the toggle enabled when the runtime meets 2.4', () => {
      mountPrincipalsForm({
        isEditing: true,
        withActors: true,
        aiManager: true,
        minRuntimeVersion: '2.4',
        model: lookupOnModel(),
      })

      cy.getTestId('principals-actors-enabled').should('not.be.disabled')
    })

    // Same as the lookup toggle above: the label text is part of the switch's
    // hit area.
    it('flips the actors toggle when its label text is clicked', () => {
      mountPrincipalsForm({ withActors: true, model: lookupOnModel() })

      expandSettings()
      cy.getTestId('principals-actors-label').click()
      cy.getTestId('principals-actors-enabled').should('be.checked')

      lastFormChange().then((payload) => {
        expect(payload.config.principals.actors.enabled).to.equal(true)
      })
    })

    // A locked toggle stays locked from its label too, not just from the switch.
    it('does not flip the actors toggle from its label while the version lock disables it', () => {
      mountPrincipalsForm({
        isEditing: true,
        withActors: true,
        aiManager: true,
        minRuntimeVersion: '2.3',
        model: lookupOnModel(),
      })

      expandSettings()
      cy.getTestId('principals-actors-enabled').should('be.disabled')
      cy.getTestId('principals-actors-label').click()
      cy.getTestId('principals-actors-enabled').should('not.be.checked')
    })

    // `actor` is the gateway's word and `Look up actor principals` is the
    // toggle's, so the section states the link in plain sight under it. Asserted
    // because it is the only place the two terms are tied together outside a
    // tooltip.
    it('explains that an actor is a delegated principal, visibly rather than in a tooltip', () => {
      mountPrincipalsForm({ withActors: true, model: lookupOnModel() })

      enableActors()
      cy.getTestId('principals-actors-description')
        .should('be.visible')
        .and('contain.text', 'delegated to act for the authenticated subject principal')
    })

    // The record is optional and never prefilled: it only exists once the user
    // turns the block on, and it opens with one row to fill in.
    it('leaves the record absent until the toggle creates it, with one source row', () => {
      mountPrincipalsForm({ withActors: true, model: lookupOnModel() })

      expandSettings()
      cy.getTestId('principals-actors-source-type').should('not.exist')

      lastFormChange().then((payload) => {
        expect(payload.config.principals.actors ?? null).to.equal(null)
      })

      cy.getTestId('principals-actors-enabled').click({ force: true })
      cy.getTestId('principals-actors-source-type').should('have.length', 1)

      lastFormChange().then((payload) => {
        expect(payload.config.principals.actors.enabled).to.equal(true)
        expect(payload.config.principals.actors.sources).to.have.length(1)
      })
    })

    it('adds source rows up to the schema maximum of 5 and removes them again', () => {
      mountPrincipalsForm({ withActors: true, model: lookupOnModel() })

      enableActors(4)
      cy.getTestId('principals-actors-source-type').should('have.length', 5)
      cy.getTestId('add-actor-source-action').should('be.disabled')

      cy.getTestId('remove-actor-source-action').eq(0).click()
      cy.getTestId('principals-actors-source-type').should('have.length', 4)
      cy.getTestId('add-actor-source-action').should('not.be.disabled')
    })

    it('shows the claim input only for a claim source and writes a dot-notation path', () => {
      mountPrincipalsForm({ withActors: true, model: lookupOnModel() })

      enableActors()
      cy.getTestId('principals-actors-source-claim').should('not.exist')

      selectSourceType(0, 'claim')
      cy.getTestId('principals-actors-source-claim').should('be.visible')
      cy.getTestId('principals-actors-source-claim').type('agent\\.id.sub')

      lastFormChange().then((payload) => {
        expect(payload.config.principals.actors.sources[0]).to.deep.include({
          type: 'claim',
          claim: ['agent.id', 'sub'],
        })
      })

      // The claim is rejected for any other type, so it never rides along
      selectSourceType(0, 'client_id')
      cy.getTestId('principals-actors-source-claim').should('not.exist')

      lastFormChange().then((payload) => {
        expect(payload.config.principals.actors.sources[0].claim ?? null).to.equal(null)
      })
    })

    it('shows max depth only for an act chain source, seeded with the schema default', () => {
      mountPrincipalsForm({ withActors: true, model: lookupOnModel() })

      enableActors()
      cy.getTestId('principals-actors-source-max-depth').should('not.exist')

      selectSourceType(0, 'act_chain')
      cy.getTestId('principals-actors-source-max-depth').should('have.value', '5')

      lastFormChange().then((payload) => {
        expect(payload.config.principals.actors.sources[0].max_depth).to.equal(5)
      })

      cy.getTestId('principals-actors-source-max-depth').clear()
      cy.getTestId('principals-actors-source-max-depth').type('3')

      lastFormChange().then((payload) => {
        expect(payload.config.principals.actors.sources[0].max_depth).to.equal(3)
      })

      selectSourceType(0, 'client_id')
      cy.getTestId('principals-actors-source-max-depth').should('not.exist')
    })

    it('flags a second client ID source before the gateway does', () => {
      mountPrincipalsForm({ withActors: true, model: lookupOnModel() })

      enableActors(1)
      selectSourceType(0, 'client_id')
      cy.getTestId('ff-field-errors-config.principals.actors.sources').should('not.exist')

      selectSourceType(1, 'client_id')
      cy.getTestId('ff-field-errors-config.principals.actors.sources')
        .should('contain.text', "Only one 'client_id' token claim source is allowed.")

      // Multiple claim sources are allowed, so switching one clears the error
      selectSourceType(1, 'claim')
      cy.getTestId('ff-field-errors-config.principals.actors.sources').should('not.exist')
    })

    // One source is the common case, and the list can't go empty while the block
    // is on, so the last row offers nothing to remove.
    it('hides the remove button once a single source row is left', () => {
      mountPrincipalsForm({ withActors: true, model: lookupOnModel() })

      enableActors(1)
      cy.getTestId('remove-actor-source-action').should('have.length', 2)

      cy.getTestId('remove-actor-source-action').eq(0).click()
      cy.getTestId('principals-actors-source-type').should('have.length', 1)
      cy.getTestId('remove-actor-source-action').should('not.exist')

      lastFormChange().then((payload) => {
        expect(payload.config.principals.actors.sources).to.have.length(1)
      })
    })

    // Unreachable from the UI now that the last row stays, but a record saved
    // through decK or the API can still arrive with none.
    it('asks for at least one source when a saved record has none', () => {
      mountPrincipalsForm({
        isEditing: true,
        withActors: true,
        model: lookupOnModel({ enabled: true, principal_by: null, sources: null }),
      })

      expandSettings()
      cy.getTestId('principals-actors-source-type').should('not.exist')
      cy.getTestId('ff-field-errors-config.principals.actors.sources')
        .should('contain.text', 'Add at least one actor source')
    })

    // An absent `principal_by` means the actors inherit the subject's lookup, so
    // the dropdown states that choice instead of leaving it to an empty input.
    it('starts the actor lookup method on inherit and reveals the name only for custom', () => {
      mountPrincipalsForm({ withActors: true, model: lookupOnModel() })

      enableActors()
      cy.getTestId('principals-actors-principal-by-method').should('exist')
      cy.getTestId('principals-actors-principal-by').should('not.exist')

      lastFormChange().then((payload) => {
        expect(payload.config.principals.actors.principal_by ?? null).to.equal(null)
      })

      cy.getTestId('principals-actors-principal-by-method').click()
      cy.getTestId('select-item-custom').filter(':visible').click()
      cy.getTestId('principals-actors-principal-by').should('be.visible').type('Agent_ID')

      lastFormChange().then((payload) => {
        expect(payload.config.principals.actors.principal_by).to.equal('Agent_ID')
      })

      // Going back to inherit unsets the name rather than shipping the last one typed
      cy.getTestId('principals-actors-principal-by-method').click()
      cy.getTestId('select-item-inherit').filter(':visible').click()
      cy.getTestId('principals-actors-principal-by').should('not.exist')

      lastFormChange().then((payload) => {
        expect(payload.config.principals.actors.principal_by).to.equal(null)
      })
    })

    it('restores a saved record on edit and clears the rows when turned back off', () => {
      mountPrincipalsForm({
        isEditing: true,
        withActors: true,
        model: lookupOnModel({
          enabled: true,
          principal_by: 'Agent_ID',
          sources: [{ type: 'claim', claim: ['agent', 'id'], max_depth: null }],
        }),
      })

      expandSettings()
      cy.getTestId('principals-actors-enabled').should('be.checked')
      cy.getTestId('principals-actors-source-claim').should('have.value', 'agent.id')
      cy.getTestId('principals-actors-principal-by').should('have.value', 'Agent_ID')

      cy.getTestId('principals-actors-enabled').click({ force: true })
      cy.getTestId('principals-actors-source-type').should('not.exist')

      lastFormChange().then((payload) => {
        expect(payload.config.principals.actors.enabled).to.equal(false)
        expect(payload.config.principals.actors.sources).to.equal(null)
        expect(payload.config.principals.actors.principal_by).to.equal(null)
      })

      // Turning it back on in the same session restores what was entered
      cy.getTestId('principals-actors-enabled').click({ force: true })
      cy.getTestId('principals-actors-source-claim').should('have.value', 'agent.id')

      lastFormChange().then((payload) => {
        expect(payload.config.principals.actors.principal_by).to.equal('Agent_ID')
        expect(payload.config.principals.actors.sources[0].claim).to.deep.equal(['agent', 'id'])
      })
    })

    it('shows the actors errors of a failed save on their own controls', () => {
      mountPrincipalsForm({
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

      cy.getTestId('ff-field-errors-config.principals.actors')
        .should('contain.text', 'sources is required when enabled')
      cy.getTestId('principals-actors-source-claim').closest('.k-input').should('contain.text', 'unknown claim')
      cy.getTestId('principals-actors-principal-by').closest('.k-input').should('contain.text', 'unknown identity')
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

  it('hides jwks_uri while verify_signature is off and shows it when toggled on', () => {
    mountForm({
      model: createModel({
        token_exchange: {
          cache: { enabled: true },
          request: { audience: ['my-api'], scopes: null, empty_audience: false, empty_scopes: false },
          subject_token_issuers: [issuerItem],
        },
      }),
    })

    clickTab('advanced')

    cy.getTestId('ff-config.token_exchange.subject_token_issuers.0.jwks_uri').should('not.be.visible')

    cy.getTestId('ff-config.token_exchange.subject_token_issuers.0.verify_signature').check({ force: true })

    cy.getTestId('ff-config.token_exchange.subject_token_issuers.0.jwks_uri').should('be.visible')
  })
})

// ── Q: config.redis conditional visibility based on session_storage ────────────

describe('config.redis visibility based on session_storage', () => {
  it('hides config.redis when session_storage is not redis', () => {
    mountForm({
      model: createModel({ session_storage: 'cookie' }),
    })

    clickTab('advanced')

    cy.getTestId('redis-config-card').should('not.be.visible')
  })

  it('shows config.redis when session_storage is redis', () => {
    mountForm({
      model: createModel({ session_storage: 'redis' }),
    })

    clickTab('advanced')

    cy.getTestId('redis-config-card').should('be.visible')
  })

  it('shows config.redis after switching session_storage to redis', () => {
    mountForm({
      model: createModel({ session_storage: 'cookie' }),
    })

    clickTab('advanced')

    cy.getTestId('redis-config-card').should('not.be.visible')

    cy.getTestId('ff-config.session_storage').first().click()
    cy.get('[data-testid="select-item-redis"]:visible').click()

    cy.getTestId('redis-config-card').should('be.visible')
  })
})

// ── R: The additional settings collapse without the principal lookup one ──────

// `showPrincipalsFields` has no call site yet — it always defaults to true — so
// the host slot's independence from the principal lookup content is covered on
// the component itself.
describe('PrincipalLookupSettings without the principal lookup content', () => {
  const mountLookupSettings = (showPrincipalsFields: boolean) => {
    cy.mount(() => h(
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
  }

  it('renders both collapses while the principal lookup content is shown', () => {
    mountLookupSettings(true)

    cy.getTestId('principals-lookup-settings').should('exist')
    cy.getTestId('principals-additional-settings').should('exist')
  })

  it('drops the principal lookup collapse but keeps the additional settings one', () => {
    mountLookupSettings(false)

    cy.getTestId('principals-lookup-settings').should('not.exist')
    cy.getTestId('principals-additional-settings').should('exist')

    expandAdditionalSettings()
    cy.getTestId('hosted-advanced-settings').should('be.visible')
  })
})
