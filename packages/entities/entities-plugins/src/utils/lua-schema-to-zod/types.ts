/**
 * A Kong plugin schema field, as the Admin API dumps it. Typed loosely, not as
 * `@kong-ui-public/freeform`'s `UnionFieldSchema`: the compiler reads live
 * `JSON.parse()`'d API output, and the DSL has more optional keys (e.g. `uuid`,
 * `gt`, `starts_with`) than that type models.
 */
export type LuaField = Record<string, any> & { type: string }

// `| undefined`: TS infers sibling keys as `?: undefined` when it widens a
// heterogeneous array of `{ fieldName: LuaField }` objects into a union.
export type LuaNamedField = Record<string, LuaField | undefined>

export type LuaFormSchema = { fields: LuaNamedField[] }
