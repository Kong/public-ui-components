/**
 * The Admin API schema of the `graphql-rate-limiting-advanced` plugin for
 * Gateway 3.18, which adds `http_proxy`, `http_proxy_authorization`,
 * `https_proxy` and `https_proxy_authorization` after `max_cost`. Copied from
 * the 3.18 schema in kong-ui-extras' konnect-http-api mocks
 * (`core-entities/schemas/plugins/graphql-rate-limiting-advanced.ts`).
 */
export default {
  'fields': [
    {
      'config': {
        'fields': [
          {
            'cost_strategy': {
              'classification': 'public',
              'default': 'default',
              'description': 'Strategy to use to evaluate query costs. Either `default` or `node_quantifier`.',
              'one_of': [
                'default',
                'node_quantifier',
              ],
              'type': 'string',
            },
          },
          {
            'custom_key': {
              'classification': 'public',
              'description': 'Overrides the computed rate-limiting key with a literal value for this request, regardless of `identifier`.',
              'expressible': true,
              'len_max': 256,
              'len_min': 1,
              'required': false,
              'type': 'string',
            },
          },
          {
            'dictionary_name': {
              'classification': 'public',
              'default': 'kong_rate_limiting_counters',
              'description': 'The shared dictionary where counters will be stored until the next sync cycle.',
              'required': true,
              'type': 'string',
            },
          },
          {
            'hide_client_headers': {
              'classification': 'public',
              'default': false,
              'description': 'Optionally hide informative response headers. Available options: `true` or `false`.',
              'type': 'boolean',
            },
          },
          {
            'identifier': {
              'classification': 'public',
              'default': 'consumer',
              'description': 'How to define the rate limit key. Can be `ip`, `credential`, `consumer`.',
              'one_of': [
                'consumer',
                'credential',
                'ip',
              ],
              'required': true,
              'type': 'string',
            },
          },
          {
            'limit': {
              'classification': 'public',
              'description': 'One or more requests-per-window limits to apply.',
              'elements': {
                'type': 'number',
              },
              'expressible': true,
              'required': true,
              'type': 'array',
            },
          },
          {
            'max_cost': {
              'classification': 'public',
              'default': 0,
              'description': 'A defined maximum cost per query. 0 means unlimited.',
              'required': false,
              'type': 'number',
            },
          },
          {
            'http_proxy': {
              'classification': 'internal',
              'description': 'The HTTP proxy URL for the schema introspection request to an upstream with the http protocol.',
              'referenceable': true,
              'required': false,
              'type': 'string',
            },
          },
          {
            'http_proxy_authorization': {
              'classification': 'confidential',
              'description': 'The Proxy-Authorization header value to use with http_proxy.',
              'encrypted': true,
              'referenceable': true,
              'required': false,
              'type': 'string',
            },
          },
          {
            'https_proxy': {
              'classification': 'internal',
              'description': 'The URL of an HTTP proxy for the schema introspection request to an upstream with the https protocol. The proxy URL must use the http scheme. The plugin opens a TLS tunnel through this proxy with the CONNECT method.',
              'referenceable': true,
              'required': false,
              'type': 'string',
            },
          },
          {
            'https_proxy_authorization': {
              'classification': 'confidential',
              'description': 'The Proxy-Authorization header value to use with https_proxy.',
              'encrypted': true,
              'referenceable': true,
              'required': false,
              'type': 'string',
            },
          },
          {
            'namespace': {
              'auto': true,
              'classification': 'public',
              'description': 'The rate limiting namespace to use for this plugin instance. This namespace is used to share rate limiting counters across different instances. If it is not provided, a random UUID is generated. NOTE: For the plugin instances sharing the same namespace, all the configurations that are required for synchronizing counters, e.g. `strategy`, `redis`, `sync_rate`, `window_size`, `dictionary_name`, need to be the same.',
              'type': 'string',
            },
          },
          {
            'pass_all_downstream_headers': {
              'classification': 'public',
              'default': false,
              'description': 'pass all downstream headers to the upstream graphql server in introspection request',
              'required': true,
              'type': 'boolean',
            },
          },
          {
            'redis': {
              'entity_checks': [
                {
                  'conditional': {
                    'if_field': 'connection_is_proxied',
                    'if_match': {
                      'eq': true,
                    },
                    'then_field': 'host',
                    'then_match': {
                      'required': true,
                    },
                  },
                },
                {
                  'custom_entity_check': {
                    'field_sources': [
                      'connection_is_proxied',
                      'database',
                    ],
                    'run_with_missing_fields': true,
                  },
                },
                {
                  'custom_entity_check': {
                    'field_sources': [
                      'cluster_nodes',
                      'connection_is_proxied',
                    ],
                    'run_with_missing_fields': true,
                  },
                },
                {
                  'custom_entity_check': {
                    'field_sources': [
                      'connection_is_proxied',
                      'sentinel_role',
                    ],
                    'run_with_missing_fields': true,
                  },
                },
                {
                  'custom_entity_check': {
                    'field_sources': [
                      'cloud_authentication',
                      'ssl',
                      'ssl_verify',
                    ],
                    'run_with_missing_fields': true,
                  },
                },
                {
                  'mutually_required': [
                    'host',
                    'port',
                  ],
                },
                {
                  'mutually_required': [
                    'sentinel_master',
                    'sentinel_nodes',
                    'sentinel_role',
                  ],
                },
                {
                  'mutually_required': [
                    'connect_timeout',
                    'read_timeout',
                    'send_timeout',
                  ],
                },
              ],
              'fields': [
                {
                  'cloud_authentication': {
                    'description': "Cloud auth related configs for connecting to a Cloud Provider's Redis instance.",
                    'entity_checks': [
                      {
                        'custom_entity_check': {
                          'field_sources': [
                            'auth_provider',
                            'aws_cache_name',
                          ],
                        },
                      },
                      {
                        'custom_entity_check': {
                          'field_sources': [
                            'auth_provider',
                            'oauth',
                          ],
                        },
                      },
                      {
                        'mutually_required': [
                          'aws_access_key_id',
                          'aws_secret_access_key',
                        ],
                      },
                      {
                        'mutually_required': [
                          'aws_assume_role_arn',
                          'aws_role_session_name',
                        ],
                      },
                    ],
                    'fields': [
                      {
                        'auth_provider': {
                          'classification': 'public',
                          'description': "Auth providers to be used to authenticate to a Cloud Provider's Redis instance.",
                          'one_of': [
                            'aws',
                            'azure',
                            'gcp',
                            'oauth',
                          ],
                          'referenceable': true,
                          'type': 'string',
                        },
                      },
                      {
                        'aws_access_key_id': {
                          'classification': 'confidential',
                          'description': 'AWS Access Key ID to be used for authentication when `auth_provider` is set to `aws`.',
                          'encrypted': true,
                          'referenceable': true,
                          'type': 'string',
                        },
                      },
                      {
                        'aws_assume_role_arn': {
                          'classification': 'confidential',
                          'description': 'The ARN of the IAM role to assume for generating ElastiCache IAM authentication tokens.',
                          'encrypted': true,
                          'referenceable': true,
                          'type': 'string',
                        },
                      },
                      {
                        'aws_cache_name': {
                          'classification': 'internal',
                          'description': 'The name of the AWS Elasticache cluster when `auth_provider` is set to `aws`.',
                          'referenceable': true,
                          'type': 'string',
                        },
                      },
                      {
                        'aws_is_serverless': {
                          'classification': 'public',
                          'default': true,
                          'description': 'This flag specifies whether the cluster is serverless when auth_provider is set to `aws`.',
                          'required': false,
                          'type': 'boolean',
                        },
                      },
                      {
                        'aws_region': {
                          'classification': 'public',
                          'description': 'The region of the AWS ElastiCache cluster when `auth_provider` is set to `aws`.',
                          'referenceable': true,
                          'type': 'string',
                        },
                      },
                      {
                        'aws_role_session_name': {
                          'classification': 'confidential',
                          'description': 'The session name for the temporary credentials when assuming the IAM role.',
                          'encrypted': true,
                          'referenceable': true,
                          'type': 'string',
                        },
                      },
                      {
                        'aws_secret_access_key': {
                          'classification': 'confidential',
                          'description': 'AWS Secret Access Key to be used for authentication when `auth_provider` is set to `aws`.',
                          'encrypted': true,
                          'referenceable': true,
                          'type': 'string',
                        },
                      },
                      {
                        'azure_client_id': {
                          'classification': 'confidential',
                          'description': 'Azure Client ID to be used for authentication when `auth_provider` is set to `azure`.',
                          'encrypted': true,
                          'referenceable': true,
                          'type': 'string',
                        },
                      },
                      {
                        'azure_client_secret': {
                          'classification': 'confidential',
                          'description': 'Azure Client Secret to be used for authentication when `auth_provider` is set to `azure`.',
                          'encrypted': true,
                          'referenceable': true,
                          'type': 'string',
                        },
                      },
                      {
                        'azure_tenant_id': {
                          'classification': 'confidential',
                          'description': 'Azure Tenant ID to be used for authentication when `auth_provider` is set to `azure`.',
                          'encrypted': true,
                          'referenceable': true,
                          'type': 'string',
                        },
                      },
                      {
                        'gcp_service_account_json': {
                          'classification': 'confidential',
                          'description': 'GCP Service Account JSON to be used for authentication when `auth_provider` is set to `gcp`.',
                          'encrypted': true,
                          'referenceable': true,
                          'type': 'string',
                        },
                      },
                      {
                        'oauth': {
                          'description': 'OAuth 2.0 client configuration used to authenticate to Redis when `auth_provider` is set to `oauth`.',
                          'fields': [
                            {
                              'auth_method': {
                                'classification': 'public',
                                'default': 'client_secret_post',
                                'description': 'Client authentication method used against the token endpoint.',
                                'one_of': [
                                  'client_secret_basic',
                                  'client_secret_jwt',
                                  'client_secret_post',
                                ],
                                'type': 'string',
                              },
                            },
                            {
                              'client_id': {
                                'classification': 'confidential',
                                'description': 'OAuth 2.0 client ID.',
                                'referenceable': true,
                                'required': false,
                                'type': 'string',
                              },
                            },
                            {
                              'client_secret': {
                                'classification': 'confidential',
                                'description': 'OAuth 2.0 client secret.',
                                'encrypted': true,
                                'referenceable': true,
                                'required': false,
                                'type': 'string',
                              },
                            },
                            {
                              'client_secret_jwt_alg': {
                                'classification': 'public',
                                'default': 'HS512',
                                'description': 'Signing algorithm used for `client_secret_jwt` client authentication.',
                                'one_of': [
                                  'HS256',
                                  'HS512',
                                ],
                                'type': 'string',
                              },
                            },
                            {
                              'grant_type': {
                                'classification': 'public',
                                'default': 'client_credentials',
                                'description': 'OAuth 2.0 grant type used to request access tokens.',
                                'one_of': [
                                  'client_credentials',
                                  'password',
                                ],
                                'type': 'string',
                              },
                            },
                            {
                              'password': {
                                'classification': 'confidential',
                                'description': 'Resource owner password, used with the `password` grant type.',
                                'encrypted': true,
                                'referenceable': true,
                                'required': false,
                                'type': 'string',
                              },
                            },
                            {
                              'redis_username': {
                                'classification': 'confidential',
                                'description': 'Static Redis ACL username sent with `AUTH <username> <token>`.',
                                'referenceable': true,
                                'required': false,
                                'type': 'string',
                              },
                            },
                            {
                              'redis_username_claim': {
                                'classification': 'public',
                                'description': 'JWT claim in the access token used to derive the Redis ACL username (for example, `oid` for Microsoft Entra ID).',
                                'required': false,
                                'type': 'string',
                              },
                            },
                            {
                              'scopes': {
                                'classification': 'public',
                                'default': [],
                                'description': 'OAuth 2.0 scopes to request.',
                                'elements': {
                                  'type': 'string',
                                },
                                'required': false,
                                'type': 'array',
                              },
                            },
                            {
                              'ssl_verify': {
                                'classification': 'public',
                                'default': true,
                                'description': 'Whether to verify the TLS certificate of the token endpoint.',
                                'type': 'boolean',
                              },
                            },
                            {
                              'timeout': {
                                'between': [
                                  0,
                                  2147483646,
                                ],
                                'classification': 'public',
                                'default': 10000,
                                'description': 'Timeout, in milliseconds, for requests to the token endpoint.',
                                'type': 'integer',
                              },
                            },
                            {
                              'token_endpoint': {
                                'classification': 'internal',
                                'description': 'OAuth 2.0 token endpoint URL used to request access tokens.',
                                'type': 'string',
                              },
                            },
                            {
                              'token_headers': {
                                'classification': 'confidential',
                                'description': 'Additional HTTP headers to send with the token request.',
                                'keys': {
                                  'type': 'string',
                                },
                                'required': false,
                                'type': 'map',
                                'values': {
                                  'type': 'string',
                                },
                              },
                            },
                            {
                              'token_post_args': {
                                'classification': 'confidential',
                                'description': 'Additional POST body arguments to send with the token request.',
                                'keys': {
                                  'type': 'string',
                                },
                                'required': false,
                                'type': 'map',
                                'values': {
                                  'type': 'string',
                                },
                              },
                            },
                            {
                              'username': {
                                'classification': 'confidential',
                                'description': 'Resource owner username, used with the `password` grant type.',
                                'referenceable': true,
                                'required': false,
                                'type': 'string',
                              },
                            },
                          ],
                          'required': false,
                          'type': 'record',
                        },
                      },
                    ],
                    'required': false,
                    'type': 'record',
                  },
                },
                {
                  'cluster_max_redirections': {
                    'classification': 'public',
                    'default': 5,
                    'description': 'Maximum retry attempts for redirection.',
                    'required': false,
                    'type': 'integer',
                  },
                },
                {
                  'cluster_nodes': {
                    'classification': 'internal',
                    'description': 'Cluster addresses to use for Redis connections when the `redis` strategy is defined. Defining this field implies using a Redis Cluster. The minimum length of the array is 1 element.',
                    'elements': {
                      'fields': [
                        {
                          'ip': {
                            'classification': 'internal',
                            'default': '127.0.0.1',
                            'description': 'A string representing a host name, such as example.com.',
                            'required': true,
                            'type': 'string',
                          },
                        },
                        {
                          'port': {
                            'between': [
                              0,
                              65535,
                            ],
                            'classification': 'internal',
                            'default': 6379,
                            'description': 'An integer representing a port number between 0 and 65535, inclusive.',
                            'type': 'integer',
                          },
                        },
                      ],
                      'type': 'record',
                    },
                    'len_min': 1,
                    'required': false,
                    'type': 'array',
                  },
                },
                {
                  'connect_timeout': {
                    'between': [
                      0,
                      2147483646,
                    ],
                    'classification': 'public',
                    'default': 2000,
                    'description': 'An integer representing a timeout in milliseconds. Must be between 0 and 2^31-2.',
                    'type': 'integer',
                  },
                },
                {
                  'connection_is_proxied': {
                    'classification': 'public',
                    'default': false,
                    'description': 'If the connection to Redis is proxied (e.g. Envoy), set it `true`. Set the `host` and `port` to point to the proxy address.',
                    'required': false,
                    'type': 'boolean',
                  },
                },
                {
                  'database': {
                    'classification': 'public',
                    'default': 0,
                    'description': 'Database to use for the Redis connection when using the `redis` strategy',
                    'type': 'integer',
                  },
                },
                {
                  'host': {
                    'classification': 'internal',
                    'default': '127.0.0.1',
                    'description': 'A string representing a host name, such as example.com.',
                    'referenceable': true,
                    'type': 'string',
                  },
                },
                {
                  'keepalive_backlog': {
                    'between': [
                      0,
                      2147483646,
                    ],
                    'classification': 'public',
                    'description': 'Limits the total number of opened connections for a pool. If the connection pool is full, connection queues above the limit go into the backlog queue. If the backlog queue is full, subsequent connect operations fail and return `nil`. Queued operations (subject to set timeouts) resume once the number of connections in the pool is less than `keepalive_pool_size`. If latency is high or throughput is low, try increasing this value. Empirically, this value is larger than `keepalive_pool_size`.',
                    'type': 'integer',
                  },
                },
                {
                  'keepalive_pool_size': {
                    'between': [
                      1,
                      2147483646,
                    ],
                    'classification': 'public',
                    'default': 256,
                    'description': "The size limit for every cosocket connection pool associated with every remote server, per worker process. If neither `keepalive_pool_size` nor `keepalive_backlog` is specified, no pool is created. If `keepalive_pool_size` isn't specified but `keepalive_backlog` is specified, then the pool uses the default value. Try to increase (e.g. 512) this value if latency is high or throughput is low.",
                    'type': 'integer',
                  },
                },
                {
                  'password': {
                    'classification': 'confidential',
                    'description': 'Password to use for Redis connections. If undefined, no AUTH commands are sent to Redis.',
                    'encrypted': true,
                    'referenceable': true,
                    'type': 'string',
                  },
                },
                {
                  'port': {
                    'between': [
                      0,
                      65535,
                    ],
                    'classification': 'internal',
                    'default': 6379,
                    'description': 'An integer representing a port number between 0 and 65535, inclusive.',
                    'referenceable': true,
                    'type': 'integer',
                  },
                },
                {
                  'read_timeout': {
                    'between': [
                      0,
                      2147483646,
                    ],
                    'classification': 'public',
                    'default': 2000,
                    'description': 'An integer representing a timeout in milliseconds. Must be between 0 and 2^31-2.',
                    'type': 'integer',
                  },
                },
                {
                  'send_timeout': {
                    'between': [
                      0,
                      2147483646,
                    ],
                    'classification': 'public',
                    'default': 2000,
                    'description': 'An integer representing a timeout in milliseconds. Must be between 0 and 2^31-2.',
                    'type': 'integer',
                  },
                },
                {
                  'sentinel_master': {
                    'classification': 'internal',
                    'description': 'Sentinel master to use for Redis connections. Defining this value implies using Redis Sentinel.',
                    'type': 'string',
                  },
                },
                {
                  'sentinel_nodes': {
                    'classification': 'internal',
                    'description': 'Sentinel node addresses to use for Redis connections when the `redis` strategy is defined. Defining this field implies using a Redis Sentinel. The minimum length of the array is 1 element.',
                    'elements': {
                      'fields': [
                        {
                          'host': {
                            'classification': 'internal',
                            'default': '127.0.0.1',
                            'description': 'A string representing a host name, such as example.com.',
                            'required': true,
                            'type': 'string',
                          },
                        },
                        {
                          'port': {
                            'between': [
                              0,
                              65535,
                            ],
                            'classification': 'internal',
                            'default': 6379,
                            'description': 'An integer representing a port number between 0 and 65535, inclusive.',
                            'type': 'integer',
                          },
                        },
                      ],
                      'type': 'record',
                    },
                    'len_min': 1,
                    'required': false,
                    'type': 'array',
                  },
                },
                {
                  'sentinel_password': {
                    'classification': 'confidential',
                    'description': 'Sentinel password to authenticate with a Redis Sentinel instance. If undefined, no AUTH commands are sent to Redis Sentinels.',
                    'encrypted': true,
                    'referenceable': true,
                    'type': 'string',
                  },
                },
                {
                  'sentinel_role': {
                    'classification': 'internal',
                    'description': 'Sentinel role to use for Redis connections when the `redis` strategy is defined. Defining this value implies using Redis Sentinel.',
                    'one_of': [
                      'any',
                      'master',
                      'slave',
                    ],
                    'type': 'string',
                  },
                },
                {
                  'sentinel_username': {
                    'classification': 'confidential',
                    'description': "Sentinel username to authenticate with a Redis Sentinel instance. If undefined, ACL authentication won't be performed. This requires Redis v6.2.0+.",
                    'referenceable': true,
                    'type': 'string',
                  },
                },
                {
                  'server_name': {
                    'classification': 'internal',
                    'description': 'A string representing an SNI (server name indication) value for TLS.',
                    'referenceable': true,
                    'required': false,
                    'type': 'string',
                  },
                },
                {
                  'ssl': {
                    'classification': 'public',
                    'default': false,
                    'description': 'If set to true, uses SSL to connect to Redis.',
                    'required': false,
                    'type': 'boolean',
                  },
                },
                {
                  'ssl_verify': {
                    'classification': 'public',
                    'default': true,
                    'description': 'If set to true, verifies the validity of the server SSL certificate. If setting this parameter, also configure `lua_ssl_trusted_certificate` in `kong.conf` to specify the CA (or server) certificate used by your Redis server. You may also need to configure `lua_ssl_verify_depth` accordingly.',
                    'required': false,
                    'type': 'boolean',
                  },
                },
                {
                  'username': {
                    'classification': 'confidential',
                    'description': "Username to use for Redis connections. If undefined, ACL authentication won't be performed. This requires Redis v6.0.0+. To be compatible with Redis v5.x.y, you can set it to `default`.",
                    'referenceable': true,
                    'type': 'string',
                  },
                },
              ],
              'required': true,
              'shorthand_fields': [
                {
                  'cluster_addresses': {
                    'classification': 'internal',
                    'deprecation': {
                      'message': 'cluster_addresses is deprecated, please use cluster_nodes instead',
                      'removal_in_version': '4.0',
                      'replaced_with': [
                        {
                          'path': [
                            'cluster_nodes',
                          ],
                        },
                      ],
                    },
                    'elements': {
                      'type': 'string',
                    },
                    'len_min': 1,
                    'type': 'array',
                  },
                },
                {
                  'sentinel_addresses': {
                    'classification': 'internal',
                    'deprecation': {
                      'message': 'sentinel_addresses is deprecated, please use sentinel_nodes instead',
                      'removal_in_version': '4.0',
                      'replaced_with': [
                        {
                          'path': [
                            'sentinel_nodes',
                          ],
                        },
                      ],
                    },
                    'elements': {
                      'type': 'string',
                    },
                    'len_min': 1,
                    'type': 'array',
                  },
                },
                {
                  'timeout': {
                    'classification': 'public',
                    'deprecation': {
                      'message': 'redis schema field `timeout` is deprecated, use `connect_timeout`, `send_timeout` and `read_timeout`',
                      'removal_in_version': '4.0',
                      'replaced_with': [
                        {
                          'path': [
                            'connect_timeout',
                          ],
                        },
                        {
                          'path': [
                            'send_timeout',
                          ],
                        },
                        {
                          'path': [
                            'read_timeout',
                          ],
                        },
                      ],
                    },
                    'type': 'integer',
                  },
                },
              ],
              'type': 'record',
            },
          },
          {
            'score_factor': {
              'classification': 'public',
              'default': 1,
              'description': 'A scoring factor to multiply (or divide) the cost. The `score_factor` must always be greater than 0.',
              'gt': 0,
              'required': false,
              'type': 'number',
            },
          },
          {
            'strategy': {
              'classification': 'public',
              'default': 'cluster',
              'description': 'The rate-limiting strategy to use for retrieving and incrementing the limits.',
              'one_of': [
                'cluster',
                'redis',
              ],
              'required': true,
              'type': 'string',
            },
          },
          {
            'sync_rate': {
              'classification': 'public',
              'description': 'How often to sync counter data to the central data store. A value of 0 results in synchronous behavior; a value of -1 ignores sync behavior entirely and only stores counters in node memory. A value greater than 0 syncs the counters in that many number of seconds.',
              'required': true,
              'type': 'number',
            },
          },
          {
            'window_size': {
              'classification': 'public',
              'description': 'One or more window sizes to apply a limit to (defined in seconds).',
              'elements': {
                'type': 'number',
              },
              'required': true,
              'type': 'array',
            },
          },
          {
            'window_type': {
              'classification': 'public',
              'default': 'sliding',
              'description': 'Sets the time window to either `sliding` or `fixed`.',
              'one_of': [
                'fixed',
                'sliding',
              ],
              'type': 'string',
            },
          },
        ],
        'required': true,
        'type': 'record',
      },
    },
    {
      'consumer_group': {
        'description': 'Custom type for representing a foreign key with a null value allowed.',
        'eq': null,
        'reference': 'consumer_groups',
        'type': 'foreign',
      },
    },
    {
      'expressions': {
        'fields': [
          {
            'custom_key': {
              'expressible_kong_type': 'string',
              'len_max': 1024,
              'len_min': 0,
              'type': 'string',
            },
          },
          {
            'limit': {
              'elements': {
                'expressible_kong_type': 'number',
                'len_max': 1024,
                'len_min': 0,
                'type': 'string',
              },
              'type': 'array',
            },
          },
        ],
        'required': false,
        'type': 'record',
      },
    },
    {
      'protocols': {
        'default': [
          'grpc',
          'grpcs',
          'http',
          'https',
        ],
        'description': 'A set of strings representing HTTP protocols.',
        'elements': {
          'one_of': [
            'grpc',
            'grpcs',
            'http',
            'https',
          ],
          'type': 'string',
        },
        'required': true,
        'type': 'set',
      },
    },
  ],
  'supported_partials': {
    'redis-ee': [
      'config.redis',
    ],
  },
}
