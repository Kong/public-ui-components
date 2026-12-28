# Architecture

## Directory Structure

```
src/
├── types.ts             # Core type definitions
├── form-schema.ts       # FormSchema/UnionFieldSchema/etc. — the schema type contract
├── field-dispatch.ts    # Schema-type -> component mapping, used by Field.vue
├── utils.ts (+ .spec.ts) # Path utilities, field sorting
├── constants.ts         # USE_SECRET_INPUT_KEY, FREE_FORM_SCHEMA_MAP_KEY injection keys
├── external-links.ts    # Doc links referenced by field help text
├── composables/         # Vue composables (core logic, including map entry tracking)
│   └── useI18n.ts         # i18n wrapper backed by locales/en.json
├── filler/               # Test utilities for auto-filling forms (Cypress + Playwright);
│                         # schema-shape-driven, no plugin/layout knowledge
└── components/
    ├── Form.vue             # Root form component (provides context)
    ├── Field.vue            # Auto-dispatches to correct field component by schema type
    ├── FieldRenderer.vue    # Register custom field renderers via match function
    ├── ObjectField.vue      # Nested record rendering (collapsible)
    ├── ArrayField.vue       # Array rendering (default/card/tabs appearances)
    ├── StringField.vue (+ .spec.ts) # Text/textarea/password inputs
    ├── NumberField.vue      # Number/integer inputs
    ├── BooleanField.vue     # Checkbox inputs
    ├── EnumField.vue        # Select/multiselect dropdowns (for one_of fields)
    ├── MapField.vue         # Map/dictionary fields with KeyId-backed entry tracking
    ├── StringArrayField.vue # Tag-like comma-separated string sets
    ├── JsonField.vue        # JSON textarea editor
    ├── ForeignField.vue     # Foreign entity reference (stores {id: string})
    ├── ExpressionEditor.vue # The collapsible expression editor; StringField/NumberField render one inline, or a host places it itself
    ├── EnhancedInput.vue    # Base input wrapper (help text, errors, tooltips)
    ├── FieldErrors.vue      # The list of a field's errors, rendered under its control
    ├── CelInput.vue         # Standalone CEL input using the shared Monaco language API
    ├── CelField.vue         # CEL form binding; selected by a custom renderer for a string field
    ├── SwitchField.vue      # Boolean toggle switch (KInputSwitch)
    ├── SlideTransition.vue  # Height-animated collapse transition
    ├── RevealTabs.vue       # KTabs that switches to the tab of a revealed field
    ├── RevealCollapse.vue   # KCollapse that opens for a revealed field
    ├── EntityChecksAlert.vue (+ .spec.ts) # Validation constraint alerts
    ├── test-utils.ts        # Cypress mount/assert helpers for the *.cy.ts tests below
    └── *.cy.ts              # Integration tests for core fields/mechanisms
```

## Data Flow

```
FormSchema + data props
       |
   Form.vue (provideFormShared -> creates reactive innerData, schemaHelpers)
       |
   Field.vue (useField -> reads schema + value by path, dispatches to renderer)
       |
   *Field.vue (reads/writes field value via composables)
       |
   onChange callback -> emits transformed data upward
```

## Composables (`composables/`)

All exports below are re-exported from the package root (`render-rules.ts` only exports `renderRuleExactMatch` publicly; `createRenderRuleRegistry` stays internal) — see [Usage](../README.md#usage).

| File | Exports | Purpose |
|---|---|---|
| `form-context.ts` | `provideFormShared()`, `useFormShared()` | Central form state: reactive data, schema, config, render rules, getValue/setValue, getEmptyOrDefault/getEmptyValue |
| `reveal.ts` | `RevealOptions`, `RevealResult` | The reveal engine behind `Form`'s `reveal(path)`: broadcasts the target, waits while containers open, lands; remembers the fields that unmount |
| `reveal-container.ts` | `useRevealContainer()` | Opens a container (tabs, a collapsed section) when a reveal heads for a field inside it, see [Reveal Containers](closed-containers.md) |
| `reveal-tree.ts` | `scanRevealTree()`, `findDeepest()`, `coversFieldPath()` | Finds the fields vnodes render, without mounting them. The built-in field components are marked in `src/reveal-fields.ts` |
| `field.ts` | `useField(name)` | Individual field state: value, schema, path, renderer, error, ancestors, emptyOrDefaultValue, emptyValue |
| `field-path.ts` | `useFieldPath()` | Calculates absolute dot-notation path from parent context via provide/inject |
| `schema.ts` | `useSchemaHelpers()` | Schema introspection: getSchema, getDefault, getEmptyOrDefault, getEmptyValue, getSelectItems, getLabelAttributes |
| `useMapField.ts` | `useMapField()` | KeyId-backed map field state: keys, add/remove/rename, display labels |
| `labels.ts` | `useLabelPath()`, `useFieldAttrs()` | Label generation with dictionary lookup (IP, SSL, TTL, JWT, etc.) |
| `render-rules.ts` | `createRenderRuleRegistry()`, `renderRuleExactMatch()` | Bundles (field grouping/ordering) and dependencies (conditional visibility) |
| `expression.ts` | `useExpressionField()` | One expressible field's twin: value, empty sentinel, array-slot writes, clear |
| `expression-paths.ts` | `toExpressionPath()`, `toSourcePath()`, `isExpressionFieldSchema()`, `EXPRESSIONS_FIELD`, `EXPRESSION_ARRAY_EMPTY` | Pure path/schema helpers for the `expressions` convention. Separate from `expression.ts` so `form-context` can use them without an import cycle |
| `ancestors.ts` | `useFieldAncestors()` | Access parent field context for nested components |
| `constants.ts` | `FIELD_RENDERERS`, `FIELD_RENDERER_SLOTS` | Injection key symbols |

### Label tooltips

`getLabelAttributes(path)` converts schema Markdown to sanitized HTML. For a custom description,
pass the original HTML in `labelAttributes.info` and let `useFieldAttrs()` sanitize it.
Omit `labelAttributes` to use the schema instead of passing the result back as an override.
Render the returned `info` with `<FieldTooltip :info="fieldAttrs.labelAttributes.info" />`
in the label's tooltip slot. The component accepts only sanitized HTML from these helpers.
Use text interpolation in its default slot for plain text.
The `#tooltip` slot replaces both the version note and description, even when neither is present.
Forward it to the input without requiring `labelAttributes.info`.

## Path System

Fields are addressed by dot-notation paths:

- `$` — root symbol
- `.` — separator
- `*` — array wildcard (for schema lookup)

```typescript
resolve('config', 'redis', 'host')     // -> 'config.redis.host'
resolveRoot('config', 'redis')          // -> '$.config.redis'
generalizePath('config.servers.0.host') // -> 'config.servers.*.host'
```
