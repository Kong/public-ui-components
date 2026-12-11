# Free-Form Module

A schema-driven dynamic form rendering system for Kong plugin configuration. It replaces the legacy VueFormGenerator (VFG) approach with a modern Vue 3 Composition API architecture.

**Core idea**: Given a `FormSchema` (JSON-like descriptor of fields), the module auto-renders the appropriate Vue form components with correct types, labels, validation, and layout.

The generic, reusable rendering primitives (schema types, field components, composables, filler test
utilities) live in the standalone [`@kong-ui-public/freeform`](../../../../../core/freeform/README.md)
package. This directory holds only the entities-plugins-specific layer built on top of it: the plugin
registry, layout machinery, Redis/credential/scope UI, and the per-plugin config modules under `plugins/`.

## Directory Structure

```
free-form/
├── README.md
├── types.ts                 # entities-plugins-specific types (Redis config, PluginFormConfig/
│                             # PluginFormLayoutProps and friends) — depends on @kong-ui-public/freeform
├── composables/             # code-lens-providers.ts (Monaco YAML code-lens helpers)
├── layout/                  # Layout machinery only (runtime layout selection)
│   ├── provider.ts               # Layout injection key and provider helper
│   ├── DynamicLayout.vue (+ .cy.ts) # Runtime-selected layout wrapper
│   └── StandardLayout.vue (+ .cy.ts, .expressions.spec.ts) # Default API Gateway layout with form/code modes
├── plugin-context/          # Plugin-specific injected context (openid-connect)
├── agent/                   # WebMCP tools for browser agents, see "Browser Agents (WebMCP)"
├── const.ts                 # Injection keys (REDIS_PARTIAL_INFO, FORM_EDITING)
├── define-plugin-config.ts  # Plugin config helper with CommonForm fallback
├── plugin-registry.ts       # Auto-discovers plugins/*.ts and plugins/*/index.ts
├── schema-enhancement.ts    # Transform legacy field rules to entity checks
├── components/              # entities-plugins-specific field components
│   ├── RadioField.vue       # Radio button groups (plain, or `card` with descriptions)
│   ├── AdvancedFields.vue   # Collapsible advanced fields section
│   ├── ScopeEntityField.vue (+ .spec.ts, scope-entity-field.cy.ts) # Scope entity selector
│   ├── CodeEditor.vue       # Code editor component
│   ├── RedisConfigCard.vue  # Redis configuration card
│   ├── RedisSelector.vue (+ free-form-redis-selector.cy.ts) # Redis partial instance selector
│   ├── CredentialSecretField.vue (+ credential-secret-field.cy.ts) # Credential secret input (generate/reveal)
│   ├── CollapsibleSection.vue # Generic collapsible section wrapper
│   ├── PluginConfigurationForm.vue (+ .cy.ts) # Composes the framework's `Form` with the shared plugin chrome
│   ├── ConditionField.vue   # Optional condition editor in General Info
│   ├── CommonForm.vue (+ .cy.ts) # Generic plugin form used by default
│   ├── ConfigForm.vue       # CommonForm's schema-driven config step (required/advanced grouping)
│   └── expressible-fields.spec.ts # Expressible-field ownership when a plugin customizes the field;
│                             #   stays here until its mount harness stops depending on
│                             #   PluginConfigurationForm — see its own TODO
└── plugins/                 # Plugin registry entries and custom plugin forms
    ├── *.ts                 # Simple plugins configured with CommonForm + overrides
    └── <plugin>/index.ts    # Folder-based plugins with dedicated Vue components
```

Everything in this directory is entities-plugins-specific and depends on `@kong-ui-public/freeform`, but
nothing in that package depends back on entities-plugins.

## Schema, rendering, render rules, empty values

The schema contract (`FormSchema`), the schema-to-component dispatch table, entity checks, composables,
path system, render rules, and empty-field-value semantics are all documented in
[`@kong-ui-public/freeform`'s README](../../../../../core/freeform/README.md) — this app only consumes
them, it doesn't own them.

### Expressible Fields (`expressions`)

See the framework's [Expressible Fields](../../../../../core/freeform/docs/expressions.md) doc for the full semantics of the `expressions` twin-field convention
(`ExpressionEditor`, array pairing, empty-slot rules). The rest of this section covers
what's specific to **this app's** integration.

| Rule | Detail |
|---|---|
| Twin array with nothing in it | Unset, not a run of `""`. rate-limiting-advanced drops `expressions.limit` once no row holds an expression, so a plugin whose expressions were added and then cleared matches one that never carried any. **Done in the form's own data, never by rewriting the value the form emits** — see the warning below |
| Gateway re-sorts | rate-limiting-advanced sorts `config.limit` ascending on save and carries each expression with its pair, so the stored index is not necessarily the submitted one. The form does not mirror this — it renders whatever comes back |

> [!WARNING]
> **Shape the payload in `formData`, never in `onFormChange`.** The framework's `form-context.ts` decides whether an incoming `model` is a real change by comparing it against the payload it last emitted (`isEqual(getValue(), newData)`). A payload that disagrees with the form's own state fails that comparison for good, so the next `model` looks like a change and the form re-initializes from it — reverting what the user just did. rate-limiting-advanced unset an all-empty `expressions` record in its `handleFormChange` and clearing an expression silently came back. Mutating `formData` keeps the two in step.

Rendering is entirely schema-driven, so **a plugin needs no configuration to get it**: `StringField` and `NumberField` render their own `ExpressionEditor` below the value input whenever the field's twin resolves in the schema, and nothing otherwise. Schemas without an `expressions` record are unaffected. This is self-contained per field component rather than a separate dispatch step, so it applies equally whether the field was reached through `Field.vue`'s type-based dispatch or a plugin rendered `StringField`/`NumberField` directly (`MapField`'s inline string values, for one).

| Component | Use |
|---|---|
| `ExpressionEditor` | The collapsible editor on its own. `StringField`/`NumberField` render one via their `expressionEditor` prop; a plugin that lays the value input out itself places it directly — see `rate-limiting-advanced/RequestLimitsForm.vue`, which pairs `limit` with `window_size` |

`expressionEditor` accepts `{ placeholder }` (the field ships **no placeholder** by default: a useful example is specific to the plugin, and the field-attribute fallback would offer the field's own default value, which reads as a value rather than an expression) or `false` to suppress the built-in editor entirely — the escape hatch for a plugin that places its own `ExpressionEditor` instead. Override the expression's help text through the `#expression-help` slot (distinct from the field's own `#help`). Two normal field-copy patterns:

- **A registered renderer** — `fieldRenderers` is how a plugin customizes one field, and a registered renderer owns the whole field, expression included, so it renders `StringField`/`NumberField` itself with the wording it wants: `plugins/_shared/CustomKeyField.vue`, registered for `config.custom_key` by both rate-limiting forms. The field keeps its place among the auto-rendered siblings.
- **Explicit placement** — for a field the plugin lays out itself, pass `expression-editor="false"` and render `ExpressionEditor` directly: `RequestLimitsForm.vue`'s per-row editor, which pairs each `limit` with its `window_size`.

Note that `StringField`/`NumberField` resolve their own path and hand `ExpressionEditor` the absolute form, so a relative `name` works either way.

#### Adopting it in a consuming app

For the default `StandardLayout`, nothing — but two things are worth checking:

1. **The payload gains a root-level `expressions` key** alongside `config`. Anything that whitelists, diffs, or transforms root keys before submitting needs to allow it through.
2. **Konnect currently rejects the payload.** koko compiles the `""` padding and fails with `kcel: compile: ERROR: <input>:1:0: mismatched input '<EOF>'`. The Gateway accepts it; the Gateway's own guards skip `nil`/`null`/`""` before compiling. Until koko does the same, expressions work against a direct Admin API but not through Konnect. Note that no client payload avoids this — the schema right-pads a short array with `""` before validating.

**If you provide your own layout** via `FREE_FORM_PLUGIN_LAYOUT`, you must pass `expressions` through in two places, or every expression control silently disappears with no error:

- the **schema** handed to `Form` — if you filter root fields, keep `expressions` (`StandardLayout`'s `FREE_FORM_SCHEMA_KEYS`)
- the **model** keys you control — if you `pick()` the incoming model, keep `expressions`, or a saved plugin's expressions never load (`StandardLayout`'s `FREE_FORM_CONTROLLED_FIELDS`)

`Form` never renders the `expressions` record as a field of its own; each twin is rendered inline by the field it overrides.

## Layout

Plugin forms use `DynamicLayout` (`layout/DynamicLayout.vue`) as the layout entry point. It renders a host-provided layout from `FREE_FORM_PLUGIN_LAYOUT` when one is available, and otherwise falls back to `StandardLayout` (`layout/StandardLayout.vue`). Layouts that need the common free-form `Form` wrapper can compose `PluginConfigurationForm` (`components/PluginConfigurationForm.vue`) and provide their own surrounding product-specific blocks. The default StandardLayout form mode provides a 3-step structure:

1. **Plugin Scope** — Global vs Scoped (service/route/consumer/consumer_group) via radio buttons + ScopeEntityField for entity selection
2. **Plugin Configuration** — Free-form rendered config fields via default slot
3. **General Info** — enabled, instance_name, tags, protocols, condition

Consuming apps can call `useProvideFreeFormPluginLayout()` to replace the layout shell for free-form plugin forms.

## Plugin-Specific Forms

### Plugin Form Selection

In `src/components/free-form/plugins/`, one config module determines how each plugin renders. The registry is auto-built from both `plugins/*.ts` and `plugins/*/index.ts`.

```typescript
export default definePluginConfig({
  component: KeyAuthForm,
  renderRules: {
    dependencies: {
      'config.foo': ['config.bar', 'baz'],
    },
  },
  fieldRenderers: [
    {
      match: 'config.foo',
      component: StringField,
      propsOverrides: { multiline: true },
    },
  ],
})
```

- Every plugin is rendered with free-form. A plugin without a registry entry is rendered with `CommonForm`, so a config is only needed for customization.
- `definePluginConfig()` defaults `component` to `CommonForm`, so simple plugins only need overrides.

### Plugin Overview

The registry currently mixes many simple single-file configs with a smaller set of folder-based custom forms. Representative examples:

| Plugin | Path Style | Key Feature |
|---|---|---|
| **Common** | `Common/` | Default layout + schema-driven required/advanced grouping |
| **ACL** | `plugins/acl/` | Dedicated scope/mode UI |
| **ai-mcp-proxy** | `plugins/ai-mcp-proxy/` | Data transformation for headers/query params |
| **key-auth** | `plugins/key-auth/` | Adds Konnect-only `identity_realms` handling |
| **request-callout** | `plugins/request-callout/` | Custom callout tabs and dependency tracking |
| **service-protection** | `plugins/service-protection/` | Request limit presets + Redis strategy form |
| **datakit** | `plugins/datakit/` | Visual flow editor plus code mode |
| **upstream-oauth** | `plugins/upstream-oauth.ts` | CommonForm with render rules and field overrides |

### Common Plugin Patterns

Simple plugins and custom plugins follow different patterns:

1. **Simple config module**: `plugins/<name>.ts` exports `definePluginConfig({...})` and relies on `CommonForm`
2. **Folder-based custom form**: `plugins/<name>/index.ts` exports a config that points to `[Plugin]Form.vue`
3. **Main wrapper**: custom forms usually use `DynamicLayout`
4. **Config form**: `ConfigForm.vue` is optional and only exists when plugin-specific composition is needed
5. **Data hooks**: some custom forms use `prepareFormData()` and custom change handling, but simple configs do not
6. **Autofill slot**: forms built on `DynamicLayout` typically provide `AUTOFILL_SLOT` for vault secret picker integration

## Integration with Parent System

### Integration Point: `PluginEntityForm.vue`

```
PluginEntityForm.vue
  |-- render the free-form component from `getFreeFormComponent(pluginName)`
      (the plugin's registered component, or `CommonForm` when it has no config)
```

Key props passed to free-form components:

| Prop | Type | Description |
|---|---|---|
| `schema` | `FormSchema` | Raw form schema from API |
| `model` | `Record<string, any>` | Initial plugin data |
| `scopeOptions` | `PluginScopeOptions` | Scope radios, scope entity fields and the preselected scope (from `PluginForm`) |
| `isEditing` | `boolean` | New vs edit mode |
| `pluginName` | `string` | Current plugin name |
| `renderRules` | `RenderRules` | From `pluginConfig.renderRules` |
| `fieldRenderers` | `FieldRendererRule[]` | From `pluginConfig.fieldRenderers` |
| `onFormChange` | `(value) => void` | Callback when free-form data changes |
| `onValidityChange` | `(event) => void` | Callback for free-form validity updates |

Schema enhancement pipeline (in PluginConfigurationForm, so every host of the free-form `Form` gets it):

```
schema -> appendEntityChecksFromMetadata(pluginName, schema)
       -> distributeEntityChecks(schema)
       -> convertConfigSetsToArrays(schema)
       -> the schema the form renders
```

## Browser Agents (WebMCP)

`PluginConfigurationForm` exposes the form it renders to browser AI agents as
[WebMCP](https://webmachinelearning.github.io/webmcp/) tools (`agent/`), so an agent in the user's
browser can read and fill it. The user still reviews and saves the form: no tool saves.

It is off unless the host opts in, e.g. behind a feature flag, above the layout:

```ts
import { useProvidePluginFormAgent } from '@kong-ui-public/entities-plugins'

if (isWebMcpEnabled) {
  // Plugins: links `developer.konghq.com/plugins/{name}` by default
  useProvidePluginFormAgent()
  // Or another page's docs, e.g. AI Gateway policies
  useProvidePluginFormAgent({
    docs: name => ({
      overview: `https://developer.konghq.com/ai-gateway/policies/${name}.md`,
      reference: `https://developer.konghq.com/ai-gateway/policies/${name}/reference.md`,
    }),
  })
}
```

In a browser without WebMCP (`document.modelContext`, or Chrome's older `navigator.modelContext`) it
does nothing. One form's tools are registered at a time, from mount to unmount:

| Tool (`kong_plugin_form.*`) | Does |
|---|---|
| `get_schema({ path?, depth? })` | The JSON Schema of the form, or of the field at a path, from `utils/lua-schema-to-zod`. Records deeper than `depth` (default 3) are not expanded. Its description links the plugin's docs in Markdown |
| `get_value({ paths? })` | The form's values, as `Form.getValue()` gives them |
| `set_fields({ patches })` | Checks each `{ path, value }` against the Zod schema of its field, then writes them all through `Form.setValue()`, or none when any is invalid |
| `reveal({ path })` | `Form.reveal()` |
| `validate()` | Only where the component that saves the form provides `PLUGIN_FORM_AGENT_VALIDATE`. `PluginForm` does for Konnect plugins: it posts the payload saving would send to `core-entities/schemas/plugins/validate` |

The schema is the one the form renders, so fields a layout adds (`instance_name`, `tags`, AI
Gateway's `display_name`) are tools' fields too. Paths are in the `formatDataPath` format
(`config.limits.0`, `config.headers["x.y"]`).

## Custom Field Rendering

Plugins can override how specific fields render using `FieldRenderer` (the component — see
`@kong-ui-public/freeform`'s [Custom Fields](../../../../../core/freeform/docs/custom-fields.md) doc for `Custom Field Rendering` and the `FieldRendererRule` type used by
`pluginConfig.fieldRenderers`):

```vue
<Form :schema="schema">
  <template #[FIELD_RENDERERS]>
    <FieldRenderer :match="({ path }) => path === 'config.my_field'">
      <MyCustomField />
    </FieldRenderer>
  </template>
</Form>
```

## Testing Infrastructure

The filler test utilities (auto-fill for Cypress/Playwright) live in `@kong-ui-public/freeform` and are
re-exported from `@kong-ui-public/entities-plugins/filler/cypress` and `/filler/playwright` for backward
compatibility:

```typescript
import { createFiller } from '@kong-ui-public/entities-plugins/filler/cypress'

const filler = createFiller(schema)
filler.fill({ config: { host: 'localhost', port: 6379 } })
filler.fillField('config.host', 'example.com')
```

### Tests

| Test File | What it Covers |
|---|---|
| `components/free-form-redis-selector.cy.ts` | Redis partial configuration, dependency-based visibility |
| `components/credential-secret-field.cy.ts`, `components/scope-entity-field.cy.ts` | Entities-plugins-specific field integration tests |
| `components/expressible-fields.spec.ts` | Expressible-field ownership when a plugin customizes the field (mounts through `PluginConfigurationForm` — see its own TODO) |
| `layout/StandardLayout.cy.ts` | Layout behavior, scope switching, general info and code mode |
| `*.spec.ts` | Unit coverage for schema enhancement, registry and path utilities |

Field-component and framework-composable tests (`free-form-basic.cy.ts`, `expression-field.cy.ts`, per-field-type `.cy.ts`/`.spec.ts`, filler tests) now live in `@kong-ui-public/freeform`.

## How-To Guides

### Adding a New Plugin Form

1. Create a config file in `free-form/plugins/`
2. Export it with `definePluginConfig()`
3. Add `component` only if the plugin needs a dedicated Vue form component; otherwise `CommonForm` is used automatically
4. Add `fieldRenderers` for flat renderer overrides
5. Add `renderRules` in the plugin config when free-form layout rules are needed
6. If the plugin has a custom `component`, make it show field errors, or opt out with `fieldErrors: false` — see [Field errors](plugins/README.md#field-errors)

Adding a new generic field type (not plugin-specific) is now done in `@kong-ui-public/freeform` — see its [Filler](../../../../../core/freeform/docs/filler.md#adding-a-new-field-type) doc.

Register it against a field path with `FieldRenderer`, or place it directly inside a `Form`/layout slot with `name` set to the field's path — both wire into the same reactive form state as the built-in field components.

When the field needs to write an "empty" value (the user clears it, or a mode switch blanks it), use `emptyValue` from `useField()` instead of hardcoding `null` — see [Empty Field Values](../../../../../core/freeform/docs/empty-field-values.md). Several plugin-specific fields under `plugins/` were written before this existed and had to be retrofitted; new field components should use it from the start.

## Reference

### Injection Keys

| Key | Purpose | Provided by |
|---|---|---|
| `FORMS_CONFIG` | App config (konnect / kongManager) | `PluginEntityForm.vue` |
| `REDIS_PARTIAL_INFO` | Redis partial state | Layout components |
| `FORM_EDITING` | Edit mode flag | Layout components |
| `FREE_FORM_PLUGIN_LAYOUT` | Optional host-provided free-form layout component | Consuming app |
| `FIELD_RENDERERS` | Slot name for custom renderers | `Form.vue` |
| `FIELD_RENDERER_SLOTS` | Inherited parent slots | `Form.vue` |
| `FEATURE_FLAGS.*` | Feature toggles | Consuming app |

### `data-testid` Conventions

| Element | Pattern | Example |
|---|---|---|
| Form | `ff-standard-layout-form` | |
| Field | `ff-{dotpath}` | `ff-config.redis.host` |
| Array item | `ff-array-{path}.{index}` | `ff-array-config.servers.0` |
| Object toggle | `ff-object-toggle-{path}` | `ff-object-toggle-config.redis` |
| Add button | `ff-array-add-{path}` | `ff-array-add-config.servers` |

### Feature Flags

| Flag | Purpose |
|---|---|
| `KM_2262_CODE_MODE` | Enable form/code editor toggle in StandardLayout (applies to all plugins unless they opt out via `hide-editor-mode-switcher`) |
| `KM_2306_CONDITION_FIELD_314` | Show the `condition` field in plugin forms |
| `KM_2446_DATAKIT_JWT_NODES` | Show the Authentication group in the Datakit flow editor node panel |
| `KM_3728_PLUGIN_FORM_FIELD_ERRORS` | Show a failed save's errors on the fields, listed in an error summary that reveals each field, and keep the form actions at the bottom of the viewport while the form scrolls (unless the form is a wizard step or the host teleports them). Credentials and plugins that opt out with `fieldErrors: false` (Datakit) keep the single error message |
