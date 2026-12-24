# `formConfig` in Custom Plugin Forms

`formConfig` (`FormConfig` from `@kong-ui-public/freeform`) configures the free-form `Form`: how labels read, which empty value a cleared field writes, which fields are gated by runtime version, and how incoming data is prepared. The host app passes it to every plugin form through `PluginEntityForm`. A custom plugin form that hands its own `formConfig` to `DynamicLayout` **must keep the host's**, or those settings are silently lost for that one plugin.

`CommonForm` already forwards the host's config untouched, so this only concerns plugins with a custom `component`.

## Rule

Merge the host's config with your own through `mergeFormConfig` (`plugins/_shared/form-config.ts`), in a `computed`:

```ts
import { computed } from 'vue'
import type { FormConfig } from '@kong-ui-public/freeform'
import { mergeFormConfig } from '../_shared/form-config'

const ownFormConfig: FormConfig = {
  prepareFormData: (data) => ({ ...data, config: { ...data?.config, foo: data?.config?.foo ?? 'bar' } }),
}

const formConfig = computed<FormConfig>(() => mergeFormConfig(props.formConfig as FormConfig | undefined, ownFormConfig))
```

```vue
<DynamicLayout :form-config="formConfig" ... />
```

Don't pass a literal object:

```vue
<!-- ❌ drops the host's minRuntimeVersion, emptyFieldValue, transformLabel, ... -->
<DynamicLayout :form-config="{ prepareFormData }" ... />
```

## What the host may set

| Key | What breaks if it's dropped |
|---|---|
| `minRuntimeVersion` | Fields newer than the running AI Gateway are no longer disabled |
| `emptyFieldValue` | Cleared fields write `null` where the host expects `undefined` (or the reverse) |
| `transformLabel` | Field labels ignore the host's wording |
| `prepareFormData` | The host's data migration/prefill doesn't run for this plugin |
| `hasValue`, `updateOnChange` | Falls back to the framework defaults |

Assume the host may set any key, now or later. Merging the whole object keeps a key added later working too.

## Merge semantics

`mergeFormConfig(host, own)`:

- **Plain keys**: your value wins over the host's. Only set a key the plugin really needs to own.
- **`prepareFormData`**: when both provide one, both run, host first, then yours on its result. Write yours to accept data the host already prepared, so don't assume the raw model.
- **A key only one side sets** is kept as is.

`PluginConfigurationForm` then layers its own `hasValue` default and the layout's `prepareFormData` on top, so a plugin form never needs to handle those.

## Host-derived values

Read values derived from host config defensively. They come from the host and may be missing or malformed. For example, `geoApiServerUrl` can be relative or invalid, and `new URL()` on it throws, which would crash the whole form. Use the shared helpers instead of parsing in the form:

- `getOpenMeterEndpoint(geoApiServerUrl, path)` (`plugins/_shared/openmeter-url.ts`) falls back to the `{{region}}` placeholder instead of guessing a region or throwing.

## Checklist for a custom plugin form

- [ ] `formConfig` passed to `DynamicLayout` is a `computed` built with `mergeFormConfig(props.formConfig, ...)`
- [ ] Your `prepareFormData` works on data the host's `prepareFormData` already returned
- [ ] Values derived from host config go through a guarded helper, never a bare `new URL()` / `JSON.parse()`
- [ ] A browser test mounts the form with a host `formConfig` and asserts a host setting takes effect, such as a `transformLabel` label, or a host `prepareFormData` running together with yours. See `request-callout/RequestCalloutForm.browser.spec.ts`

`openid-connect/OpenidConnectForm.vue` predates the helper and spreads `...props.formConfig` itself. That is equivalent today because it only overrides `transformLabel`, but a hand-written spread would replace the host's `prepareFormData` if the form ever added its own. New forms should use `mergeFormConfig`.
