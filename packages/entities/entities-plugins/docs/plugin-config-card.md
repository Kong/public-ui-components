# PluginConfigCard.vue

A config card component for plugins. Configuration section properties will be ordered alphabetically with required fields displayed first, non-required fields with a value displayed second, and all other fields displayed after that.

- [Requirements](#requirements)
- [Usage](#usage)
  - [Install](#install)
  - [Props](#props)
  - [Events](#events)
  - [Scoped entity names](#scoped-entity-names)
  - [Usage example](#usage-example)
- [TypeScript interfaces](#typescript-interfaces)
- [PluginConfigCardView](#pluginconfigcardview)

## Requirements

- `vue` and `vue-router` must be initialized in the host application
- `@kong/kongponents` must be added as a dependency in the host application, globally available via the Vue Plugin installation, and the package's style imports must be added in the app entry file. [See here for instructions on installing Kongponents](https://kongponents.konghq.com/#globally-install-all-kongponents).
- `@kong-ui-public/i18n` must be available as a `dependency` in the host application.
- `axios` must be installed as a dependency in the host application

## Usage

### Install

[See instructions for installing the `@kong-ui-public/entities-plugins` package.](../README.md#install)

### Props

#### `config`

- type: `Object as PropType<KonnectPluginEntityConfig | KongManagerPluginEntityConfig>`
- required: `true`
- default: `undefined`
- properties:
  - `app`:
    - type: `'konnect' | 'kongManager'`
    - required: `true`
    - default: `undefined`
    - App name.

  - `apiBaseUrl`:
    - type: `string`
    - required: `true`
    - default: `undefined`
    - Base URL for API requests.

  - `axiosRequestConfig`:
    - type: `AxiosRequestConfig`
    - required: `false`
    - default: `undefined`
    - An optional configuration object for the underlying Axios request.

  - `workspace`:
    - type: `string` for Kong Manager, `string | null` for Konnect
    - required: `true` for Kong Manager, `false` for Konnect
    - default: `undefined`
    - Name of the current workspace.

  - `controlPlaneId`:
    - type: `string`
    - required: `true`
    - default: `undefined`
    - *Specific to Konnect*. Name of the current control plane.

  - `entityId`:
    - type: `string`
    - required: `true`
    - default: `''`
    - The ID of the Plugin to display the config for.

  - `pluginType`:
    - type: `string`
    - required: `true`
    - default: `''`
    - The type of Plugin to display the config for.

  - `getServiceViewRoute` / `getRouteViewRoute` / `getConsumerViewRoute` / `getConsumerGroupViewRoute`:
    - type: `(id: string) => RouteLocationRaw`
    - required: `false`
    - default: `undefined`
    - The route for the scoped entity's detail page. Used as the link target for the entity's
      name. When omitted, the row falls back to emitting `navigation-click` instead of linking.

The base konnect or kongManger config.

#### `showNameAsLink`

- type: `Boolean`
- required: `false`
- default: `false`

Set this value to `true` to render scoped entity rows (service, route, consumer, consumer group,
partials) as interactive links instead of a copyable UUID.

#### `configCardDoc`

- type: `String`
- required: `false`
- default: `null`

Set this value to display the documentation button.

#### `hideTitle`

- type: `Boolean`
- required: `false`
- default: `false`

Set this value to `true` to hide the card title.

#### `scopedEntityType`

- type: `String`
- required: `false`
- default: `''`

The type of the entity with which the plugin is associated. Can be one of `'services'`, `'routes'`, `'consumers'` or `consumer_groups`.

#### `scopedEntityId`

- type: `String`
- required: `false`
- default: `''`

The id of the entity with which the plugin is associated.

### Events

#### fetch:error

A `@fetch:error` event is emitted when the component fails to fetch the Plugin. The event payload is the response error.

#### error:fetch-schema

A `@error:fetch-schema` event is emitted when the component fails to fetch the Plugin schema. The event payload is the response error.

#### fetch:success

A `@fetch:success` event is emitted when the Plugin is successfully fetched. The event payload is the Plugin object.

#### loading

A `@loading` event is emitted when loading state changes. The event payload is a boolean.

#### navigation-click

A `@navigation-click` event is emitted when a scoped entity row is clicked and no route was
supplied for it via the config (`getServiceViewRoute` and friends). The payload is
`(id: string, direction: 'route' | 'consumer' | 'consumer_group' | 'service' | 'partial')`.
Hosts that supply the route getters get a real `<router-link>` instead and this event does not
fire for that row.

### Scoped entity names

When `showNameAsLink` is `true`, each scoped entity row (service, route, consumer, consumer group)
resolves the entity's name and shows it as a link to its detail page, with the id as a subtitle.
Supply the four route getters on the config to get real links:

```vue
<template>
  <PluginConfigCard
    :config="config"
    show-name-as-link
  />
</template>

<script setup lang="ts">
import { PluginConfigCard } from '@kong-ui-public/entities-plugins'
import type { KonnectPluginEntityConfig } from '@kong-ui-public/entities-plugins'

const config: KonnectPluginEntityConfig = {
  app: 'konnect',
  apiBaseUrl,
  controlPlaneId,
  entityId: pluginId,
  pluginType,
  getServiceViewRoute: (id) => ({ name: 'service-detail', params: { id } }),
  getRouteViewRoute: (id) => ({ name: 'route-detail', params: { id } }),
  getConsumerViewRoute: (id) => ({ name: 'consumer-detail', params: { id } }),
  getConsumerGroupViewRoute: (id) => ({ name: 'consumer-group-detail', params: { id } }),
}
</script>
```

Notes:

- **Extra API calls.** The card issues one `GET` per populated scope (up to four: `services/{id}`,
  `routes/{id}`, `consumers/{id}`, `consumer_groups/{id}`). Failures surface via `@fetch:error` and
  the row falls back to showing the id, so a missing read permission degrades rather than breaks.
- **Omitting a route getter is supported.** That row keeps emitting `navigation-click`.

### Usage example

Please refer to the [sandbox](../sandbox/pages/PluginConfigCardPage.vue). The page is accessible by clicking on the row or `View details` button of an existing Plugin.

## TypeScript interfaces

TypeScript interfaces [are available here](https://github.com/Kong/public-ui-components/blob/main/packages/entities/entities-plugins/src/types/plugin-config-card.ts) and can be directly imported into your host application. The following type interfaces are available for import:

```ts
import type {
  PluginConfigurationSchema,
  KonnectPluginEntityConfig,
  KongManagerPluginEntityConfig,
} from '@kong-ui-public/entities-plugins'
```

## PluginConfigCardView

`PluginConfigCardView` displays an already loaded Plugin record with the same presentation as `PluginConfigCard`, without making any requests. The host loads the record, handles loading and errors, and mounts the View once the record is available.

```ts
import { PluginConfigCardView } from '@kong-ui-public/entities-plugins'
```

### View props

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `record` | `Record<string, any>` | Required | The Plugin record, unwrapped from the HTTP response. |
| `config` | `EntityConfigCardViewConfig` | `{}` | Presentation and export context. See [`EntityConfigCardView`](../../entities-shared/docs/entity-config-card-view.md#config). |
| `hideTitle` | `boolean` | `false` | Hide the card title. |
| `schema` | `Record<string, any>` | Required | Plugin API schema. It provides field types and identifies encrypted fields; without schema fields the card shows an error state instead of the record. |
| `referenceEntities` | `Partial<Record<'service' \| 'route' \| 'consumer' \| 'consumer_group', { id: string, name?: string, loading?: boolean, to?: RouteLocationRaw }>>` | `{}` | Resolved scope entities. A non-empty map labels scope rows by entity (for example "Service" instead of "Service ID"). With `showNameAsLink`, a row shows the entity's name and links to `to` when the entry's `id` matches the record. |
| `showNameAsLink` | `boolean` | `false` | Render scope entities and partials as links. |

The plugin type is taken from `record.name`.

### View slots and events

The View accepts `title` and `actions` slots. It emits `navigation-click` (`id`, scope).

```vue
<PluginConfigCardView
  v-if="record"
  :record="record"
/>
```
