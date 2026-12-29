/**
 * Starting points for a new OpenID Connect plugin (REDESIGN.md §9.1).
 *
 * The premise: someone creating this plugin does not need a tour of 352
 * fields, they need a known-good configuration for the thing they are actually
 * building. Kong already maintains that content as the example configurations
 * under `/plugins/openid-connect/examples/`; these presets are the handful of
 * them that answer "what are you setting up?", carried into the form.
 *
 * Applying one sets only the fields the example decides, which leaves every
 * other field at its schema default — so the Modified chip reduces the form to
 * exactly the decisions the preset made, each one reviewable. That is the whole
 * mechanism; there is no separate "preset mode" state to get out of.
 *
 * Values are checked against the plugin schema by `presets.spec.ts`: every key
 * must exist, every value must satisfy the field's `one_of`, and — the one that
 * is easy to get wrong — every value must *differ* from the field's default.
 * Setting a field to the value it already has is invisible: it does not count
 * as modified, so the Modified chip would show fewer fields than the card
 * promised and the mechanism above would quietly under-deliver.
 */

/** A starting point offered in create mode. */
export interface OidcPreset {
  /** Stable id — test ids and the dismissal record. */
  id: string
  /** The question this answers, in the user's words. */
  title: string
  /** One line on when to pick it. */
  blurb: string
  /** Config values applied, keyed relative to `config`. */
  config: Record<string, unknown>
  /** Group selected after applying — where the preset's decisions live. */
  landingGroupId: string
  /** The matching page on developer.konghq.com, for "show me the whole thing". */
  docsUrl: string
}

const DOCS_BASE = 'https://developer.konghq.com/plugins/openid-connect/examples'

export const OIDC_PRESETS: OidcPreset[] = [
  {
    id: 'session-auth',
    title: 'Browser session login',
    blurb: 'Redirect users to the provider, then keep them signed in with a session cookie.',
    config: {
      auth_methods: ['authorization_code', 'session'],
      preserve_query_args: true,
    },
    landingGroupId: 'authentication',
    docsUrl: `${DOCS_BASE}/session-auth/`,
  },
  {
    id: 'jwt-access-token',
    title: 'Validate JWT access tokens',
    blurb: 'An API behind a bearer token the provider signed. No redirects, no session.',
    config: {
      auth_methods: ['bearer'],
      bearer_token_param_type: ['header'],
    },
    landingGroupId: 'authentication',
    docsUrl: `${DOCS_BASE}/jwt-access-token/`,
  },
  {
    id: 'client-credentials',
    title: 'Machine-to-machine',
    blurb: 'Service calling service, authenticating as an OAuth client rather than a user.',
    config: {
      auth_methods: ['client_credentials'],
    },
    landingGroupId: 'authentication',
    docsUrl: `${DOCS_BASE}/client-credentials/`,
  },
  {
    id: 'introspection',
    title: 'Opaque tokens (introspection)',
    blurb: 'Tokens the gateway cannot read on its own, so the provider is asked about each one.',
    config: {
      auth_methods: ['introspection'],
    },
    landingGroupId: 'authentication',
    docsUrl: `${DOCS_BASE}/introspection/`,
  },
  {
    id: 'dpop',
    title: 'Sender-constrained tokens (DPoP)',
    blurb: 'A stolen token is useless without the client key that it was bound to.',
    config: {
      auth_methods: ['bearer'],
      proof_of_possession_dpop: 'strict',
    },
    landingGroupId: 'authentication',
    docsUrl: `${DOCS_BASE}/dpop/`,
  },
  {
    id: 'consumer-mapping',
    title: 'Map tokens to Kong consumers',
    blurb: 'Resolve each token to a consumer so rate limiting and ACLs apply per user.',
    config: {
      auth_methods: ['bearer'],
      consumer_claims: ['email'],
    },
    landingGroupId: 'authorization',
    docsUrl: `${DOCS_BASE}/consumer-mapping/`,
  },
]

/**
 * Where the dismissal is remembered. Scoped to the feature rather than to a
 * plugin instance: it is advice on first use, and someone who has waved it away
 * does not want it back on the next plugin they create.
 */
export const PRESETS_DISMISSED_KEY = 'kong-ui-oidc-startup-examples-dismissed'

export function arePresetsDismissed(storage: Pick<Storage, 'getItem'>): boolean {
  try {
    return storage.getItem(PRESETS_DISMISSED_KEY) === 'true'
  } catch {
    // Safari in private mode, and any host that blocks storage: treat an
    // unreadable preference as "not dismissed" rather than failing the form.
    return false
  }
}

export function dismissPresets(storage: Pick<Storage, 'setItem'>): void {
  try {
    storage.setItem(PRESETS_DISMISSED_KEY, 'true')
  } catch {
    // Dismissal is then per-session only, which is still better than throwing.
  }
}
