# RouteList.vue

A table component for routes.

- [Requirements](#requirements)
- [Usage](#usage)
  - [Install](#install)
  - [Props](#props)
  - [Events](#events)
  - [Usage example](#usage-example)
- [TypeScript interfaces](#typescript-interfaces)

## Requirements

- `vue` and `vue-router` must be initialized in the host application
- `@kong/kongponents` must be added as a `dependency` in the host application, globally available via the Vue Plugin installation, and the package's style imports must be added in the app entry file. [See here for instructions on installing Kongponents](https://kongponents.konghq.com/#globally-install-all-kongponents).

## Usage

### Install

[See instructions for installing the `@kong-ui-public/entities-routes` package.](../README.md#install)

### Props

#### `config`

- type: `Object as PropType<KonnectRouteListConfig | KongManagerRouteListConfig>`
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

  - `createRoute`:
    - type: `RouteLocationRaw`
    - required: `true`
    - default: `undefined`
    - Route for creating a route.

  - `getViewRoute`:
    - type: `(id: string) => RouteLocationRaw`
    - required: `true`
    - default: `undefined`
    - A function that returns the route for viewing a route.

  - `getEditRoute`:
    - type: `(id: string) => RouteLocationRaw`
    - required: `true`
    - default: `undefined`
    - A function that returns the route for editing a route.

  - `serviceId`:
    - type: `string`
    - required: `false`
    - default: `null`
    - Current service id if the RouteList is nested in the routes tab on a service detail page.

  - `additionMessageForEmptyState`:
    - type: `string`
    - required: `false`
    - default: `undefined`
    - Additional message to show when there are no records.

  - `workspace`:
    - type: `string` for Kong Manager, `string | null` for Konnect
    - required: `true` for Kong Manager, `false` for Konnect
    - default: `undefined`
    - Name of the current workspace.

  - `isExactMatch`:
    - type: `boolean`
    - required: `false`
    - default: `undefined`
    - Whether a query is an exact name or ID lookup (`/{entity}/{nameOrId}`) instead of a search. In Konnect, leave it unset to search by name; don't set it to `false`. This is not `EntityFilter`'s `isExactMatch`, which only picks the filter UI. See [Search and `isExactMatch`](../../README.md#search-and-isexactmatch).

  - `disableSorting`:
    - type: `boolean`
    - required: `false`
    - default: `undefined`
    - *Specific to Kong Manager*. Whether to disable table sorting.

  - `filterSchema`:
    - type: `FilterSchema`
    - required: `false`
    - default: `undefined`
    - *Specific to Kong Manager*. FilterSchema for fuzzy match.

  - `controlPlaneId`:
    - type: `string`
    - required: `true`
    - default: `undefined`
    - *Specific to Konnect*. Name of the current control plane.

The base konnect or kongManger config.

#### `cacheIdentifier`

- type: `String`
- required: `false`
- default: `''`

Used to override the default unique identifier for the table's entry in the cache. This should be unique across the Vue App.
Note: the default value is usually sufficient unless the app needs to support multiple separate instances of the table.

#### `canCreate`

- type: `Function as PropType<() => boolean | Promise<boolean>>`
- required: `false`
- default: `async () => true`

A synchronous or asynchronous function, that returns a boolean, that evaluates if the user can create a new entity.

#### `canDelete`

- type: `Function as PropType<(row: object) => boolean | Promise<boolean>>`
- required: `false`
- default: `async () => true`

A synchronous or asynchronous function, that returns a boolean, that evaluates if the user can delete a given entity.

#### `canEdit`

- type: `Function as PropType<(row: object) => boolean | Promise<boolean>>`
- required: `false`
- default: `async () => true`

A synchronous or asynchronous function, that returns a boolean, that evaluates if the user can edit a given entity.

#### `canRetrieve`

- type: `Function as PropType<(row: object) => boolean | Promise<boolean>>`
- required: `false`
- default: `async () => true`

A synchronous or asynchronous function, that returns a boolean, that evaluates if the user can retrieve (view details) a given entity.

#### `title`

The table is rendered inside a `KCard`. `title` text is displayed in the upper left corner of the `KCard` above the table.

#### `titleTag`

HTML element you want title to be rendered as. Defaults to `h2`.

#### `hasExpressionColumn`

- type: `boolean`
- required: `false`
- default: `false`

Whether to show the "Expression" column. Defaults to `false`.

#### `copyCurlEnabled`

- type: `boolean`
- required: `false`
- default: `false`

When `true`, a "Copy as cURL" item is shown in each row's action dropdown. Clicking it emits a `click:copy-as-curl` event with the row data instead of copying to clipboard directly, allowing the host application to generate and copy the cURL command.

### Events

#### error

An `@error` event is emitted when the table fails to fetch routes or delete a route. The event payload is the response error.

#### copy:success

A `@copy:success` event is emitted when a route ID or the entity JSON is successfully copied to clipboard. The event payload shape is CopyEventPayload.

#### copy:error

A `@copy:error` event is emitted when an error occurs when trying to copy a route ID or the entity JSON. The event payload shape is CopyEventPayload.

#### delete:success

A `@delete:success` event is emitted when a route is successfully deleted. The event payload is the route item data object.

#### click:copy-as-curl

A `@click:copy-as-curl` event is emitted when the user clicks "Copy as cURL" in a row's action dropdown (requires `copyCurlEnabled` prop). The event payload is the full `EntityRow` object. The host application is responsible for generating a cURL command string from the row data and copying it to the clipboard.

### Usage example

Please refer to the [sandbox](../sandbox/pages/RouteListPage.vue).

## TypeScript interfaces

TypeScript interfaces [are available here](https://github.com/Kong/public-ui-components/blob/main/packages/entities/entities-routes/src/types/index.ts) and can be directly imported into your host application. The following type interfaces are available for import:

```ts
import type {
  BaseRouteListConfig,
  KonnectRouteListConfig,
  KongManagerRouteListConfig,
} from '@kong-ui-public/entities-routes'
```
