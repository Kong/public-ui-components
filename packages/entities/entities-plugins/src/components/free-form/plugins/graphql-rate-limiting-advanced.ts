import { StringField } from '@kong-ui-public/freeform'
import { definePluginConfig } from '../define-plugin-config'

const proxy = (protocol: 'http' | 'https', help: string) => ({
  match: `config.${protocol}_proxy`,
  component: StringField,
  propsOverrides: { help, showVaultSecretPicker: false },
})

const proxyAuthorization = (protocol: 'http' | 'https') => ({
  match: `config.${protocol}_proxy_authorization`,
  component: StringField,
  propsOverrides: {
    help: 'Full Proxy-Authorization header value, for example: Basic <base64 of user:password>.',
    labelAttributes: {
      tooltipAttributes: { maxWidth: '300px', placement: 'top' },
      'data-testid': `ff-label-config.${protocol}_proxy_authorization`,
      info: 'Sent to the forward proxy in the Proxy-Authorization header, never to the GraphQL service.',
    },
  },
})

export default definePluginConfig({
  renderRules: {
    bundles: [
      ['config.strategy', 'config.redis'],
    ],
    dependencies: {
      'config.redis': ['config.strategy', 'redis'],
    },
  },
  fieldRenderers: [
    proxy('http', 'HTTP forward proxy used to introspect GraphQL services whose Service URL uses HTTP.'),
    proxyAuthorization('http'),
    proxy('https', 'HTTP forward proxy used to introspect GraphQL services whose Service URL uses HTTPS. The proxy URL must start with http://.'),
    proxyAuthorization('https'),
  ],
})
