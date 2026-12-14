import { RedisType, OauthAuthMethod, OauthClientSecretJwtAlg, OauthGrantType } from './types'

/**
 * The form config, provided by the host (e.g. `PluginEntityForm` in `@kong-ui-public/entities-plugins`).
 * The same string key as in `@kong-ui-public/forms` and `@kong-ui-public/entities-plugins`, so it must not change.
 */
export const FORMS_CONFIG = 'kong-ui-forms-config'

// Developer docs: Konnect-managed Redis
export const MANAGED_CACHE_FOR_REDIS_DOC_URL = 'https://developer.konghq.com/dedicated-cloud-gateways/reference/#managed-cache-for-redis'

import type { ClusterNode, RedisConfigurationFormState, SentinelNode } from './types'

export const DEFAULT_CLUSTER_NODE: Readonly<ClusterNode> = {
  ip: '127.0.0.1',
  port: 6379,
}

export const DEFAULT_SENTINEL_NODE: Readonly<SentinelNode> = {
  host: '127.0.0.1',
  port: 6379,
}

export const DEFAULT_REDIS_TYPE: RedisType = RedisType.HOST_PORT_EE

export const DEFAULT_FIELDS: Readonly<RedisConfigurationFormState['fields']['config']> = {
  port: 6379,
  host: '127.0.0.1',
  database: 0,
  username: '',
  password: '',
  ssl: false,
  ssl_verify: true,
  server_name: '',
  connect_timeout: 2000,
  send_timeout: 2000,
  read_timeout: 2000,
  sentinel_username: '',
  sentinel_password: '',
  keepalive_pool_size: 256,
  keepalive_backlog: 0,
  sentinel_master: '',
  sentinel_nodes: [],
  cluster_nodes: [],
  cluster_max_redirections: 0,
  connection_is_proxied: false,
  timeout: 2000,
  cloud_authentication: {
    aws_is_serverless: true,
    oauth: {
      auth_method: OauthAuthMethod.CLIENT_SECRET_POST,
      client_secret_jwt_alg: OauthClientSecretJwtAlg.HS512,
      grant_type: OauthGrantType.CLIENT_CREDENTIALS,
      ssl_verify: true,
      timeout: 10000,
      scopes: [],
      token_headers: {},
      token_post_args: {},
    },
  },
}
