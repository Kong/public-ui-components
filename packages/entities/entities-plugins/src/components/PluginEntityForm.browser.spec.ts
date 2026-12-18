// Component test focused on PluginEntityForm's strip-unknown-config-fields behavior.
// `shorthand_fields` are deprecated aliases the backend keeps in sync with canonical fields;
// re-submitting them on edit would let Kong's alias handler overwrite the canonical change
// (e.g. clearing `redis.password` is undone by a leftover `redis_password`).
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { renderComponent } from '@test-utils/browser'
import type { Router } from 'vue-router'
import { createMemoryHistory, createRouter } from 'vue-router'
import PluginEntityForm from './PluginEntityForm.vue'
import schemaNestedMixed from '../../fixtures/schemas/nested-mixed'
import schemaOpentelemetry from '../../fixtures/schemas/opentelemetry'
import schemaRateLimiting from '../../fixtures/schemas/rate-limiting'
import type { KonnectPluginFormConfig } from '../types'

const baseConfig: KonnectPluginFormConfig = {
  app: 'konnect',
  apiBaseUrl: '/us/kong-api',
  controlPlaneId: 'cp-test',
  cancelRoute: { name: 'home' },
}

const mountForm = async (opts: {
  pluginName: string
  rawSchema: Record<string, any>
  record: Record<string, any>
  editing?: boolean
  router: Router
}) => {
  const modelUpdatedSpy = vi.fn()
  const screen = await renderComponent(PluginEntityForm, {
    props: {
      config: baseConfig,
      // An existing plugin always has an id, the form waits for it in edit mode
      record: (opts.editing ?? true) ? { id: 'plugin-id', ...opts.record } : opts.record,
      pluginName: opts.pluginName,
      rawSchema: opts.rawSchema,
      editing: opts.editing ?? true,
      onModelUpdated: modelUpdatedSpy,
    },
    router: opts.router,
  })
  return { screen, modelUpdatedSpy }
}

// Returns the payload of the most recent `model-updated` emit — the payload
// that would be POSTed to Kong on submit.
const lastEmittedConfig = async (modelUpdatedSpy: ReturnType<typeof vi.fn>): Promise<Record<string, any>> => {
  await expect.poll(() => modelUpdatedSpy).toHaveBeenCalled()
  return modelUpdatedSpy.mock.lastCall![0]
}

describe('<PluginEntityForm /> — shorthand_fields stripping', () => {
  let router: Router

  beforeEach(() => {
    router = createRouter({
      routes: [{ path: '/', name: 'home', component: { template: '<div />' } }],
      history: createMemoryHistory(),
    })
  })

  // ============================================================
  // Scenario A: creation flow — record carries no shorthand keys
  //   The user authored only canonical fields. The payload should mirror the
  //   record exactly; no shorthand should be invented.
  // ============================================================
  describe('creation flow (no shorthand in record)', () => {
    it('opentelemetry — payload mirrors record exactly', async () => {
      const record = {
        name: 'opentelemetry',
        enabled: true,
        config: {
          traces_endpoint: 'https://otel.example.com/v1/traces',
          logs_endpoint: 'https://otel.example.com/v1/logs',
          headers: { 'x-team': 'platform' },
          access_logs: {
            endpoint: 'https://otel.example.com/v1/logs',
          },
        },
      }

      const { modelUpdatedSpy } = await mountForm({
        pluginName: 'opentelemetry',
        rawSchema: schemaOpentelemetry,
        record,
        editing: false,
        router,
      })

      {
        const data = await lastEmittedConfig(modelUpdatedSpy)
        expect(data.config).toEqual(record.config)
        // The fixture's shorthand_fields (`endpoint`, `access_logs_endpoint`) were never set,
        // so they must not appear in the payload.
        expect(data.config).not.toHaveProperty('endpoint')
        expect(data.config).not.toHaveProperty('access_logs_endpoint')
      }
    })

    it('rate-limiting — canonical redis fields preserved, no shorthand fabricated', async () => {
      const record = {
        name: 'rate-limiting',
        enabled: true,
        config: {
          minute: 60,
          policy: 'redis',
          redis: {
            host: 'redis.example.com',
            port: 6379,
            password: 'secret',
            timeout: 2000,
          },
        },
      }

      const { modelUpdatedSpy } = await mountForm({
        pluginName: 'rate-limiting',
        rawSchema: schemaRateLimiting,
        record,
        editing: false,
        router,
      })

      {
        const data = await lastEmittedConfig(modelUpdatedSpy)
        expect(data.config.redis).toEqual(record.config.redis)
        // None of the top-of-config shorthand aliases were authored — they must not appear.
        expect(data.config).not.toHaveProperty('redis_host')
        expect(data.config).not.toHaveProperty('redis_port')
        expect(data.config).not.toHaveProperty('redis_password')
        expect(data.config).not.toHaveProperty('redis_username')
        expect(data.config).not.toHaveProperty('redis_ssl')
      }
    })
  })

  // ============================================================
  // Scenario B: editing flow — backend echoed canonical + shorthand
  //   The record carries both forms. The filter must drop every shorthand
  //   while preserving every canonical field (including ones the user is
  //   about to change).
  // ============================================================
  describe('editing flow (shorthand keys present in record)', () => {
    it('rate-limiting — strips top-of-config redis_* aliases, keeps redis.* canonical', async () => {
      // Simulates an existing plugin whose backend record includes both the canonical redis
      // sub-record and the deprecated top-level aliases the backend maintains for compatibility.
      const record = {
        name: 'rate-limiting',
        enabled: true,
        config: {
          minute: 60,
          policy: 'redis',
          redis: {
            host: 'redis.example.com',
            port: 6379,
            username: 'rl-user',
            password: 'kept-secret',
            ssl: true,
          },
          // Deprecated aliases — the backend keeps these in sync with `redis.*` above.
          // Re-submitting them would let the backend re-fill `redis.password` from this stale value.
          redis_host: 'redis.example.com',
          redis_port: 6379,
          redis_username: 'rl-user',
          redis_password: 'kept-secret',
          redis_ssl: true,
        },
      }

      const { modelUpdatedSpy } = await mountForm({
        pluginName: 'rate-limiting',
        rawSchema: schemaRateLimiting,
        record,
        router,
      })

      {
        const data = await lastEmittedConfig(modelUpdatedSpy)
        expect(data.config).not.toHaveProperty('redis_host')
        expect(data.config).not.toHaveProperty('redis_port')
        expect(data.config).not.toHaveProperty('redis_username')
        expect(data.config).not.toHaveProperty('redis_password')
        expect(data.config).not.toHaveProperty('redis_ssl')
        expect(data.config.redis).toEqual({
          host: 'redis.example.com',
          port: 6379,
          username: 'rl-user',
          password: 'kept-secret',
          ssl: true,
        })
      }
    })

    it('opentelemetry — strips deprecated `endpoint` and `access_logs_endpoint` while preserving canonical', async () => {
      const record = {
        name: 'opentelemetry',
        enabled: true,
        config: {
          traces_endpoint: 'https://otel.example.com/v1/traces',
          logs_endpoint: 'https://otel.example.com/v1/logs',
          access_logs: {
            endpoint: 'https://otel.example.com/v1/logs',
          },
          // Deprecated aliases echoed back by the backend.
          endpoint: 'https://legacy.example.com/v1/traces',
          access_logs_endpoint: 'https://legacy.example.com/v1/logs',
        },
      }

      const { modelUpdatedSpy } = await mountForm({
        pluginName: 'opentelemetry',
        rawSchema: schemaOpentelemetry,
        record,
        router,
      })

      {
        const data = await lastEmittedConfig(modelUpdatedSpy)
        expect(data.config).not.toHaveProperty('endpoint')
        expect(data.config).not.toHaveProperty('access_logs_endpoint')
        expect(data.config.traces_endpoint).toBe('https://otel.example.com/v1/traces')
        expect(data.config.logs_endpoint).toBe('https://otel.example.com/v1/logs')
        expect(data.config.access_logs).toEqual({
          endpoint: 'https://otel.example.com/v1/logs',
        })
      }
    })

    it('leaves top-level (non-config) fields untouched even when config carries shorthand', async () => {
      const record = {
        name: 'opentelemetry',
        enabled: false,
        tags: ['team-a', 'observability'],
        protocols: ['http', 'https'],
        config: {
          traces_endpoint: 'https://otel.example.com/v1/traces',
          endpoint: 'https://legacy/v1/traces', // shorthand → dropped
        },
      }

      const { modelUpdatedSpy } = await mountForm({
        pluginName: 'opentelemetry',
        rawSchema: schemaOpentelemetry,
        record,
        router,
      })

      {
        const data = await lastEmittedConfig(modelUpdatedSpy)
        expect(data.enabled).toBe(false)
        expect(data.tags).toEqual(['team-a', 'observability'])
        expect(data.protocols).toEqual(['http', 'https'])
        expect(data.config).not.toHaveProperty('endpoint')
        expect(data.config.traces_endpoint).toBe('https://otel.example.com/v1/traces')
      }
    })

    it('deeply nested schema — strips shorthand at every depth, preserves every canonical leaf', async () => {
      // Synthetic schema (`nested-mixed`) puts shorthand_fields at:
      //   - top of config                         (`legacy_alias`)
      //   - inside outer.inner                    (`legacy_inner`)
      //   - inside outer.inner.deep               (`legacy_deep`)
      //   - inside each outer.inner.entries[]    (`legacy_alias`)
      //   - inside each targets[].auth            (`legacy_token`)
      const record = {
        name: 'nested-mixed',
        enabled: true,
        config: {
          // Shorthand at the top of config — must disappear.
          legacy_alias: 'should-not-be-submitted',

          // record → record → record → array (of records w/ shorthand)
          //         + record → record → record (deep leaf w/ shorthand sibling)
          //         + map field at deep nesting (arbitrary user keys, passes through)
          outer: {
            inner: {
              legacy_inner: 'drop-me',
              entries: [
                { key: 'k1', value: 'v1', legacy_alias: 'drop-element-1' },
                { key: 'k2', value: 'v2', legacy_alias: 'drop-element-2' },
              ],
              deep: {
                value: 'kept',
                legacy_deep: 'drop-me',
              },
              // Map keys happen to share names with shorthand aliases used elsewhere —
              // must NOT be filtered because user-defined map keys are opaque to the schema.
              metadata: {
                legacy_alias: 'user-supplied-keep',
                team: 'platform',
                version: 'v2',
              },
            },
          },

          // record → array (of records) → record → array (of primitives)
          // + shorthand inside the auth record (which itself lives inside an array element)
          targets: [
            {
              url: '/api1',
              auth: {
                header_name: 'X-Token',
                allowed_scopes: ['read', 'write'],
                headers: { 'x-trace-id': 'abc', 'x-team': 'platform' },
                legacy_token: 'drop-me',
              },
            },
            {
              url: '/api2',
              auth: {
                header_name: 'X-Other',
                allowed_scopes: ['read'],
                headers: { 'x-trace-id': 'xyz' },
                legacy_token: 'drop-me-too',
              },
            },
          ],

          // record → array (of records) → array (of records) — no shorthand here,
          // verifies the structure survives recursion intact.
          pipelines: [
            {
              id: 'p1',
              steps: [
                { name: 's1', kind: 'transform' },
                { name: 's2', kind: 'forward' },
              ],
            },
          ],

          // Array of primitives — must pass through unchanged (no elements.fields to walk).
          tags: ['team-a', 'observability', 'v2'],

          // Set of primitives — runtime value is a JSON array, must also pass through.
          protocols: ['http', 'https', 'grpc'],

          // Map of arrays — each map value is an array of records with shorthand.
          // Exercises the generalized map handler recursing into array values.
          region_backends: {
            'us-east': [
              { host: 'be1.example.com', port: 8080, legacy_addr: 'drop-1' },
              { host: 'be2.example.com', port: 8081, legacy_addr: 'drop-2' },
            ],
            'eu-west': [
              { host: 'be3.example.com', port: 9090, legacy_addr: 'drop-3' },
            ],
          },

          // Array of maps — each element is a map with record values containing shorthand.
          // Exercises the `elements.type === 'map'` branch.
          routing_rules: [
            {
              'route-a': { url: '/api1', priority: 1, legacy_endpoint: 'drop-a' },
              'route-b': { url: '/api2', priority: 2, legacy_endpoint: 'drop-b' },
            },
            {
              'route-c': { url: '/api3', priority: 3, legacy_endpoint: 'drop-c' },
            },
          ],

          // Map whose VALUES are records with their own shorthand_fields. Map KEYS are
          // user-defined and opaque (must be kept verbatim); each record VALUE is walked so
          // its deprecated alias (`endpoint`) is stripped while canonical fields survive.
          service_map: {
            'svc-a': { url: '/api', weight: 1, endpoint: 'legacy-a' },
            'svc-b': { url: '/api2', weight: 2, endpoint: 'legacy-b' },
          },
        },
      }

      const { modelUpdatedSpy } = await mountForm({
        pluginName: 'nested-mixed',
        rawSchema: schemaNestedMixed,
        record,
        router,
      })

      {
        const data = await lastEmittedConfig(modelUpdatedSpy)
        // Top-of-config shorthand dropped.
        expect(data.config).not.toHaveProperty('legacy_alias')

        // record → record → record path: shorthand at every level dropped, canonical kept.
        expect(data.config.outer.inner).not.toHaveProperty('legacy_inner')
        expect(data.config.outer.inner.deep).toEqual({ value: 'kept' })

        // Map at deep nesting passes through verbatim — including a key that *coincidentally*
        // matches a shorthand alias name (`legacy_alias`). User-defined map keys are opaque.
        expect(data.config.outer.inner.metadata).toEqual({
          legacy_alias: 'user-supplied-keep',
          team: 'platform',
          version: 'v2',
        })

        // Each array element keeps its canonical keys; per-element shorthand stripped.
        expect(data.config.outer.inner.entries).toEqual([
          { key: 'k1', value: 'v1' },
          { key: 'k2', value: 'v2' },
        ])

        // record → array (of records) → record: shorthand inside the inner record stripped,
        // primitive array + map inside it preserved.
        expect(data.config.targets).toEqual([
          {
            url: '/api1',
            auth: {
              header_name: 'X-Token',
              allowed_scopes: ['read', 'write'],
              headers: { 'x-trace-id': 'abc', 'x-team': 'platform' },
            },
          },
          {
            url: '/api2',
            auth: {
              header_name: 'X-Other',
              allowed_scopes: ['read'],
              headers: { 'x-trace-id': 'xyz' },
            },
          },
        ])

        // record → array → array — deeply nested arrays of records preserved end-to-end.
        expect(data.config.pipelines).toEqual([
          {
            id: 'p1',
            steps: [
              { name: 's1', kind: 'transform' },
              { name: 's2', kind: 'forward' },
            ],
          },
        ])

        // Array of primitives passes through unchanged.
        expect(data.config.tags).toEqual(['team-a', 'observability', 'v2'])

        // Set of primitives passes through unchanged.
        expect(data.config.protocols).toEqual(['http', 'https', 'grpc'])

        // Map of arrays: map keys preserved, shorthand inside each array-element record stripped.
        expect(data.config.region_backends).toEqual({
          'us-east': [
            { host: 'be1.example.com', port: 8080 },
            { host: 'be2.example.com', port: 8081 },
          ],
          'eu-west': [
            { host: 'be3.example.com', port: 9090 },
          ],
        })

        // Array of maps: map keys preserved, shorthand inside each record value stripped.
        expect(data.config.routing_rules).toEqual([
          {
            'route-a': { url: '/api1', priority: 1 },
            'route-b': { url: '/api2', priority: 2 },
          },
          {
            'route-c': { url: '/api3', priority: 3 },
          },
        ])

        // Map of records with shorthand inside each value: keys preserved verbatim,
        // each record value walked so `endpoint` (shorthand) is dropped, canonical kept.
        expect(data.config.service_map).toEqual({
          'svc-a': { url: '/api', weight: 1 },
          'svc-b': { url: '/api2', weight: 2 },
        })
      }
    })
  })
})

describe('<PluginEntityForm /> — config sets', () => {
  it('renders sets without one_of as arrays', async () => {
    const router = createRouter({
      routes: [{ path: '/', name: 'home', component: { template: '<div />' } }],
      history: createMemoryHistory(),
    })

    const { screen } = await mountForm({
      pluginName: 'my-custom-plugin',
      rawSchema: {
        fields: [
          {
            config: {
              type: 'record',
              fields: [
                { ports: { type: 'set', elements: { type: 'integer' } } },
                { names: { type: 'set', elements: { type: 'string' } } },
              ],
            },
          },
        ],
      },
      record: {},
      editing: false,
      router,
    })

    await expect.element(screen.getByTestId('ff-array-config.ports')).toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-array-config.names')).toBeInTheDocument()
  })
})
