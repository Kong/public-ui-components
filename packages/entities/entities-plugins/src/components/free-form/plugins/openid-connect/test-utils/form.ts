import { expect, vi } from 'vitest'
import type { Locator } from 'vitest/browser'
import { ref, shallowRef } from 'vue'
import { cloneDeep } from 'lodash-es'
import { mockRequest, renderComponent } from '@test-utils/browser'
import { FORMS_CONFIG } from '../../../const'
import OpenidConnectForm from '../OpenidConnectForm.vue'
import type { FieldError, FormSchema } from '@kong-ui-public/freeform'
import { REDIS_PARTIAL_INFO } from '../../../const'
import { FEATURE_FLAGS, USE_SECRET_INPUT_KEY } from '../../../../../constants'
import { PLUGIN_CONTEXT_KEY } from '../../../plugin-context'
import { PLUGIN_FORM_FIELD_ERRORS } from '../../../field-errors/context'
import schemaOidc from '../../../../../../fixtures/schemas/oidc'


// ─── Constants ────────────────────────────────────────────────────────────────

// The 8 credential auth methods; `session` is presented separately (radio group on
// Konnect, switch on Kong Manager) but still stored in config.auth_methods.
export const AUTH_METHOD_VALUES = [
  'authorization_code',
  'bearer',
  'client_credentials',
  'password',
  'introspection',
  'userinfo',
  'kong_oauth2',
  'refresh_token',
] as const

export const AUTH_METHOD_LABELS: Record<typeof AUTH_METHOD_VALUES[number], string> = {
  authorization_code: 'Authorization code flow',
  bearer: 'Bearer access token',
  client_credentials: 'Client credentials grant',
  password: 'Passwords grant',
  introspection: 'Introspection',
  userinfo: 'UserInfo',
  kong_oauth2: 'Kong OAuth',
  refresh_token: 'Refresh token',
}

export const KONG_IDENTITY_METHODS = ['bearer', 'client_credentials', 'introspection', 'userinfo']

// `config.shorthand_fields` holds deprecated aliases the backend keeps in sync with their
// canonical fields (see PluginEntityForm.vue's stripUnknownConfigFields). They live in a
// separate array from `fields[]`, so the free-form renderer never builds `ff-*` testids for
// them. Derive the expected testids from the fixture itself rather than hand-maintaining
// the ~30-entry list.
export const SHORTHAND_FIELD_TEST_IDS = (() => {
  const configField = ((schemaOidc as any).fields as any[]).find(f => 'config' in f)
  return (configField.config.shorthand_fields as any[]).map((entry) => {
    const [name, def] = Object.entries(entry)[0] as [string, any]
    const prefix = def.type === 'array' ? 'ff-array-config' : 'ff-config'
    return `${prefix}.${name}`
  })
})()

// Testids for Common tab fields. Array fields render as ArrayField → `ff-array-{path}`;
// scalar fields render as `ff-{path}`.
export const COMMON_FIELD_PATHS = ['ff-array-config.client_id', 'ff-array-config.client_secret', 'ff-config.issuer'] as const

// All Authorization tab fields are arrays → `ff-array-{path}`
export const AUTH_FIELD_PATHS = [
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
export const PRINCIPALS_SCHEMA_FIELD = {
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
export const JIT_SCHEMA_FIELD = {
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
export const ACTORS_SCHEMA_FIELD = {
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

export const DEFAULT_PRINCIPALS_MODEL = {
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
export const CREDENTIAL_CLAIMS_SCHEMA_FIELD = {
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

export const CREDENTIAL_CLAIM_SHORTHAND = {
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
export const createSchema = (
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
      principals.principals.fields.push(cloneDeep(JIT_SCHEMA_FIELD) as any)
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
export const createModel = (configOverrides: Record<string, any> = {}) => ({
  config: {
    auth_methods: [...AUTH_METHOD_VALUES, 'session'],
    audience_claim: ['aud'],
    ...configOverrides,
  },
})

export const createPrincipalsModel = (configOverrides: Record<string, any> = {}) => createModel({
  principals: cloneDeep(DEFAULT_PRINCIPALS_MODEL),
  ...configOverrides,
})

// ─── Mount helper ─────────────────────────────────────────────────────────────

export interface MountOptions {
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
  /** FormConfig.emptyFieldValue: AI Manager's auth strategy form uses 'undefined' */
  emptyFieldValue?: 'null' | 'undefined'
  /** Opt in to SecretInput for encrypted free-form fields. */
  useSecretInput?: boolean
  /** The errors of a failed save, shown on the fields and in the error summary */
  fieldErrors?: FieldError[]
  /** Turn on `KM_OIDC_GROUPED_CONFIG`: the grouped left-nav layout instead of the tabs */
  groupedConfig?: boolean
}

export const mountForm = async (options: MountOptions = {}) => {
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
    emptyFieldValue,
    useSecretInput = false,
    fieldErrors,
    groupedConfig = false,
  } = options

  const onFormChange = vi.fn()

  const screen = await renderComponent(OpenidConnectForm as any, {
    props: {
      schema: createSchema(withPrincipals, withCredentialClaims, withUnmarkedCredentialClaims, withJit, withActors),
      formConfig: minRuntimeVersion || emptyFieldValue
        ? {
          ...(minRuntimeVersion ? { minRuntimeVersion } : {}),
          ...(emptyFieldValue ? { emptyFieldValue } : {}),
        }
        : undefined,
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
        [USE_SECRET_INPUT_KEY as symbol]: ref(useSecretInput),
        ...(groupedConfig ? { [FEATURE_FLAGS.KM_OIDC_GROUPED_CONFIG]: true } : {}),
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

export type MountedForm = Awaited<ReturnType<typeof mountForm>>

// Konnect + principals schema, with auth servers API stubbed.
export const mountPrincipalsForm = async (
  options: MountOptions = {},
  servers: Array<Record<string, any>> = [],
  clients: Array<Record<string, any>> = [],
) => {
  const getAuthServers = await mockRequest({ method: 'get', url: '**/v1/auth-servers/_computed', body: { data: servers } })
  const getAuthServerClients = await mockRequest({ method: 'get', url: '**/v1/auth-servers/*/clients', body: { data: clients } })

  const form = await mountForm({
    withPrincipals: true,
    model: createPrincipalsModel(),
    ...options,
  })

  return { ...form, getAuthServers, getAuthServerClients }
}

// ─── Tab navigation helpers ───────────────────────────────────────────────────

// Tabs are navigated via data-testid set in the KTabs anchor slot by the implementation.
// Convention: oidc-tab-{name} where name matches the hash without the '#'.
export const clickTab = async (screen: MountedForm['screen'], name: 'common' | 'authorization' | 'advanced') => {
  await screen.getByTestId(`oidc-tab-${name}`).click()
}

// ─── Grouped-layout navigation helpers ────────────────────────────────────────

/**
 * Select a group in the grouped layout's left rail — the `clickTab` of the
 * `KM_OIDC_GROUPED_CONFIG` path. Ids are `OidcGroup.id` from `taxonomy.ts`.
 */
export const selectGroup = async (screen: MountedForm['screen'], groupId: string) => {
  await screen.getByTestId(`oidc-nav-${groupId}`).click()
}

/** Retry the assertions in `callback` until they pass, like `.should(callback)` on a spy in Cypress */
export const waitFor = <T>(callback: () => T) => vi.waitFor(callback, { timeout: 4000 })

/** The link of an entry in the error summary */
export const errorSummaryLink = (screen: MountedForm['screen'], path: string) =>
  screen.getByTestId(`ff-error-summary-item-${path}`).getByCss('.ff-error-summary-link')

/**
 * Click an element that is in the DOM but not visible (a visually hidden input), like `.click({ force: true })` in Cypress.
 * It waits for the element first, because `element()` doesn't retry.
 */
export const forceClick = async (locator: Locator) => {
  await expect.element(locator).toBeInTheDocument()
  // Dispatch the event, so a disabled element is clicked too, as Cypress does
  locator.element().dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
}

// The principals section collapses its content into two sections: the principal
// lookup settings, and the additional settings hosting the auth methods and
// session management.
export const expandSettings = async (screen: MountedForm['screen']) => {
  await screen.getByTestId('principals-lookup-settings').getByTestId('collapse-trigger-content').click()
}

export const expandAdditionalSettings = async (screen: MountedForm['screen']) => {
  await screen.getByTestId('principals-additional-settings').getByTestId('collapse-trigger-content').click()
}
