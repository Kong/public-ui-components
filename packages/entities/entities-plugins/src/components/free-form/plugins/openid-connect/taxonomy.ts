/**
 * Grouping taxonomy for the OpenID Connect plugin configuration form
 * (redesign direction 1a — task-based left nav + search).
 *
 * This is the *metadata layer* that the design handoff asks for. It does not
 * describe fields: type, default, required, options and help text all come from
 * the plugin's config schema at runtime. What lives here is the part the schema
 * cannot tell us — which job-to-be-done a field belongs to, and the handful of
 * labels whose humanized form the generic label formatter gets wrong.
 *
 * Rules this module is held to (enforced by `taxonomy.spec.ts`):
 *
 * 1. Every `config.*` field in the schema maps to **exactly one** group and
 *    subsection. No field may be listed twice, and none may be missing.
 * 2. Every key listed here exists in the schema, except the handful in
 *    `FIELDS_NOT_IN_FIXTURE` that ship in a newer gateway than the test fixture.
 * 3. Group/subsection ids are stable — they key nav state and deep links.
 *
 * Fields are keyed **relative to `config`** (`issuer`, not `config.issuer`),
 * except in the `general` group, which holds plugin-framework fields that live
 * at the root of the plugin entity.
 */

/** A group is one nav item in the left rail. */
export interface OidcGroup {
  /** Stable id — nav state, deep links, test ids. */
  id: string
  /** Nav item and group-view heading. */
  label: string
  /** Sentence under the group heading in the content pane. */
  blurb: string
  /**
   * Which nav section the group sits in. `general` holds the plugin-framework
   * fields shared by every plugin; `oidc` holds the plugin's own config.
   */
  section: 'general' | 'oidc'
  subsections: OidcSubsection[]
}

export interface OidcSubsection {
  /** Stable id, unique within its group. */
  id: string
  /**
   * Uppercase divider above the fields. An empty title renders no header —
   * used when a group's first fields need no heading of their own.
   */
  title: string
  /**
   * Field keys, in render order. Relative to `config` for OIDC groups, and to
   * the plugin entity root for the `general` group.
   */
  fields: string[]
}

/**
 * Fields the plugin entity owns rather than the OIDC schema. `scope` is not a
 * schema field at all — it is the Global/Scoped radio pair plus the entity
 * pickers that `StandardLayout` renders today, carried here as a virtual field
 * so the General group can own it.
 */
export const GENERAL_VIRTUAL_FIELDS = ['scope'] as const

/**
 * Fields that exist in the gateway schema (kong-ee `kong/plugins/openid-connect/
 * schema.lua`) but not yet in `fixtures/schemas/oidc.ts`, which predates 3.15.
 * They are mapped here so the taxonomy is correct against a current control
 * plane; the spec excludes them from its "key exists in the schema" check.
 */
export const FIELDS_NOT_IN_FIXTURE = [
  // Kong Identity principal hydration — rendered through the guided
  // PrincipalsSection UI on Konnect, but still owned by this group.
  'principals',
  // OAuth 2.0 protected-resource metadata (RFC 9728).
  'protected_resource_metadata',
  // Plural replacement for the deprecated `credential_claim`.
  'credential_claims',
  // Which items the cluster cache backend stores (`introspection`, `tokens`).
  'cluster_cache_items',
  // The shared Kong Identity principal cache, keyed by an HMAC pepper.
  'principals_cache',
] as const

/**
 * Where the guided Kong Identity `PrincipalsSection` is pinned, and the config
 * keys it renders itself (REDESIGN.md §3.1).
 *
 * These keys are the one place the taxonomy does not decide where a field
 * appears: when that UI applies it renders them inside Identity & provider,
 * wherever their taxonomy entry says they live. The index must follow, or a
 * field is counted under one nav item and rendered under another — which is
 * exactly what happened to `auth_methods`: the Modified chip reported it in
 * Authentication while the control sat in Identity & provider.
 */
export const PRINCIPALS_SUBSECTION = { groupId: 'identity', subsectionId: 'provider' } as const

export const PRINCIPALS_OWNED_KEYS = ['issuer', 'client_id', 'client_secret', 'principals', 'auth_methods']

/**
 * Keys that never render as a bare field. `principals` is only ever configured
 * through `PrincipalsSection`; where that UI does not apply (Kong Manager, or a
 * host without principals support) the record is not user-facing at all. It
 * must therefore not be counted either — its 14 leaves were inflating the
 * Authorization badge to 38 against 24 reachable fields.
 */
export const NEVER_RENDERED_KEYS = ['principals']

export const OIDC_GROUPS: OidcGroup[] = [
  {
    id: 'general',
    label: 'General',
    section: 'general',
    blurb: 'Plugin-level settings that apply before any OIDC configuration. Same for every plugin.',
    subsections: [
      {
        id: 'general',
        title: '',
        fields: [
          'enabled',
          'scope',
          'protocols',
          'instance_name',
          'tags',
          'condition',
        ],
      },
    ],
  },

  {
    id: 'identity',
    label: 'Identity & provider',
    section: 'oidc',
    blurb: 'Who issues tokens, the client this plugin authenticates as, and how it reaches the provider over the network.',
    subsections: [
      {
        id: 'provider',
        title: 'Provider',
        fields: [
          'issuer',
          'using_pseudo_issuer',
          'protected_resource_metadata',
        ],
      },
      {
        id: 'discovery',
        title: 'Discovery',
        fields: [
          'discovery_headers_names',
          'discovery_headers_values',
        ],
      },
      {
        id: 'client',
        title: 'Client',
        fields: [
          'client_id',
          'client_secret',
          'client_auth',
          'client_arg',
        ],
      },
      {
        id: 'token-endpoint',
        title: 'Token endpoint',
        fields: [
          'token_endpoint',
          'token_endpoint_auth_method',
          'token_headers_names',
          'token_headers_values',
          'token_headers_client',
          'token_headers_replay',
          'token_headers_prefix',
          'token_headers_grants',
          'token_post_args_names',
          'token_post_args_values',
          'token_post_args_client',
        ],
      },
      {
        id: 'pushed-authorization',
        title: 'Pushed authorization requests',
        fields: [
          'pushed_authorization_request_endpoint',
          'pushed_authorization_request_endpoint_auth_method',
          'require_pushed_authorization_requests',
          'require_signed_request_object',
        ],
      },
      {
        id: 'network',
        title: 'Network & TLS',
        fields: [
          'http_version',
          'timeout',
          'keepalive',
          'ssl_verify',
          'http_proxy',
          'http_proxy_authorization',
          'https_proxy',
          'https_proxy_authorization',
          'no_proxy',
        ],
      },
    ],
  },

  {
    id: 'authentication',
    label: 'Authentication',
    section: 'oidc',
    blurb: 'How incoming requests prove who they are — the grants accepted, where credentials are read from, and what happens when they fail.',
    subsections: [
      {
        id: 'grants',
        title: 'Grants & flows',
        fields: [
          'auth_methods',
          'scopes',
          'response_type',
          'response_mode',
          'refresh_tokens',
          'hide_credentials',
          'run_on_preflight',
        ],
      },
      {
        id: 'credential-location',
        title: 'Where credentials are read from',
        fields: [
          'bearer_token_param_type',
          'bearer_token_header_name',
          'bearer_token_cookie_name',
          'client_credentials_param_type',
          'password_param_type',
          'id_token_param_type',
          'id_token_param_name',
          'refresh_token_param_type',
          'refresh_token_param_name',
        ],
      },
      {
        id: 'login',
        title: 'Sign-in flow',
        fields: [
          'login_methods',
          'login_action',
          'login_tokens',
          'login_redirect_mode',
          'authorization_endpoint',
          'redirect_uri',
          'login_redirect_uri',
          'require_proof_key_for_code_exchange',
          'preserve_query_args',
          'authorization_query_args_names',
          'authorization_query_args_values',
          'authorization_query_args_client',
        ],
      },
      {
        id: 'authorization-cookie',
        title: 'Authorization code cookie',
        fields: [
          'authorization_cookie_name',
          'authorization_cookie_path',
          'authorization_cookie_domain',
          'authorization_cookie_same_site',
          'authorization_cookie_http_only',
          'authorization_cookie_secure',
          'authorization_rolling_timeout',
        ],
      },
      {
        id: 'introspection',
        title: 'Introspection',
        fields: [
          'introspection_endpoint',
          'introspection_endpoint_auth_method',
          'introspection_hint',
          'introspection_accept',
          'introspection_check_active',
          'introspect_jwt_tokens',
          'introspection_token_param_name',
          'cache_introspection',
          'introspection_headers_names',
          'introspection_headers_values',
          'introspection_headers_client',
          'introspection_post_args_names',
          'introspection_post_args_values',
          'introspection_post_args_client',
          'introspection_post_args_client_headers',
        ],
      },
      {
        id: 'userinfo',
        title: 'UserInfo',
        fields: [
          'userinfo_endpoint',
          'userinfo_accept',
          'search_user_info',
          'cache_user_info',
          'resolve_distributed_claims',
          'userinfo_headers_names',
          'userinfo_headers_values',
          'userinfo_headers_client',
          'userinfo_query_args_names',
          'userinfo_query_args_values',
          'userinfo_query_args_client',
        ],
      },
      {
        id: 'proof-of-possession',
        title: 'Proof of possession',
        fields: [
          'proof_of_possession_mtls',
          'proof_of_possession_auth_methods_validation',
          'proof_of_possession_mtls_from_header',
          'tls_client_auth_cert_id',
          'tls_client_auth_ssl_verify',
          'mtls_token_endpoint',
          'mtls_introspection_endpoint',
          'mtls_revocation_endpoint',
          'proof_of_possession_dpop',
          'dpop_use_nonce',
          'dpop_proof_lifetime',
        ],
      },
      {
        id: 'unauthorized',
        title: 'When authentication fails',
        fields: [
          'unauthorized_redirect_uri',
          'unauthorized_error_message',
          'unauthorized_destroy_session',
          'unexpected_redirect_uri',
          'display_errors',
          'expose_error_code',
        ],
      },
    ],
  },

  {
    id: 'authorization',
    label: 'Authorization',
    section: 'oidc',
    blurb: 'Claims, scopes and audiences that gate access, and how a verified token maps onto a consumer or principal.',
    subsections: [
      {
        id: 'scopes',
        title: 'Scopes',
        fields: [
          'scopes_required',
          'scopes_claim',
        ],
      },
      {
        id: 'audience',
        title: 'Audience',
        fields: [
          'audience',
          'audience_required',
          'audience_claim',
        ],
      },
      {
        id: 'roles-groups',
        title: 'Roles & groups',
        fields: [
          'roles_required',
          'roles_claim',
          'groups_required',
          'groups_claim',
          'authenticated_groups_claim',
        ],
      },
      {
        id: 'claims',
        title: 'Claim constraints',
        fields: [
          'issuers_allowed',
          'domains',
          'claims_forbidden',
        ],
      },
      {
        id: 'mapping',
        title: 'Consumer & principal mapping',
        fields: [
          'principals',
          'consumer_claims',
          'consumer_by',
          'by_username_ignore_case',
          'consumer_optional',
          'consumer_groups_claim',
          'consumer_groups_optional',
          'credential_claims',
          'credential_claim',
          'anonymous',
        ],
      },
      {
        id: 'forbidden',
        title: 'When authorization fails',
        fields: [
          'forbidden_redirect_uri',
          'forbidden_error_message',
          'forbidden_destroy_session',
        ],
      },
    ],
  },

  {
    id: 'sessions',
    label: 'Sessions',
    section: 'oidc',
    blurb: 'Cookie behaviour, lifetimes, and where sessions are persisted.',
    subsections: [
      {
        id: 'session',
        title: 'Session',
        fields: [
          'session_secret',
          'session_audience',
          'session_bind',
          'session_enforce_same_subject',
          'session_store_metadata',
          'session_hash_subject',
          'session_hash_storage_key',
          'jwt_session_claim',
          'jwt_session_cookie',
          'disable_session',
        ],
      },
      {
        id: 'cookie',
        title: 'Cookie',
        fields: [
          'session_cookie_name',
          'session_cookie_path',
          'session_cookie_domain',
          'session_cookie_same_site',
          'session_cookie_http_only',
          'session_cookie_secure',
        ],
      },
      {
        id: 'timeouts',
        title: 'Timeouts',
        fields: [
          'session_idling_timeout',
          'session_rolling_timeout',
          'session_absolute_timeout',
        ],
      },
      {
        id: 'remember',
        title: 'Remember me',
        fields: [
          'session_remember',
          'session_remember_cookie_name',
          'session_remember_rolling_timeout',
          'session_remember_absolute_timeout',
        ],
      },
      {
        id: 'session-headers',
        title: 'Session headers',
        fields: [
          'session_request_headers',
          'session_response_headers',
        ],
      },
      {
        id: 'storage',
        title: 'Storage',
        fields: [
          'session_storage',
          // The session Redis instance. Gated on `session_storage = redis` by the
          // form's existing render rules, so it belongs beside the selector that
          // reveals it rather than in Caching & Redis (which owns the *cluster
          // cache* Redis). See REDESIGN.md, "Deviations from the handoff".
          'redis',
        ],
      },
      {
        id: 'memcached',
        title: 'Memcached storage',
        fields: [
          'session_memcached_host',
          'session_memcached_port',
          'session_memcached_prefix',
          'session_memcached_socket',
          'session_memcached_ssl',
          'session_memcached_ssl_verify',
        ],
      },
    ],
  },

  {
    id: 'caching',
    label: 'Caching & Redis',
    section: 'oidc',
    blurb: 'How long verified tokens stay cached, and the cluster-wide cache shared between nodes.',
    subsections: [
      {
        id: 'token-cache',
        title: 'Token cache',
        fields: [
          'cache_tokens',
          'cache_tokens_salt',
          'token_cache_key_include_scope',
          'cache_ttl',
          'cache_ttl_min',
          'cache_ttl_max',
          'cache_ttl_neg',
          'cache_ttl_resurrect',
        ],
      },
      {
        id: 'cluster-cache',
        title: 'Cluster cache',
        fields: [
          'cluster_cache_strategy',
          'cluster_cache_items',
          'cluster_cache_redis',
        ],
      },
      {
        id: 'principal-cache',
        title: 'Principal cache',
        fields: [
          'principals_cache',
        ],
      },
    ],
  },

  {
    id: 'tokens',
    label: 'Tokens & headers',
    section: 'oidc',
    blurb: 'Headers passed upstream and downstream, plus token exchange with other identity providers.',
    subsections: [
      {
        id: 'upstream',
        title: 'Upstream headers',
        fields: [
          'upstream_headers',
          'upstream_headers_claims',
          'upstream_headers_names',
          'upstream_access_token_header',
          'upstream_access_token_jwk_header',
          'upstream_id_token_header',
          'upstream_id_token_jwk_header',
          'upstream_refresh_token_header',
          'upstream_user_info_header',
          'upstream_user_info_jwt_header',
          'upstream_introspection_header',
          'upstream_introspection_jwt_header',
          'upstream_session_id_header',
        ],
      },
      {
        id: 'downstream',
        title: 'Downstream headers',
        fields: [
          'downstream_headers',
          'downstream_headers_claims',
          'downstream_headers_names',
          'downstream_access_token_header',
          'downstream_access_token_jwk_header',
          'downstream_id_token_header',
          'downstream_id_token_jwk_header',
          'downstream_refresh_token_header',
          'downstream_user_info_header',
          'downstream_user_info_jwt_header',
          'downstream_introspection_header',
          'downstream_introspection_jwt_header',
          'downstream_session_id_header',
        ],
      },
      {
        id: 'exchange',
        title: 'Token exchange',
        fields: [
          'token_exchange',
          'token_exchange_endpoint',
          'cache_token_exchange',
        ],
      },
    ],
  },

  {
    id: 'signing',
    label: 'Signing & keys',
    section: 'oidc',
    blurb: 'Signing algorithms, JWKS handling, and which parts of a token are verified.',
    subsections: [
      {
        id: 'client-signing',
        title: 'Client signing',
        fields: [
          'client_alg',
          'client_jwk',
        ],
      },
      {
        id: 'jwks',
        title: 'JWKS',
        fields: [
          'jwks_endpoint',
          'extra_jwks_uris',
          'rediscovery_lifetime',
        ],
      },
      {
        id: 'verification',
        title: 'Verification',
        fields: [
          'verify_signature',
          'verify_claims',
          'verify_nonce',
          'verify_parameters',
          'ignore_signature',
          'enable_hs_signatures',
          'reverify',
          'leeway',
          'max_age',
        ],
      },
    ],
  },

  {
    id: 'logout',
    label: 'Logout',
    section: 'oidc',
    blurb: 'What counts as a logout request, where the user lands afterwards, and which tokens are revoked.',
    subsections: [
      {
        id: 'triggers',
        title: 'Logout requests',
        fields: [
          'logout_methods',
          'logout_uri_suffix',
          'logout_query_arg',
          'logout_post_arg',
        ],
      },
      {
        id: 'redirects',
        title: 'After logout',
        fields: [
          'end_session_endpoint',
          'logout_redirect_uri',
        ],
      },
      {
        id: 'revocation',
        title: 'Revocation',
        fields: [
          'logout_revoke',
          'logout_revoke_access_token',
          'logout_revoke_refresh_token',
          'revocation_endpoint',
          'revocation_endpoint_auth_method',
          'revocation_token_param_name',
        ],
      },
    ],
  },
]

/**
 * Label overrides, keyed by the field's path relative to `config` (dots for
 * nesting, `*` for array elements).
 *
 * The free-form label formatter already humanizes most field names well — it
 * splits on `_`, title-cases, and maps an acronym dictionary (`aws` → `AWS`,
 * `jwks` → `JWKS`, `ttl` → `TTL`). Only list a field here when that output is
 * wrong or ambiguous. Three reasons appear below:
 *
 * - **Units.** A bare number field gives no clue whether it is seconds or
 *   milliseconds; the schema's description says so, the label should too.
 * - **Disambiguation.** Near-identical names are a documented source of
 *   misconfiguration — `consumer_claim` vs `consumer_claims` was reported as a
 *   silent failure mode (see REDESIGN.md, "Feedback not addressed here").
 * - **Flattening.** A nested path whose humanized leaf reads wrong on its own.
 */
export const OIDC_LABEL_OVERRIDES: Record<string, string> = {
  // Units — the schema states these in the description only.
  'authorization_rolling_timeout': 'Authorization rolling timeout (seconds)',
  'cache_ttl': 'Cache TTL (seconds)',
  'cache_ttl_max': 'Maximum cache TTL (seconds)',
  'cache_ttl_min': 'Minimum cache TTL (seconds)',
  'cache_ttl_neg': 'Negative cache TTL (seconds)',
  'cache_ttl_resurrect': 'Resurrect cache TTL (seconds)',
  'dpop_proof_lifetime': 'DPoP proof lifetime (seconds)',
  'leeway': 'Clock skew leeway (seconds)',
  'max_age': 'Maximum authentication age (seconds)',
  'rediscovery_lifetime': 'Rediscovery lifetime (seconds)',
  'session_absolute_timeout': 'Absolute timeout (seconds)',
  'session_idling_timeout': 'Idling timeout (seconds)',
  'session_remember_absolute_timeout': 'Remember-me absolute timeout (seconds)',
  'session_remember_rolling_timeout': 'Remember-me rolling timeout (seconds)',
  'session_rolling_timeout': 'Rolling timeout (seconds)',
  'timeout': 'Network timeout (milliseconds)',

  // Disambiguation.
  'client_arg': 'Client selection request parameter',
  // `consumer_claim` needs no override: it is a shorthand field that the form
  // migrates into `consumer_claims` on mount and omits from rendering.
  'consumer_claims': 'Consumer claims (claim paths, in order)',
  'credential_claim': 'Credential claim (deprecated — use Credential claims)',
  'credential_claims': 'Credential claims (claim paths, in order)',
  'domains': 'Allowed hosted domains (hd claim)',
  'issuers_allowed': 'Allowed issuers (iss claim)',
  'using_pseudo_issuer': 'Use a pseudo issuer (skip discovery)',

  // Flattening — the leaf alone does not say which Redis instance it configures.
  'redis.cloud_authentication.aws_access_key_id': 'AWS access key ID',
  'redis.cloud_authentication.aws_secret_access_key': 'AWS secret access key',
  'redis.cloud_authentication.aws_assume_role_arn': 'AWS assume role ARN',
  'redis.cloud_authentication.aws_role_session_name': 'AWS role session name',
  'cluster_cache_redis.cloud_authentication.aws_access_key_id': 'AWS access key ID',
  'cluster_cache_redis.cloud_authentication.aws_secret_access_key': 'AWS secret access key',
  'cluster_cache_redis.cloud_authentication.aws_assume_role_arn': 'AWS assume role ARN',
  'cluster_cache_redis.cloud_authentication.aws_role_session_name': 'AWS role session name',
}

/**
 * `fieldKey → { groupId, subsectionId }` for every field in the taxonomy.
 * Built once at module load; the nav, the group view and the search-result
 * group badge all read from it.
 */
export const OIDC_FIELD_INDEX: ReadonlyMap<string, { groupId: string, subsectionId: string }> = new Map(
  OIDC_GROUPS.flatMap(group =>
    group.subsections.flatMap(subsection =>
      subsection.fields.map(field => [field, { groupId: group.id, subsectionId: subsection.id }] as const),
    ),
  ),
)
