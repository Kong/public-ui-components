# `formConfig` in Custom Plugin Forms

The host passes a `formConfig` (`minRuntimeVersion`, `emptyFieldValue`, `transformLabel`, `prepareFormData`, ...) to every plugin form. A custom form that passes its own `formConfig` to `DynamicLayout` must merge it with the host's, or those settings are silently lost for that plugin. `CommonForm` already does this.

## Rule

Use `mergeFormConfig` (`plugins/_shared/form-config.ts`) in a `computed`:

```ts
const formConfig = computed<FormConfig>(() => mergeFormConfig(props.formConfig as FormConfig | undefined, {
  prepareFormData: (data) => ({ ...data, config: { ...data?.config, foo: data?.config?.foo ?? 'bar' } }),
}))
```

```vue
<DynamicLayout :form-config="formConfig" ... />
```

Never pass a literal object, e.g. `:form-config="{ prepareFormData }"`.

- Plain keys: the plugin's value wins.
- `prepareFormData`: both run, the host's first, so yours receives the host-prepared data.

## Host-derived values

Values derived from host config may be missing or malformed. Don't parse them inline. For example, `new URL(geoApiServerUrl)` throws on a relative URL and crashes the form. Use a guarded helper such as `getOpenMeterEndpoint` (`plugins/_shared/openmeter-url.ts`).

## Test

Mount the form with a host `formConfig` and assert that a host setting takes effect. See `request-callout/RequestCalloutForm.browser.spec.ts`.
