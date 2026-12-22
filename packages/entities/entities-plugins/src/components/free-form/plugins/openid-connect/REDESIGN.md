# OIDC plugin configuration — redesign direction 1a

Implementation plan for the design handoff *"OIDC plugin configuration redesign
(Direction 1a — task-based left nav + search)"*. This document covers the two
things to agree on before any UI is written: **where every field goes**, and
**how the form is restructured to show it**.

**Status: direction 1a is implemented behind `KM_OIDC_GROUPED_CONFIG`
(`'km-oidc-grouped-config'`), off by default.** With the flag off the form
renders the Common/Authorization/Advanced tabs exactly as before.

| Piece | File |
|---|---|
| Group taxonomy, label overrides | `taxonomy.ts` (+ `taxonomy.spec.ts`, 20 tests) |
| Leaf index, search, filters, counts | `useOidcFieldIndex.ts` (+ spec, 28 tests) |
| Layout shell, rail + content pane | `OidcGroupedLayout.vue` |
| Group view | `OidcGroupView.vue` |
| Nav rail, search, filter chips | `OidcNavRail.vue` |
| Search results | `OidcSearchResults.vue` |
| Shared non-visual layout logic | `../../layout/usePluginFormModel.ts` |
| Browser coverage | `OpenidConnectForm.grouped.browser.spec.ts`, 18 tests |

Before the flag can come out, see §11.

---

## 1. What changes

The form drops its three tabs (Common / Authorization / Advanced). The
Advanced tab is today a single `<ObjectField name="config">` — a flat wall of
every field that isn't on the other two tabs. In its place:

- a **296px left rail** with a search box, All/Modified/Required filter chips,
  and nav items grouped into *General* and *OIDC configuration*;
- a **content pane** showing either the active group (blurb + subsections +
  fields) or, while searching, a flat ranked result list with a group badge per
  row.

The *General* group holds the plugin-framework fields — enabled, scope,
protocols, instance name, tags, execution condition — which today live in
`StandardLayout`'s numbered step blocks, **not** in the OIDC form. That is the
structural consequence worth noticing early: 1a replaces the layout, not just
the tab strip. See §4.

---

## 2. Taxonomy: validation result

The handoff's open question 4 asks to validate the 8-group taxonomy against the
real schema. Done, and enforced:

- Source of truth: `fixtures/schemas/oidc.ts` (**232** `config.*` fields),
  cross-checked against `kong-ee/kong/plugins/openid-connect/schema.lua`.
- Three fields exist in kong-ee but not yet in the fixture and are mapped
  anyway: `principals`, `protected_resource_metadata`, `credential_claims`
  (`FIELDS_NOT_IN_FIXTURE`).
- `taxonomy.spec.ts` fails if any schema field is unmapped, mapped twice, or
  mapped under a name the schema doesn't have. When the gateway adds a field,
  that test names the missing bucket.

### Sizes

The handoff's counts (5 / 12 / 22 / 14 / 19 / 28 / 17 / 9 / 8 = 134) assumed a
~129-setting schema. The real one is **232 top-level keys / 361 renderable
leaves** — roughly 2.7× the prototype's assumption, so every group is bigger
than the mock shows. The nav badge should count **leaves**, since that is what
the user scrolls past:

| Group | Keys | Leaves | Subsections |
|---|---:|---:|---:|
| General | 6 | 6 | 1 |
| Identity & provider | 33 | 33 | 6 |
| **Authentication** | **78** | **90** | 8 |
| Authorization | 26 | 26 | 6 |
| Sessions | 33 | 69 | 7 |
| Caching & Redis | 10 | 44 | 2 |
| Tokens & headers | 29 | 43 | 3 |
| Signing & keys | 14 | 38 | 3 |
| Logout | 12 | 12 | 3 |
| **Total** | **241** | **361** | 39 |

The search-box placeholder in the prototype reads *"Search all 129 settings"*.
The real figure is **355** (361 minus the 6 General fields). Derive it at
runtime rather than hard-coding it.

### Recommendation: split Authentication

Authentication is 2.5× the average group and carries 8 subsections — it would
reproduce, at smaller scale, the scrolling problem the redesign exists to fix.
The content is three separable jobs. Recommended 10-item nav:

| New group | Subsections moved from Authentication | Leaves |
|---|---|---:|
| Authentication | Grants & flows, Where credentials are read from, When authentication fails | 22 |
| Sign-in flow | Sign-in flow, Authorization code cookie | 19 |
| Token validation | Introspection, UserInfo, Proof of possession | 49 |

This is a data-only change: move three subsection objects between two group
entries in `taxonomy.ts`. **Not applied** — it deviates from the approved
design, so it is the team's call. Everything else below is unaffected by it.

### Deviations from the handoff, and why

| Handoff says | Implemented as | Why |
|---|---|---|
| Caching & Redis holds "where cached tokens **and sessions** live" — the Redis/AWS wall | `config.redis` → **Sessions › Storage**; `cluster_cache_redis` → Caching & Redis | There are two Redis records. `config.redis` is revealed only when `session_storage = redis` (the form's existing render rule) — splitting the selector from the connection it reveals across two nav items would hide the fields the user just asked for. `cluster_cache_redis` is the cluster cache and keeps the AWS/GCP/Azure cloud-auth wall the handoff describes. |
| Signing & keys = "signing algorithms and JWKS handling" (9) | Also holds the `verify_*` family, `leeway`, `max_age`, `reverify`, `ignore_signature`, `enable_hs_signatures` | These decide *whether a signature and its claims are trusted*. No other group fits, and they read as one job beside `verify_signature`. |
| Identity & provider = issuer + client (12) | Also holds the token endpoint, pushed authorization requests, and Network & TLS (proxy, timeout, keepalive, `ssl_verify`) | The group's own blurb — "how this plugin talks to them" — is exactly what these configure. The ~9 network fields otherwise have no home in the 8 groups. |
| Authentication › Introspection holds `cache_introspection` | Kept there (likewise `cache_user_info` → UserInfo, `cache_token_exchange` → Token exchange) | Follows the handoff: the toggle sits with the thing it caches, not with the TTL knobs. Caching & Redis keeps `cache_tokens*`, the `cache_ttl*` family, and the cluster cache. |

---

## 3. Architecture

### 3.1 Composite field UIs come first

Three parts of this form are **not** one-field-per-row and must be placed
before the generic renderer sees them:

| Component | Fields it owns | Today | Proposed group placement |
|---|---|---|---|
| `PrincipalsSection.vue` + `PrincipalLookupSettings.vue` | `principals`, `issuer`, `client_id`, `client_secret` (Konnect, guided Kong Identity / external-IdP flow) | Common tab | **Identity & provider › Provider**, pinned above the subsection's plain fields |
| `AuthMethodsField.vue` | `auth_methods` (+ the `session` pseudo-method) | Common tab, slotted into PrincipalsSection | **Authentication › Grants & flows** |
| `ClientJwkField.vue`, `VerifySignatureField.vue`, the tabbed `ArrayField` renderers | `client_jwk`, `token_exchange.subject_token_issuers.*`, the `*_headers` record arrays | `#field-renderers` slot | unchanged — they are per-field renderers and follow their field into its group |

The first two span groups: the Konnect principals UI covers `issuer` and the
client credentials (Identity) **and** `principals` (Authorization) **and**
`auth_methods` (Authentication). Two options:

- **(a) Keep it whole** in Identity & provider › Provider, and mark the fields
  it absorbs so the other groups don't render them again. The taxonomy keeps
  its one-field-one-bucket rule; a separate `renderedBy` map records the
  exception. Recommended — it preserves a guided flow that has already been
  through two rounds of UX revision.
- **(b) Decompose it** so each field lands in its own group. Truer to 1a,
  loses the guided experience.

This needs a design decision before the group view is built. The plan below
assumes (a).

### 3.2 Components

```
plugins/openid-connect/
├── taxonomy.ts                 ✅ groups, subsections, label overrides  (done)
├── taxonomy.spec.ts            ✅ exhaustiveness guard                  (done)
├── useFieldIndex.ts            flat leaf index + search/filter/counts
├── OidcGroupedLayout.vue       card → header → rail + content pane
├── OidcNavRail.vue             search box, filter chips, nav sections
├── OidcGroupView.vue           group heading, blurb, subsections, fields
├── OidcSearchResults.vue       flat ranked list, group badges, highlight
├── OidcFieldRenderers.vue      the `#field-renderers` block, shared by both paths
└── OpenidConnectForm.vue       picks grouped layout or the existing tabs
```

### 3.3 Reusing the layout's non-visual work

`OidcGroupedLayout` cannot wrap `StandardLayout` — it replaces its step blocks.
But `StandardLayout` does a lot that is not layout, and all of it is still
required:

- builds `freeFormSchema`: the `config` + `expressions` passthrough, plus the
  synthesized `enabled` / `protocols` / `instance_name` / `tags` / `condition`
  fields, the `partials` array, and a `foreign` field per scope entity
  (`StandardLayout.vue:359-442`);
- picks the model down to `FREE_FORM_CONTROLLED_FIELDS` — dropping
  `expressions` here silently kills every expression editor
  (`StandardLayout.vue:239-261`);
- the scope cache: restoring service/route/consumer ids when the user toggles
  Scoped off and back on (`StandardLayout.vue:462-544`);
- the code-mode teleport and its `localStorage` preference.

**Extract this into a composable** (`layout/useStandardFormModel.ts`) consumed
by both layouts, rather than copying it. A copy will drift, and the two
failure modes above are silent. This extraction is the first implementation
step and should land as its own commit, with `StandardLayout.cy.ts` unchanged
and green, before any OIDC-specific code.

### 3.4 The field index

One composable, built from the effective schema inside the `Form` so it sees
the post-enhancement, post-`credential_claim`-swap shape:

```ts
interface IndexedField {
  path: string            // 'config.redis.host'
  key: string             // 'redis' — the taxonomy key it belongs to
  label: string           // humanized, overrides applied
  groupId: string
  subsectionId: string
  required: boolean
  hidden: boolean         // render rules said no
  modified: boolean       // value differs from schema default
}
```

- **Walk**, don't hand-list: recurse the `config` record; recurse into records
  and into `array<record>` elements once; stop at scalars, enums, string
  arrays and maps. That walk produced the 361-leaf count in §2.
- **Labels**: `defaultLabelFormatter(path)` from `@kong-ui-public/freeform`
  already handles the acronym dictionary (`aws` → AWS, `jwks` → JWKS, `ttl` →
  TTL) and nested label reset. Apply `OIDC_LABEL_OVERRIDES` on top, keyed by
  the config-relative path.
- **Hidden**: `isFieldHidden` from `useFormShared()`; hidden fields are
  excluded from nav counts and from search results, or the badge promises
  fields the user cannot reach.
- **Modified** (open question 3 — *yes, the data is available*): compare
  `getValue()` at the path against `getDefault(path)` with lodash `isEqual`.
  Both come from `useFormShared()`. Note the known wrinkle that a Konnect
  default and the schema default can disagree (see §6, `ssl_verify`): the badge
  reports *differs from schema default*, which is the honest claim.

### 3.5 State

| State | Default | Set by |
|---|---|---|
| `activeGroupId` | `'general'` | nav click (also clears `searchQuery`) |
| `searchQuery` | `''` | search input, "Try" chips |
| `activeFilter` | `'all'` | filter chips |

Derived: `isSearching = searchQuery.trim().length > 0`; per-group match counts;
the ranked `results` array.

**Search**: case-insensitive substring match on the label. Rank by (1) match at
label start, (2) match index, (3) alphabetical — as specified. Debounce input
by ~120ms; at 355 leaves the match itself is cheap, but re-rendering the result
list on every keystroke is not.

**Filter × search** (open question 1): compound, per the handoff's
recommendation — chips filter within results, and the nav match counts respect
the active chip.

**Landing group** (open question 2): `general` in both create and edit. Landing
an editor on "modified only" is tempting but would hide the required fields a
half-configured plugin is still missing.

### 3.6 Rollout

Behind `FEATURE_FLAGS.KM_XXXX_OIDC_GROUPED_CONFIG` (claim a real ticket
number), following the pattern of the other flags in `src/constants/index.ts`.
`OpenidConnectForm.vue` chooses:

```
grouped layout  ⟸  flag on AND no host layout injected via FREE_FORM_PLUGIN_LAYOUT
existing tabs   ⟸  otherwise
```

The host-layout check matters: a consuming app that provides its own layout
(AI Manager) must keep getting it. Both paths share `OidcFieldRenderers.vue`,
so field-level behaviour cannot drift between them.

### 3.7 Design tokens — no hex needed

The prototype's palette **is** an existing Kong theme. In
`@kong/design-tokens@3.5.3`, `themes/electric-lime-day.css` defines:

| Prototype | Token | Theme value |
|---|---|---|
| accent lime `#CCFF00` | `--kui-color-brand` | `#CCFF00` |
| ink `#0D1005` | `--kui-color-text-primary-strongest` | `#090D09` |
| border `#E7EDE5` | `--kui-color-border` | `#E3E8E3` |
| rail bg `#FBFCFA` | `--kui-color-background-neutral-weakest` | `#F9FBF9` |
| required red `#C0362C` | `--kui-color-text-danger` | `#D60027` |
| Funnel Sans | `--kui-font-family-text` | `'Funnel Sans', Roboto, …` |

So: **use semantic `--kui-*` tokens throughout and hard-code nothing.** Under
`electric-lime-day` the result matches the prototype; under `classic` it stays
coherent instead of shipping a warm-green card into a grey app. The repo's
stylelint config (`@kong/stylelint-plugin-design-tokens`) enforces this anyway.

One real gap: the pale-lime active-nav background `#EEF7C2` and the `<mark>`
highlight `#EAF7B0` have **no token** — `--kui-color-brand` is the only brand
colour defined. Either add a brand-weakest token to `@kong/design-tokens`
(preferred; other surfaces will want it) or derive it locally with
`color-mix(in srgb, var(--kui-color-brand) 25%, var(--kui-color-background))`.

### 3.8 Accessibility and responsive

- Nav is a `<nav>` of `<button>`s with `aria-current="true"` on the active item,
  not links — switching group changes no route.
- Search input needs a real `<label>` (visually hidden) and
  `role="status"` live region announcing the result count; a result list that
  changes silently under a screen reader is unusable.
- Filter chips are a radio group (`role="radiogroup"`), not three buttons.
- `<mark>` carries the highlight; never rely on background colour alone.
- Below ~900px the rail collapses to a `KSelect` of groups above the content
  pane. The design does not specify this; it is the host app's pattern.

---

## 4. Build order

1. **Extract `useStandardFormModel`** from `StandardLayout.vue`; `StandardLayout`
   keeps behaving identically (§3.3). Own commit.
2. **Add the feature flag** and the layout switch in `OpenidConnectForm.vue`;
   extract `OidcFieldRenderers.vue`. Flag off ⇒ zero diff in behaviour.
3. **`useFieldIndex`** + unit tests: coverage, labels, hidden fields, modified
   detection, search ranking (§3.4). Pure logic, no DOM.
4. **`OidcGroupedLayout` shell**: card, header, rail + content pane, group view
   rendering `<Field>` per taxonomy entry. Composite UIs placed per §3.1.
5. **Rail**: search, chips, nav with counts, dim/zero states.
6. **Search results view**: ranked list, group badges, highlight, empty state.
7. **Cypress spec** for the grouped path; the existing `OpenidConnectForm.cy.ts`
   (2,677 lines, asserts `oidc-tab-*`) keeps covering the flag-off path
   unchanged.

---

## 5. Risks

- **`OpenidConnectForm.cy.ts` is tab-shaped.** It drives the form through
  `oidc-tab-common` / `-authorization` / `-advanced`. Under the flag it stays
  valid; when the flag is removed, most of it needs rewriting against the nav.
  Budget for that, and prefer to write the new spec with helpers that address
  fields by path rather than by navigation.
- **Downstream Playwright specs** address `ff-config.issuer` and friends
  directly (konnect-ui-apps). Field test ids do not change under this redesign
  — but a field only exists in the DOM when its group is active. Any spec that
  fills a field without navigating to it will break. Flag this to the Konnect
  QA owners before enabling; the same class of breakage already happened with
  the principals UI (feedback doc §6).
- **Scroll position and reveal.** `RevealTabs` currently switches tabs to
  expose a field targeted by `reveal` (error summary, "show me this field").
  The grouped layout must do the same — select the field's group, then scroll.
  `useFormShared().revealTarget` plus `OIDC_FIELD_INDEX` gives it directly;
  don't lose it in the rewrite.
- **Group sizes.** Even after grouping, Authentication is 90 fields in one
  pane. See §2's split recommendation.

---

## 6. Feedback not addressed here

From `konnect-ui-apps/docs/oidc-form-feedback-2026-12.md`. Noted, not fixed —
they are field/data correctness issues, not layout. Each is worth its own
ticket.

| # | Issue | First place to look |
|---|---|---|
| 1a | Report that the UI emitted `verify_ssl` (not the schema's `ssl_verify`), producing a config data planes reject | The schema field is `ssl_verify` (confirmed in both the fixture and `schema.lua`) and the form is schema-driven, so a wrong key would have to come from the host payload path — `PluginEntityForm.vue`'s `stripUnknownConfigFields`, or a Konnect-side transform. Highest severity in the doc; worth reproducing before anything else. |
| 1b/1c | Users see `ssl_verify = false`; the schema default is `true` | Confirmed: `fixtures/schemas/oidc.ts` has `default: true`. If Konnect shows `false`, the default is being overridden upstream of the form. Also makes the Modified badge (§3.4) read oddly — it compares against the *schema* default. |
| 4a | `consumer_claim` vs `consumer_claims` silently misconfigured | Partly mitigated here: `OIDC_LABEL_OVERRIDES` relabels them "Consumer claims (claim paths, in order)" and marks the singular deprecated. The deeper fix is the existing migration in `useDeprecatedClaimMigration.ts`. |
| 2b | Version-gated `principals.jit` offered on control planes that reject it | The `minRuntimeVersion` machinery already exists (`formConfig.minRuntimeVersion`, `versionInfo` in `ObjectField`). Check whether `principals.jit` declares `min_ai_gateway_version`. |
| 4b | Execution condition missing its Beta label on OIDC only | `ConditionField.vue` / the `condition` field synthesized in `StandardLayout`. The General group inherits whatever it does today. |
| 3 | `client_id` is a list; fallback-to-first-entry is invisible in the form | Content fix — helper text on Identity & provider › Client. |
| 1d | API returns `client_jwk` private members in clear text while the UI masks them | Not a UI issue; gateway/API. |

The doc's §5a — *"API has sections, UI is flat"* — is the request this redesign
answers directly.

---

## 7. Aligning the UI with the gateway implementation

Patterns found by reading `kong-ee/kong/plugins/openid-connect/schema.lua`
(3,798 lines) and `kong/db/schema/metaschema.lua`. The theme: **the gateway
already states, in machine-readable form, several things this form currently
hard-codes or ignores.** Each item below is something the schema knows that the
UI could stop guessing.

### 7.1 `entity_checks` are a grouping constraint — now enforced

The gateway ships five `mutually_exclusive` pairs in `config.entity_checks`,
and — unlike the Lua validators — **they survive into the schema the form
receives** (verified in `fixtures/schemas/oidc.ts`):

```
consumer_claims     ⊕ consumer_groups_claim
upstream_headers    ⊕ upstream_headers_claims
upstream_headers    ⊕ upstream_headers_names
downstream_headers  ⊕ downstream_headers_claims
downstream_headers  ⊕ downstream_headers_names
```

A pair split across two nav groups is unusable: the user sets one, saves, and
gets an error naming a field that was never on screen. `taxonomy.spec.ts` now
asserts that both ends of every pair land in the **same subsection**, reading
the pairs from the schema rather than a copied list. All five pass today, and a
new pair in a future gateway release fails the test instead of shipping.

The free-form framework already has the rendering half of this
(`appendEntityChecksFromMetadata` → `distributeEntityChecks` →
`EntityChecksAlert`). The taxonomy is what was missing.

### 7.2 `custom_entity_check` is invisible to the UI — and it holds the real failures

Lua functions cannot cross the wire. The form receives
`{ custom_entity_check: { field_sources: ['config'] } }` with no logic, so
these only fail at save:

| Gateway check (`schema.lua`) | Error the user sees |
|---|---|
| `session_storage = redis` with no host/socket/sentinel/cluster node | `No redis config provided` |
| `principals.enabled = true` without `principals.directory` | `'principals.directory' is required when 'principals.enabled' is true` |
| `principals.actors.enabled` without `principals.enabled` | `'principals.actors.enabled' requires 'principals.enabled' to be true` |
| PoP (mTLS or DPoP) with `proof_of_possession_auth_methods_validation` on and an auth method outside `bearer`/`introspection`/`session` | `mTLS-proof-of-possession or … (DPoP) only supports 'bearer', 'introspection', 'session' auth methods …` |
| mTLS PoP without `tls-handshake-modifier` or `mtls-auth` loaded | `mTLS-proof-of-possession requires client certificate authentication.` |

Two things follow. **Short term**: these five are worth mirroring as
client-side checks in the groups that own them — they are exactly the
save-time failures the form could have caught, and the first two involve
fields that now sit in *different* subsections (Sessions › Storage;
Authorization › Consumer & principal mapping). **Long term**: ask the gateway
team to express what they can as declarative `conditional` entity checks
instead of Lua. `conditional` already crosses the wire; `fn` never will. That
is the durable fix for the whole class.

Note the same asymmetry in the form's own `RENDER_RULES`
(`OpenidConnectForm.vue:215`): `config.redis` is revealed when
`session_storage = redis`, hand-written in TypeScript, mirroring a Lua
`custom_entity_check` nobody can see. Every such rule is a copy that can drift.

### 7.3 `classification` — a schema attribute the UI does not yet receive

Gateway 3.17 adds a `classification` tier to every bundled-plugin field. OIDC
classifies **204 PUBLIC / 30 INTERNAL / 24 CONFIDENTIAL** (tiers inherit to
sub-fields unless overridden). The metaschema is explicit about the semantics:

> Data classification tier. Konnect uses it to mask confidential values in API
> responses. It is separate from `encrypted`, which controls encryption at
> rest. **Kong does not act on the tier** and has no default tier.
> — `kong/db/schema/metaschema.lua:289`

It does **not** reach the UI today (zero occurrences in the fixture). When it
does, there is a clear precedent for consuming it: the form already derives
password masking from `encrypted` (`StringField.vue:206`) and the vault picker
from `referenceable`. `classification` is the same kind of attribute and the
better source for both — it is declared on every field, where `encrypted` is
declared ad hoc.

Worth raising with the gateway team now, before the UI invents its own list:

- **Should INTERNAL fields render at all?** The 30 include `redirect_uri`,
  `anonymous`, `domains`, `issuers_allowed`, the `*_args_client` family and
  `session_cookie_domain`. Some read as "Konnect manages this", others as
  ordinary settings. The tier has no documented UI meaning, so the UI must not
  guess.
- **CONFIDENTIAL already has a bug attached.** `client_jwk` is classified
  CONFIDENTIAL, and feedback 1d reports the API returning its private members
  (`d`, `p`, `q`, `dp`, `dq`, `qi`) in clear text while the UI masks them. That
  is precisely the masking the metaschema says Konnect performs — so 1d is a
  classification-enforcement gap, not a UI issue. Route it accordingly.

### 7.4 The schema's own shape creates 85 ambiguous labels

Search matches on labels, so this is a design problem, not a trivia item.
Walking the config record in the fixture gives **352 leaf fields** (§2's 355,
less the three fields the fixture predates), of which **85 (24%) share a label
with at least one other leaf** — 38 colliding labels:

| Label | Occurrences | Paths |
|---|---:|---|
| Port | 6 | `redis.port`, `redis.sentinel_nodes.port`, `redis.cluster_nodes.port`, and the same three under `cluster_cache_redis` |
| Host | 4 | `redis.host`, `redis.sentinel_nodes.host`, + the `cluster_cache_redis` pair |
| SSL verify | 4 | `ssl_verify`, `redis.ssl_verify`, `cluster_cache_redis.ssl_verify`, `proof_of_possession_mtls_from_header.ssl_verify` |
| Issuer | 3 | `issuer`, `client_jwk.issuer`, `token_exchange.subject_token_issuers.issuer` |

The cause is structural: two near-identical Redis records, each with nested
sentinel/cluster node arrays.

**Consequence for the design.** A search result row carrying only a group badge
plus a subsection crumb cannot disambiguate six rows all reading "Port" — three
of them share both group *and* subsection. Result rows need the **qualified
ancestor path**, not just the group:

> `Sessions › Storage › Redis › Sentinel nodes › Port`

This is a change to the handoff's result-row spec (§"Search-results view",
which specifies badge + crumb). It also strengthens the case for showing the
path in the Modified/Required filtered views. The four `ssl_verify` fields are
the sharpest case: feedback 1b/1c is a user reporting "SSL Verify = false" with
no way to say which of the four they meant.

---

## 8. Making use of the published documentation

### 8.0 It is a family of pages, and only one of them is the schema

`developer.konghq.com` publishes six kinds of OIDC content. They are worth
distinguishing, because only the first duplicates what the form already has:

| Page | What it holds | Use in the form |
|---|---|---|
| `/plugins/openid-connect/reference/` | The plugin's JSON Schema. Field descriptions are **the same `description` strings the form already receives** | Per-field deep links (§8.1) — not content |
| `/plugins/openid-connect/` | Conceptual overview: flows, grants, authorization models, FAPI, token exchange, multiple clients, Redis cloud auth, debugging, FAQs | **Group-level links** (§8.3) — its headings map almost 1:1 onto the taxonomy |
| `/plugins/openid-connect/examples/…` | **21 copy-pasteable configurations**, one per scenario | **Presets** (§9.1) — the single highest-value item here |
| `/how-to/configure-oidc-*` | ~17 end-to-end tutorials (mostly Keycloak), one per flow | "Full walkthrough" link beside the matching preset |
| `/plugins/openid-connect/api/` | Admin API for the plugin, including discovery-cache `DELETE` operations | An **action**, not a link — see below |
| `/plugins/openid-connect/multi-idp/` | Compares multi-IdP token-validation approaches | Identity & provider, beside `issuers_allowed` / multiple clients |

Two things fall out of this that were not visible from the reference page
alone.

**The examples are presets.** `/examples/` has a page per scenario:
`session-auth`, `jwt-access-token`, `kong-oauth-token`, `introspection-auth`,
`user-info-auth`, `refresh-token`, `password`, `client-credentials`,
`authorization-code`, `claims-based-auth`, `acl-auth`, `consumer-auth`,
`consumer-group-auth`, `cert-bound-access-tokens`, `mtls-client-auth`,
`mtls-pop-from-header`, `dpop`, `protected-resource-metadata`, and three
`token-exchange-*` variants. Each is a small, Kong-authored, known-good config.
That is a maintained preset library the form does not use at all today. §9.1
builds on it.

**The API page implies an action.** The discovery cache has
`deleteDiscoveryCache` / `deleteAllDiscoveryCache` endpoints. A user debugging
"my IdP changed and the plugin hasn't noticed" currently has to find that in
the docs and curl it. Identity & provider › Discovery is where that button
belongs. Out of scope for 1a, but it is the kind of thing the grouping makes
obvious — worth a follow-up ticket.

### 8.0.1 Group → documentation mapping

The overview page's headings line up with the taxonomy closely enough to be
metadata rather than guesswork:

| Group | Overview anchor | Examples |
|---|---|---|
| Identity & provider | `#what-does-kongs-openid-connect-plugin-do`, `#multiple-clients`, `#discovery-cache` | `mtls-client-auth` |
| Authentication | `#supported-flows-and-grants`, `#authentication-flows-and-grants` | `session-auth`, `authorization-code`, `client-credentials`, `password`, `introspection-auth`, `user-info-auth`, `refresh-token` |
| Authorization | `#authorization`, `#claims-based-authorization`, `#consumer-authorization`, `#consumer-group-authorization`, `#acl-plugin-authorization` | `claims-based-auth`, `acl-auth`, `consumer-auth`, `consumer-group-auth` |
| Sessions | `#session-authentication-workflow` | `session-auth` |
| Caching & Redis | `#using-cloud-authentication-with-redis` (`#aws-instance`, `#azure-cluster`, `#gcp-instance`, …) | — |
| Tokens & headers | `#token-exchange`, `#how-token-exchange-works`, `#actor-tokens` | `token-exchange-cross-domain`, `token-exchange-transformation`, `token-exchange-actor-token` |
| Signing & keys | `#subject-token-signature-verification`, `#certificate-bound-access-tokens`, `#demonstrating-proof-of-possession-dpop` | `cert-bound-access-tokens`, `dpop`, `mtls-pop-from-header` |
| Logout | — (no dedicated overview section) | — |

Carry it as a `docsAnchor` / `examples` field on each group in `taxonomy.ts`,
so it is reviewed alongside the grouping rather than buried in a template.

Two gaps the mapping exposes: **Logout has no overview section and no example**
— a documentation request, and a signal that the group may need better inline
help. And the overview page contains at least one **broken internal anchor**
(`#session-auth-workflow` is linked from the mTLS section; the heading's anchor
is `#session-authentication-workflow`), which is an argument for §8.2's CI
check rather than trusting hand-copied links.

### 8.0.2 The reference page is the schema

Its field descriptions are the same `description` strings the form already
receives, so *pulling doc content into the form would duplicate what it has.*
The value there is deep links, a CI check, and nothing else.

### 8.1 Per-field deep links, computed rather than hand-written

The anchor convention appears to be `#schema--config-<field>` with underscores
as dashes. Two independent uses support it: `ClientJwkField.vue:13` ships
`…/reference/#schema--config-client-jwk`, and the Slack thread in feedback 1b
cites `…/reference/#schema--config-ssl-verify`.

Today exactly one field in the whole form has such a link. The field index
(§3.4) can give every one of the 352 leaves a "Reference" link in its help
popover at zero content cost — one formatter, no per-field work.

Two caveats before relying on it:

- **Nested-field anchors are unverified.** The page is client-rendered — the
  served HTML embeds the schema as JSON and builds the rows in the browser — so
  the anchor ids cannot be checked by fetching it. Confirm with the docs team
  whether `config.redis.host` gets its own anchor, and what it is. If nested
  fields have no anchor, fall back to the record's anchor.
- **The published schema lags the gateway.** `token_exchange` is in kong-ee and
  in our fixture but absent from the published reference. A deep link to a
  field the docs have not published yet lands at the top of the page with no
  error.

### 8.2 A CI check against the published schema

Because the reference page *is* machine-readable schema, a scheduled job can
fetch it and diff its field names against `OIDC_FIELD_INDEX`. That single check
catches three things at once: a taxonomy typo, a gateway field the docs have
not caught up with, and a documented field the taxonomy has not bucketed. The
team already runs a schema-watcher repo for gateway schema changes (feedback
doc §8) — this is the same mechanism pointed at the docs.

It would also have caught feedback 1b/1c mechanically: the published schema
says `ssl_verify` defaults to `true`, matching `schema.lua`, so whatever shows
users `false` is neither the gateway nor the docs.

### 8.3 Group-level links replace the three tab links

The current form links three tab headers to hand-picked doc URLs
(`OpenidConnectForm.vue:85,120,142`). Those tabs are gone under the redesign;
the nine groups inherit the job, using the mapping in §8.0.1.

---

## 9. Where an agent fits — and where it does not

Konnect already has the agent: **KAi / `dr-who-agent`** in konnect-ui-apps — an
iframe slideout with SSE chat streaming and a **human-in-the-loop** protocol
(`hitl_request_message` carries a title, form fields and action buttons; the
user fills them in and `PUT /chat/resume` returns the answer). `app-root` feeds
it the active route via a `custom:route-context` message, and the analytics
trace viewer shows the deep-link pattern: an **Analyze with KAi** button that
opens the slideout, auto-submits a prompt, and resumes a per-trace session.

So the question is not "build an agent into the plugin form" but **which user
situations want help, and what each of them actually needs.** Three situations
are worth designing for, and in two of them the agent is the *second* answer,
not the first — a chat box is a poor substitute for content that already
exists. Each section below says what the user needs, what exists today, what
the form should expose, and what is genuinely left for the agent.

Before any of them: **the taxonomy is the map.** An agent handed the raw OIDC
schema sees 352 flat leaves with 85 ambiguous labels (§7.4). `OIDC_GROUPS` +
`OIDC_FIELD_INDEX` + `OIDC_LABEL_OVERRIDES` give every field a job-shaped
group, a subsection, a disambiguated label and a docs URL. That module is a
plain data file — importable or serializable as a tool contract, with no
further work.

### 9.1 "I'm new to this plugin and want a basic guide"

**What they need:** not a tour of 352 fields. A known-good starting point for
the thing they are actually building, and a way to tell which of the ~15
settings that matter are theirs to fill in.

**The answer is content, not a model.** §8.0 found 21 maintained, Kong-authored
example configurations — `session-auth`, `authorization-code`,
`client-credentials`, `dpop`, `token-exchange-*` and the rest. That is a preset
library nobody is using. In create mode, before landing on General:

> **What are you setting up?**
> Session authentication · JWT access token · Client credentials ·
> Authorization code flow · Introspection · Token exchange · …

Picking one applies that example's config, lands the user on the group it
touches, and — because every applied value differs from the schema default —
**marks exactly those fields Modified**. The Modified filter chip then reduces
the form to the handful of settings the preset decided, each one reviewable.
The matching `/how-to/configure-oidc-*` tutorial is the "show me the whole
thing end to end" link beside it.

This also answers handoff open question 2 (edit vs create landing) better than
"always General": create mode lands on the preset picker; a configured plugin
lands on General.

There is prior art for the chrome: `AuthPluginOnboardingCard.vue` wraps
`OnboardingCard` from entities-shared for exactly this kind of first-run
guidance.

**What is left for the agent:** the case the examples don't cover — *"we're on
Ping with mTLS client auth and need consumers mapped by email."* The 21
examples are then the grounding corpus it composes from rather than inventing
a config. It can also answer "which of these should I pick?", which is the
question the picker itself cannot.

### 9.2 "I want to copy an existing plugin and change a few fields"

**What they need:** the diff. They already know the configuration; they want to
see the dozen fields that were deliberately set and change two of them.

**What exists today is poor.** The only path is **Copy JSON** from the plugin
list row (`PluginList.vue:260`) into the clipboard, then paste into code mode
(`KM_2262_CODE_MODE`). It is undiscoverable, carries `instance_name` and scope
that should not be copied, and gives no diff.

*(Not to be confused with the `cloned-plugins` feature in this repo
(`KM_2485_CLONED_PLUGINS`, `/cloned-plugins`), which clones a bundled plugin's
**schema** into a custom plugin — `cloneable = true` in `schema.lua`. Different
thing.)*

**The redesign fixes most of this without an agent.** Add "Start from an
existing OpenID Connect plugin" beside the preset picker. Load that plugin's
config, drop identity-bearing fields, and the **Modified badge and filter are
already the review UI** — out of 352 leaves, the chip shows precisely the ones
the source plugin set. This is the strongest argument for treating Modified as
a first-class feature rather than a nice-to-have, and it depends on open
question 3 being answered yes (it is — §3.4).

**One failure mode to design for explicitly:** the 24 CONFIDENTIAL fields
(§7.3) — `client_secret`, `session_secret`, the JWK private members — are
masked or write-only, so they **cannot** be copied. A silent copy produces a
config that looks complete and fails at runtime. The copied form must mark
them empty-and-required, not blank.

**What is left for the agent:** bounded edits over a config that already
exists — *"same as the staging plugin but point it at the production issuer
and drop the password grant."* That is verifiable, reversible, and a clean fit
for HITL (§9.4). Explaining a diff between two plugins is the other one.

### 9.3 "What is this field, and what does it do?"

**What they need:** usually not prose. Three of the four questions behind "what
is this field" are structural, and the form can answer them outright:

1. **Which one is this?** 85 of 352 leaves share a label with another
   (§7.4) — four "SSL verify", six "Port". Showing the qualified ancestor path
   answers this, and nothing else does.
2. **Why is it on screen?** Fields appear and disappear by render rule.
   `config.redis` is visible *because* `session_storage = redis`. Saying so in
   the popover is one line of existing data.
3. **What does it conflict with?** The five `mutually_exclusive` pairs (§7.1)
   are in the schema the form already holds. "Mutually exclusive with Upstream
   headers claims" is derivable, not written.
4. **What does it mean?** The schema `description` — already rendered — plus
   the computed reference deep link (§8.1).

Build those four before reaching for a model. Together they are the answer to
feedback 4a (`consumer_claim` vs `consumer_claims`) and 2a (principals vs
consumers vs groups), both of which are confusion about *relationships between
fields*, which is exactly what the schema encodes and the UI currently drops.

**What is left for the agent:** the genuinely hard question — *"what happens if
I turn this on, in my setup?"* — which needs the user's own config and IdP, not
the field definition. This is also the **lowest-risk agent action**: read-only,
no write-back, no HITL. An "Ask about this setting" affordance in the field
popover that sends `{path, currentValue, group}` is the cheapest useful thing
on this page.

It has a second payoff: it instruments confusion. Every item in the feedback
doc was found by reading Slack. Which fields people ask about would be
measured, and that measurement is the input to the next round of label and
help-text work.

### 9.4 What the agent needs from us

Across all three situations, four integrations — smallest first, each
independently shippable:

1. **Context.** The agent receives route `{params, query}` today, which for a
   plugin form identifies the control plane and plugin id, not the problem.
   Extend it with `{pluginName, activeGroupId, searchQuery, modifiedFields}`.
   `modifiedFields` is already computed for the badge, so the marginal cost is
   the message shape. No new UI.
2. **Entry points.** Following `TraceViewerHeader.vue`'s precedent — feature-
   flagged, entitlement-gated, region-gated — a button in the group header, one
   in the field popover (§9.3), and the search empty state: "No settings match
   …" is a dead end that should offer *ask KAi* instead.
3. **The taxonomy as a tool contract.** Serialize `OIDC_GROUPS` +
   `OIDC_FIELD_INDEX` so the agent names fields the way the UI does, and can
   say "it's under Sessions › Storage" rather than quoting a schema path.
4. **Write-back through HITL.** The protocol already renders fields and action
   buttons and returns answers — the shape of "here is the change I propose".
   Apply through free-form's `setValue`; the review surface is the Modified
   badge and filter. The user presses Save.

Guardrails worth stating now rather than discovering later:

- **Never auto-save.** The agent proposes; the existing Save button commits.
- **Validate the patch against the schema before applying it**, so an agent
  cannot introduce the §7.2 failures — or a field name the schema does not
  have (feedback 1a is a report of exactly that: a config carrying
  `verify_ssl` instead of `ssl_verify`, rejected wholesale by the data planes).
- **Confidential fields are out of scope** for reading and for proposing
  values (§7.3, §9.2).
- **State the version.** Offering `principals.jit` to a 2.2 control plane is
  feedback 2b happening again with more confidence behind it. The
  `minRuntimeVersion` machinery already exists and must gate agent suggestions
  the same way it gates fields.

---

## 10. Decisions still needed

1. **Split Authentication** into three nav items (§2)? Data-only change.
2. **Principals UI**: keep whole in Identity & provider, or decompose (§3.1)?
3. **Feature flag ticket number** for `KM_XXXX_OIDC_GROUPED_CONFIG`.
4. **Pale-lime token**: add a brand-weakest token to `@kong/design-tokens`, or
   derive it locally (§3.7)?
5. **"Try" chips** (`redis`, `token`, `aws`, `audience`) — a prototype
   affordance. Keep in production, or drop?
6. **Search result rows**: add the qualified ancestor path (§7.4)? The handoff
   specifies group badge + crumb, which cannot disambiguate 85 of the 352
   leaves.
7. **`classification`**: raise with the gateway team — does INTERNAL mean "do
   not render"? (§7.3)
8. **Docs anchors**: confirm the nested-field anchor convention with the docs
   team before shipping per-field reference links (§8.1).
9. **Create-mode landing**: offer the preset picker built from the 21
   documented examples before General (§9.1)? This changes the answer to the
   handoff's open question 2.
10. **"Start from an existing plugin"** (§9.2) — in scope for 1a, or a
    follow-up? It is the feature that makes the Modified filter earn its place.
11. **Field popover contents** (§9.3): which of the four — qualified path,
    "shown because…", mutual exclusions, reference link — ship with 1a?
12. **Agent scope**: context only (§9.4.1), entry points (§9.4.2), the
    taxonomy as a tool contract (§9.4.3), or write-back (§9.4.4)? Each is
    independently shippable, in that order.
13. **Docs requests** to raise with the docs team: Logout has no overview
    section and no example (§8.0.1), and the overview page has a broken
    internal anchor (`#session-auth-workflow`).

---

## 11. What the implementation changed, and what is left

### 11.1 Deviations from the handoff, decided during build

**Search result rows are not editable in place.** The handoff has each result
row render its own control. That cannot be done uniformly: a leaf under an
`array<record>` — `redis.sentinel_nodes.port`, which is three of the six
"Port" leaves — has a schema path but no concrete data path until an item
exists, so `<Field>` renders its missing-schema alert. Rather than ship two
kinds of row, every row is a button that selects the field's group and calls
`reveal(formPath)`, and the blurb reads "Select a result to open it in its
group." Inline editing would need the field index to expose whether a leaf is
directly addressable. **Worth confirming with design.**

**"Try" chips dropped** (decision #5) — a prototype demo affordance.

**`principals` renders nowhere unless the guided UI applies.** The tabs layout
omits it unconditionally ("not user-facing elsewhere — never render the bare
record"); the grouped layout now matches, so Kong Manager does not get a bare
record it never had.

**Nav counts exclude fields hidden by a render rule, including by an
*ancestor's* rule.** `isFieldHidden` is not recursive, and OIDC declares its
rule on the `config.redis` *record* — which is never a leaf, so nothing
consulted it. Without the ancestor walk the Sessions badge reads 69 when 32
fields are reachable. Covered by a browser test asserting 32 → 69 as
`session_storage` changes.

### 11.2 Known gotcha

`KSelect` re-emits `update:modelValue` whenever its `items` change. The
responsive group select's labels carry live counts, so every keystroke
re-emitted — once with an empty value — resetting the active group and
clearing the search. `handleSelectGroup` ignores empty and no-op values.
Applies to any count-carrying `KSelect`.

### 11.3 Before the flag comes out

1. **Copy is not in i18n.** Each new component holds a `COPY` constant instead
   of `en.json` + `t()`, which is the house convention everywhere else.
   Deliberately deferred: the strings should be design-reviewed first, and
   moving them twice is waste. This is the top blocker.
2. **Group blurbs and labels live in `taxonomy.ts`** as plain strings and move
   with them.
3. **Rewrite or retire the tab-shaped specs.** `OpenidConnectForm.tabs.browser.spec.ts`
   drives the form through `oidc-tab-*`; it covers the flag-off path today and
   dies with it.
4. **Warn Konnect QA.** Downstream Playwright specs address `ff-config.*`
   directly. Test ids do not change, but a field only exists in the DOM when
   its group is active, so any spec that fills a field without navigating to it
   breaks — the same breakage the principals UI caused (feedback doc §6).
5. **Type scale.** 22px titles and the 11px eyebrow have no tokens; the build
   uses `--kui-font-size-60` (20px) and `--kui-font-size-10` (10px).
6. **Pale lime** is still `color-mix` on `--kui-color-brand` (decision #4).
