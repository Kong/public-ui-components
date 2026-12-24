# Free-form Plugin Configs

Every plugin is rendered with free-form. A plugin without a config module here is rendered with `CommonForm`, so a new plugin needs no registration.

Add a config module only when the plugin needs customization: render rules, field renderers, or a custom form component. The registry auto-discovers both `plugins/*.ts` and `plugins/*/index.ts`.

## Add a Plugin Config

1. Create a new config file whose kebab-case file or folder name maps to the plugin name.
2. Export the config with `definePluginConfig()`.
3. Use a top-level `.ts` file for render rules or field renderers, or a folder with `index.ts` when the plugin needs a dedicated Vue form component.
4. Omit `component` when `CommonForm` is enough; `definePluginConfig()` will supply it automatically.

## Plugin With Render Rules

```ts
import { definePluginConfig } from '../define-plugin-config'

export default definePluginConfig({
  renderRules: {
    bundles: [
      ['config.strategy', 'config.redis'],
    ],
    dependencies: {
      'config.redis': ['config.strategy', 'redis'],
    },
  },
})
```

## Plugin With Field Renderers

```ts
import StringField from '../core/components/StringField.vue'
import { definePluginConfig } from '../define-plugin-config'

export default definePluginConfig({
  fieldRenderers: [
    {
      match: 'config.example',
      component: StringField,
      propsOverrides: {
        multiline: true,
      },
    },
  ],
})
```

`match` accepts either an exact field path string or a predicate function. Predicate matches receive `path`, `genericPath`, and `schema`.

## Plugin With Custom Component

```ts
import KeyAuthForm from './KeyAuthForm.vue'
import { definePluginConfig } from '../../define-plugin-config'

export default definePluginConfig({
  component: KeyAuthForm,
})
```

Place that file in `plugins/<plugin-name>/index.ts`.

Use a custom component when the plugin needs nested slot composition or plugin-specific form logic that cannot be expressed with `fieldRenderers` and `renderRules` alone.

A custom component that passes its own `formConfig` to `DynamicLayout` must merge it with the host's. See [`formConfig` in Custom Plugin Forms](form-config.md).

## Field errors

Behind `KM_3728_PLUGIN_FORM_FIELD_ERRORS`, a failed save shows each error on the field it belongs to, and lists them in an error summary whose links reveal and focus the field. An error only gets there when some field in the form renders its path. A control that writes `formData` directly renders no field, so its errors stay unmatched: they show as plain text in the summary, and can't be revealed. `CommonForm` gets all of this for free; a custom form needs to check the following:

- [ ] **Prefer the freeform field components.** `Field`, `StringField`, `NumberField`, `EnumField`, `ArrayField`, `ObjectField` and the rest show their errors and can be revealed out of the box.
- [ ] **Wrap a bare Kongponents control in `FieldControl`** (`components/FieldControl.vue`) when one is unavoidable, e.g. a `KSelect` whose items come from an API. `FieldControl` makes the control the field at `name`, and passes its errors as slot props:

  | Slot prop | Detail |
  |---|---|
  | `error` | Whether the field has any errors |
  | `error-message` | The errors as one line: those of the field and of the fields below it |
  | `own-errors` | The errors of the field itself only, as `FieldError[]` |

  Pass `error`/`errorMessage` to the control. `KSelect` has no `error-message` prop, so its message goes in `help`:

  ```vue
  <FieldControl
    v-slot="{ error, errorMessage }"
    name="config.issuer"
  >
    <KSelect
      :error="error"
      :help="errorMessage || undefined"
      :items="serverItems"
      :model-value="formData.config.issuer"
      @update:model-value="formData.config.issuer = $event"
    />
  </FieldControl>
  ```

  A control with no error message of its own (a `KRadio` group, `KCheckbox`, `KInputSwitch`) renders the errors with freeform's `FieldErrors`. For a leaf field, pass it `ownErrors`:

  ```vue
  <FieldControl
    v-slot="{ ownErrors }"
    name="config.mode"
  >
    <div>
      <KRadio
        v-for="item in modeItems"
        :key="item.value"
        v-model="formData.config.mode"
        :label="item.label"
        :selected-value="item.value"
      />
      <FieldErrors
        :errors="ownErrors"
        path="config.mode"
      />
    </div>
  </FieldControl>
  ```

  `FieldControl` provides its path to its descendants, as `useField` does, so a `FieldControl` (or field component) nested in it takes a `name` relative to it. The slot content must have a single root element: a reveal lands on it and focuses the control inside it.
- [ ] **Give fields written by code somewhere to show.** A field the form sets itself rather than from an input (e.g. `config.principals.directory`, which `openid-connect/PrincipalsSection.vue` fills in for the Kong Identity mode) has no control of its own. Wrap the UI that decides it in a `FieldControl` for that field or its parent path, so its errors show there and a reveal lands on it.
- [ ] **Move item errors along with array items you add or remove by hand.** Call `onArrayItemRemoved(arrayPath, index)` / `onArrayItemInserted(arrayPath, index)` from `useFormShared()` before changing the array, as `ArrayField` does, so the errors of each row stay with it (see `removeClientRow` in `openid-connect/PrincipalsSection.vue`).
- [ ] **Use containers a reveal can open.** For collapsible sections and tabs, use `RevealCollapse` / `RevealTabs` from `@kong-ui-public/freeform`, or `CollapsibleSection` / `AdvancedFields` from `components/`, rather than a bare `KCollapse` / `KTabs`. A container of your own calls `useRevealContainer`.
- [ ] **Or opt out.** A form that won't show errors on its fields turns them off, and keeps the single error message, as Datakit (`plugins/datakit/index.ts`) does:

  ```ts
  export default definePluginConfig({
    component: DatakitForm,
    fieldErrors: false,
  })
  ```
- [ ] **Test it.** In the form's Cypress test, provide `PLUGIN_FORM_FIELD_ERRORS` (from `field-errors/context.ts`) with the errors to show, as `openid-connect/OpenidConnectForm.cy.ts` does. Assert that the error shows on the control, and that clicking its link in the error summary (`ff-error-summary-item-<path>`) reveals and focuses the control.

See freeform's [Field Errors](../../../../../../core/freeform/docs/field-errors.md) and [Reveal Containers](../../../../../../core/freeform/docs/closed-containers.md) for how errors match fields and how containers open.
