import type { InjectionKey, MaybeRefOrGetter } from 'vue'

/**
 * Whether the guided Kong Identity principals UI applies (Konnect, and a schema
 * carrying `config.principals`).
 *
 * Provided by the grouped layout and consumed by `useOidcFieldIndex`, which
 * needs it to attribute the keys `PrincipalsSection` renders to the group it
 * renders them in rather than to their taxonomy home.
 */
export const OIDC_PRINCIPALS_UI: InjectionKey<MaybeRefOrGetter<boolean>> = Symbol.for('kong-ui-public.entities-plugins.oidc-principals-ui')

export type PrincipalsMode = 'kong-identity' | 'external'

/**
 * Claims shared when creating or updating a Kong Identity principal just in
 * time (AI Gateway 2.3+; `x-min-runtime-version`-gated in the schema).
 */
export interface OidcPrincipalsJit {
  all_claims?: boolean | null
  claims?: string[] | null
}

/** Where an actor is read from in the verified token. */
export type OidcPrincipalsActorSourceType = 'client_id' | 'claim' | 'act_chain'

/**
 * One place to look for actors. `claim` is required for a `claim` source and
 * rejected for the others; `max_depth` only applies to `act_chain` (the other
 * types ignore it).
 */
export interface OidcPrincipalsActorSource {
  type?: OidcPrincipalsActorSourceType | null
  /** string[] claim path, same shape and escaping as `principal_claim` */
  claim?: string[] | null
  max_depth?: number | null
}

/**
 * The entities acting on behalf of the subject — an AI agent, a workload —
 * resolved as Kong Identity principals of their own once the subject principal
 * is found (AI Gateway 2.4+; `x-min-runtime-version`-gated in the schema).
 *
 * Optional and off by default, unlike `jit`: a config saved before the record
 * existed carries no `actors` at all, and opening the form must not add one.
 */
export interface OidcPrincipalsActors {
  enabled?: boolean | null
  principal_by?: string | null
  sources?: OidcPrincipalsActorSource[] | null
}

export interface OidcPrincipals {
  directory?: string | null
  enabled?: boolean | null
  error_on_miss?: boolean | null
  match_consumer?: boolean | null
  match_consumer_groups?: boolean | null
  principal_by?: string | null
  /** string[] in the schema; legacy records may carry a plain string */
  principal_claim?: string[] | string | null
  jit?: OidcPrincipalsJit | null
  actors?: OidcPrincipalsActors | null
}

export interface OidcConfigSubset {
  issuer?: string | null
  client_id?: Array<string | null> | null
  client_secret?: Array<string | null> | null
  auth_methods?: string[] | null
  principals?: OidcPrincipals | null
}
