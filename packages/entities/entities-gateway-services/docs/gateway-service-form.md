# GatewayServiceForm.vue

A form component for gateway services.

- [Requirements](#requirements)
- [Usage](#usage)
  - [Install](#install)
  - [Props](#props)
  - [Slots](#slots)
  - [Events](#events)
  - [Usage example](#usage-example)
- [TypeScript interfaces](#typescript-interfaces)

## Requirements

- `vue` and `vue-router` must be initialized in the host application
- `@kong/kongponents` must be added as a dependency in the host application, globally available via the Vue Plugin installation, and the package's style imports must be added in the app entry file. [See here for instructions on installing Kongponents](https://kongponents.konghq.com/#globally-install-all-kongponents).
- `@kong-ui-public/i18n` must be available as a `dependency` in the host application.
- `axios` must be installed as a dependency in the host application

## Usage

### Install

[See instructions for installing the `@kong-ui-public/entities-gateway-services` package.](../README.md#install)

### Props

#### `config`

- type: `Object as PropType<KonnectGatewayServiceFormConfig | KongManagerGatewayServiceFormConfig>`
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

  - `cancelRoute`:
    - type: `RouteLocationRaw`
    - required: `true`
    - default: `undefined`
    - Route to return to when canceling creation of a gateway service.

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

The base konnect or kongManger config.

#### `gatewayServiceId`

- type: `String`
- required: `false`
- default: `''`

If showing the `Edit` type form, the ID of the Gateway Service.

#### `hideSectionsInfo`

- type: `Boolean`
- required: `false`
- default: `false`

Show/hide `EntityFormSection` component info column.

#### `isTlsSansSupported`

- type: `Boolean`
- required: `false`
- default: `true`

Controls whether `tls_sans` input fields are rendered and included in payload generation.
When set to `false`, `tls_sans` fields are hidden and emitted payload sets `tls_sans` to `undefined`.

#### `canListCertificates`

- type: `Function as PropType<() => boolean | Promise<boolean>>`
- required: `false`
- default: `async () => true`

A synchronous or asynchronous function, that returns a boolean, that evaluates if the user can list certificates.
When it resolves to `false`, the form does not request `/certificates` and the client certificate select is disabled
(an already selected certificate is still shown). Pass the host app's permission check so that a user without read
access to certificates does not trigger a permission error just by opening the form.

#### `canListCaCertificates`

- type: `Function as PropType<() => boolean | Promise<boolean>>`
- required: `false`
- default: `async () => true`

A synchronous or asynchronous function, that returns a boolean, that evaluates if the user can list CA certificates.
When it resolves to `false`, the form does not request `/ca_certificates` and the CA certificates multiselect is disabled.

#### `isHttpVersionEnabled`

- type: `Boolean`
- required: `false`
- default: `false`

Feature-flag guard for the upstream HTTP version select (`http_version`). When `true`, an
`Upstream HTTP version` select (`HTTP/1.1` or `HTTP/2`) is rendered in the service endpoint
section. It is shown for the full URL form as soon as the URL parses as `http`/`https`, and for
the protocol form when the selected protocol is `http` or `https`; it defaults to `HTTP/1.1`.
`http_version` is only sent in the payload for those two protocols. When `false` (default), the
select is not rendered and `http_version` is omitted from the payload. Host apps should pass
their resolved feature-flag value here.

### Slots

#### `form-actions`

Content to be displayed instead of the default `Cancel` and `Save` buttons, at the bottom of the form.

Slot props:

- `canSubmit`
  - type: `Boolean`
  - Should the submit button be enabled or disabled.
- `submit`
  - type: `Function`
  - Form submit handler function.
- `cancel`
  - type: `Function`
  - Cancel handler function.

### Events

#### error

An `@error` event is emitted when the form fails to fetch or save a gateway service. The event payload is the response error.

#### loading

A `@loading` event is emitted when loading state changes. The event payload is a boolean.

#### update

A `@update` event is emitted when the form is saved. The event payload is the Gateway Service object.

#### model-updated

A `@model-updated` event is emitted when any form value was changed. The event payload is the Gateway Service payload object.

#### url-valid:success

A `@url-valid:success` event is emitted if url validation passed successfully.

#### url-valid:error

A `@url-valid:error` event is emitted if url validation is failed. The event payload is `string`.

### Usage example

Please refer to the [sandbox](../sandbox/pages/GatewayServiceFormPage.vue). The form is accessible by clicking the `+ New Gateway Service` button or `Edit` action of an existing Gateway Service.

## TypeScript interfaces

TypeScript interfaces [are available here](https://github.com/Kong/public-ui-components/blob/main/packages/entities/entities-gateway-services/src/types/gateway-service-form.ts) and can be directly imported into your host application. The following type interfaces are available for import:

```ts
import type {
  BaseGatewayServiceFormConfig,
  KonnectGatewayServiceFormConfig,
  KongManagerGatewayServiceFormConfig,
} from '@kong-ui-public/entities-gateway-services'
```
