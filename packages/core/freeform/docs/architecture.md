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
    ├── Form.vue              # Provides the form context
    ├── fields/               # Schema bindings, dispatch, errors and expression editing
    │   ├── Field.vue         # Chooses a field by schema type
    │   ├── FieldRenderer.vue # Registers custom field renderers
    │   ├── FieldTooltip.vue  # Renders a label's version note and sanitized description or plain text
    │   ├── MapField.vue      # Tracks entries by KeyId through useMapField
    │   └── …
    ├── inputs/               # Standalone v-model controls
    │   ├── CelInput.vue
    │   └── MapInput.vue
    ├── internal/
    │   ├── MapEntries.vue    # Layout, actions and keyboard navigation
    │   └── EnhancedInput.vue # Applies the form's updateOnChange setting
    ├── EntityChecksAlert.vue
    ├── RevealTabs.vue
    ├── RevealCollapse.vue
    └── SlideTransition.vue
```

Put controls that work without a `Form` in `inputs/` and test them without a provider.
Keep schema, field paths, validation and form state in `fields/`. Place tests next to the component.
For example, `MapInput` edits a `MapEntry[]` and `MapField` binds a schema map.
They share `internal/MapEntries.vue` for rendering and navigation.

Import public components from `@kong-ui-public/freeform`. Keep new helpers in `internal/` private.
`EnhancedInput` keeps its existing export for compatibility and still requires a `Form`.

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
| `schema.ts` | `useSchemaHelpers()` | Schema introspection (`getSchema`, `getDefault`, `getEmptyOrDefault`, `getEmptyValue`, `getSelectItems`). `getLabelAttributes()` converts schema Markdown to sanitized HTML. |
| `useMapField.ts` | `useMapField()` | KeyId-backed map field state: keys, add/remove/rename, display labels |
| `labels.ts` | `useLabelPath()`, `useFieldAttrs()` | Label generation with dictionary lookup (IP, SSL, TTL, JWT, etc.). `useFieldAttrs()` sanitizes raw [tooltip overrides](custom-fields.md#label-tooltips) and reuses schema HTML. |
| `render-rules.ts` | `createRenderRuleRegistry()`, `renderRuleExactMatch()` | Bundles (field grouping/ordering) and dependencies (conditional visibility) |
| `expression.ts` | `useExpressionField()` | One expressible field's twin: value, empty sentinel, array-slot writes, clear |
| `expression-paths.ts` | `toExpressionPath()`, `toSourcePath()`, `isExpressionFieldSchema()`, `EXPRESSIONS_FIELD`, `EXPRESSION_ARRAY_EMPTY` | Pure path/schema helpers for the `expressions` convention. Separate from `expression.ts` so `form-context` can use them without an import cycle |
| `ancestors.ts` | `useFieldAncestors()` | Access parent field context for nested components |
| `constants.ts` | `FIELD_RENDERERS`, `FIELD_RENDERER_SLOTS` | Injection key symbols |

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
