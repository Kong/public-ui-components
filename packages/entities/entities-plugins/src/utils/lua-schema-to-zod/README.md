# lua-schema-to-zod

Compiles a Kong plugin schema (the Admin API's dump of a plugin's Lua schema) into [Zod](https://zod.dev)
schemas, which validate values and convert to JSON Schema (`z.toJSONSchema`).

```ts
import { compileLuaField, compileLuaSchema } from './lua-schema-to-zod'

const { schema, toJSONSchema } = compileLuaSchema(pluginSchema)
schema.safeParse({ config: { minute: 5 } })
toJSONSchema() // { type: 'object', properties: { config: ... } }

// One field, e.g. an array element: always present, so `required` and `default` don't apply
compileLuaField(limitsField.elements, 'limits', { element: true })
```

## Scope

| Compiled | Not compiled |
|---|---|
| `type`, `required` (but not with `auto`), `default`, `one_of`/`not_one_of`, `between`, `gt`, `len_min`/`len_max`, `match`/`match_all`/`match_none`/`match_any`, `starts_with`, `uuid`, `referenceable` | `entity_checks`: rules across fields, left to the server. `custom_entity_check`/`custom_validator`/`shorthand_fields[].func`: Kong strips Lua functions before it serializes a schema, so the JSON never holds them |

- A field that is not required accepts `null` as well as a missing key: Kong stores "not set" either way.
- A string must be non-empty unless `len_min` says otherwise, as in Kong. Lengths count bytes, as Lua's `#` does.
- Unknown types (and `json`) compile to `z.unknown()`, so a new DSL keyword never makes a form unusable.

## Lua patterns

Kong's `match*` keys hold [Lua patterns](https://www.lua.org/manual/5.1/manual.html#5.4.1), not regexes.
`lua-pattern.ts` translates only what it can map with confidence and returns `null` for the rest
(`%b`, `%f`, a bare `-` quantifier, unknown `%x` escapes): that check is skipped client-side.

## JSON Schema

`z.toJSONSchema` drops `superRefine` checks, so the checks JSON Schema can't express leave a hint in a
per-compile registry, merged into the output:

| Check | In the JSON Schema |
|---|---|
| `len_min`/`len_max` of a string | `minLength`/`maxLength` (characters, not bytes: the same within ASCII) |
| One translatable pattern | `pattern` |
| Other patterns, `starts_with` | A sentence in `description`, with the Lua pattern |
| `not_one_of` | `not: { enum }` |
| `len_min`/`len_max` of a map | `minProperties`/`maxProperties` |
| `set` | `uniqueItems: true` |

The output is for `io: 'input'`: a field with a default is not `required`.
