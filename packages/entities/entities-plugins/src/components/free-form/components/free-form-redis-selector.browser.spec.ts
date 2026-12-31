import { Field, Form, FieldRenderer, FIELD_RENDERERS } from '@kong-ui-public/freeform'
import { describe, expect, it, vi } from 'vitest'
import { mockRequest, renderComponent } from '@test-utils/browser'
import type { Locator } from 'vitest/browser'
import type { FieldError, FormSchema, RenderRules, RevealResult } from '@kong-ui-public/freeform'
import { REDIS_PARTIAL_INFO } from '../const'
import { FORMS_CONFIG } from '../const'
import { defineComponent, h, ref } from 'vue'
import RedisSelector from './RedisSelector.vue'

const createDefaultRedisConfig = () => ({
  host: '0.0.0.0',
  port: 6379,
})

// Helper function to create simple Redis schema for testing
const createRedisSchema = (): FormSchema => {
  const defaultValue = createDefaultRedisConfig()
  return {
    type: 'record',
    supported_partials: { 'redis-ce': ['config.redis'] },
    fields: [{
      config: {
        type: 'record',
        required: true,
        fields: [{
          redis: {
            type: 'record',
            required: true,
            fields: [
              { host: { type: 'string', default: defaultValue.host } },
              { port: { type: 'number', default: defaultValue.port } },
            ],
          },
        }],
      },
    }],
  }
}

// Helper function to create schema with dependency for renderRules testing
const createRedisSchemaWithDependency = (): FormSchema => {
  const defaultValue = createDefaultRedisConfig()
  return {
    type: 'record',
    supported_partials: { 'redis-ce': ['config.redis'] },
    fields: [
      {
        config: {
          type: 'record',
          required: true,
          fields: [{
            enable_redis: {
              type: 'boolean',
              default: true,
            },
          }, {
            redis: {
              type: 'record',
              required: true,
              fields: [
                { host: { type: 'string', default: defaultValue.host } },
                { port: { type: 'number', default: defaultValue.port } },
              ],
            },
          }],
        },
      },
    ],
  }
}

// Helper function to create renderRules for dependency testing
const createRenderRules = (): RenderRules => ({
  dependencies: {
    'config.redis': ['config.enable_redis', true],
  },
})
// Helper function to create Konnect config for testing
const createKonnectConfig = () => ({
  app: 'konnect' as const,
  apiBaseUrl: '/us/kong-api',
  controlPlaneId: '123',
})

// Helper function to create Redis partial info
const createRedisPartialInfo = (isEditing = false) => ({
  isEditing,
  redisType: ref('redis-ce' as const),
  redisPath: ref('config.redis'),
})

type Screen = Awaited<ReturnType<typeof renderComponent>>

const verifyFieldVisibility = async (screen: Screen, {
  hiddenFields = [],
  visibleFields = [],
}: {
  hiddenFields?: string[]
  visibleFields?: string[]
}) => {
  for (const fieldName of hiddenFields) {
    const field = screen.getByTestId(`ff-config.redis.cloud_authentication.${fieldName}`).first()
    await expect.element(field).toBeInTheDocument()
    await expect.poll(() => (field.element() as HTMLElement).offsetParent).toBeNull()
  }

  for (const fieldName of visibleFields) {
    await expect.element(screen.getByTestId(`ff-config.redis.cloud_authentication.${fieldName}`).first()).toBeVisible()
  }
}

/** `partials` is a field of the plugin entity: the plugin form adds it to the schema (see `StandardLayout`) */
const withPartials = (schema: FormSchema): FormSchema => ({
  ...schema,
  fields: [
    ...schema.fields,
    {
      partials: {
        type: 'array',
        elements: { type: 'record', fields: [{ id: { type: 'string' } }, { name: { type: 'string' } }, { path: { type: 'string' } }] },
      },
    },
  ],
})

/** What the tests need from the form's exposed API */
type RevealingForm = {
  reveal: (path: string) => Promise<RevealResult | null>
  unmatchedErrors: FieldError[]
}

const getMockRedisConfigResponse = () => {
  const single = {
    id: 'redis-1',
    name: 'Test Redis Config',
    type: 'redis-ce',
    config: {
      host: '127.0.0.1',
      port: 6379,
    },
    created_at: 1697059200,
    updated_at: 1697059200,
  }
  return {
    list: {
      data: [single],
    },
    single,
  }
}

// Helper function to mount the form with RedisSelector
const mountForm = async (options?: {
  renderRules?: RenderRules
  isEditing?: boolean
  schema?: FormSchema
  data?: Record<string, any>
  errors?: FieldError[]
  borderless?: boolean
  stubs?: Record<string, any>
}) => {
  const schema = options?.schema ?? (options?.renderRules ? createRedisSchemaWithDependency() : createRedisSchema())
  const redisPartialInfo = createRedisPartialInfo(options?.isEditing ?? false)
  const onChange = vi.fn()
  let form: RevealingForm | undefined

  const screen = await renderComponent(() => h(Form, {
    schema,
    data: options?.data,
    errors: options?.errors,
    renderRules: options?.renderRules,
    onChange,
    ref: (instance: unknown) => {
      form = instance as RevealingForm
    },
  }, {
    [FIELD_RENDERERS]: () => h(FieldRenderer, { match: ({ path }: { path: string }) => path === 'config.redis' }, {
      default: () => h(RedisSelector, options?.borderless ? { borderless: true } : {}),
    }),
    // Like the plugin form, which renders `partials` only through RedisSelector
    ...(options?.errors && { default: () => h(Field, { name: 'config' }) }),
  }), {
    global: {
      stubs: options?.stubs,
      provide: {
        [REDIS_PARTIAL_INFO as symbol]: redisPartialInfo,
        [FORMS_CONFIG]: createKonnectConfig(),
      },
    },
  })

  return {
    screen,
    form: () => form!,
    /** The payload of the last `change` event */
    lastValue: (): Record<string, any> | undefined => onChange.mock.lastCall?.[0],
    onChange,
  }
}

/** Like Cypress' `.check()` / `.uncheck()`: click only when the box isn't in the wanted state yet */
const setChecked = async (checkbox: Locator, checked: boolean) => {
  await expect.element(checkbox).toBeInTheDocument()
  if ((checkbox.element() as HTMLInputElement).checked !== checked) {
    await checkbox.click()
  }
}

// Helper function to mock get redis config API
const mockGetRedisConfig = async () => {
  const { list, single } = getMockRedisConfigResponse()
  const getRedisConfigList = await mockRequest({
    method: 'get',
    url: '**/core-entities/partials?size=1000',
    body: list,
  })
  const getRedisConfig = await mockRequest({
    method: 'get',
    url: '**/core-entities/partials/redis-1',
    body: single,
  })
  return { getRedisConfigList, getRedisConfig }
}

const REDIS_1 = getMockRedisConfigResponse().single

/** Replace the contents of an input, like `.clear()` then `.type(value)` */
const replaceValue = async (input: Locator, value: string) => {
  await input.clear()
  await input.fill(value)
}

describe('RedisSelector', () => {
  describe('Create Mode', () => {
    describe('Basic Rendering Test', () => {
      it('Renders Redis Config Card', async () => {
        await mockGetRedisConfig()
        const { screen } = await mountForm()

        await expect.element(screen.getByTestId('redis-config-card')).toBeInTheDocument()

        const shared = screen.getByTestId('shared-redis-config-radio')
        await expect.element(shared).toBeInTheDocument()
        await expect.element(shared).toBeVisible()
        await expect.element(shared).toHaveAttribute('checked')

        const dedicated = screen.getByTestId('dedicated-redis-config-radio')
        await expect.element(dedicated).toBeInTheDocument()
        await expect.element(dedicated).toBeVisible()
        await expect.element(dedicated).not.toHaveAttribute('checked')
      })
    })

    describe('Shared Mode Functionality', () => {
      it('Choose partial config and update partials field', async () => {
        const { getRedisConfigList, getRedisConfig } = await mockGetRedisConfig()
        const { screen, onChange, lastValue } = await mountForm()

        // Wait for API call to complete
        await expect.poll(() => getRedisConfigList.length).toBeGreaterThanOrEqual(1)

        // In Shared mode, select config 'redis-1'
        await screen.getByTestId('redis-config-select-trigger').click()
        await screen.getByTestId('select-item-redis-1').click()

        // Wait for get config detail API
        await expect.poll(() => getRedisConfig.length).toBeGreaterThanOrEqual(1)

        // Verify onChange is called and partials field is updated
        await expect.poll(() => onChange).toHaveBeenCalled()
        await expect.poll(() => lastValue()).toHaveProperty('partials')
        await expect.poll(() => lastValue()?.partials).toEqual([{ id: REDIS_1.id }])
        await expect.poll(() => lastValue()?.config?.redis).toBeUndefined()

        // Verify RedisConfigCard displays config details
        await expect.element(screen.getByCss('.partial-config-card')).toBeInTheDocument()
      })

      it('hides the previous config card when the next partial cannot be loaded', async () => {
        const REDIS_2 = { ...REDIS_1, id: 'redis-2', name: 'New Redis Config' }
        await mockRequest({ method: 'get', url: '**/core-entities/partials?size=1000', body: { data: [REDIS_1, REDIS_2] } })
        await mockRequest({ method: 'get', url: '**/core-entities/partials/redis-1', body: REDIS_1 })
        // A partial created a moment ago can still answer 404
        await mockRequest({ method: 'get', url: '**/core-entities/partials/redis-2', status: 404, body: { message: 'Not found' } })
        const { screen, lastValue } = await mountForm()

        await screen.getByTestId('redis-config-select-trigger').click()
        await screen.getByTestId('select-item-redis-1').click()
        await expect.element(screen.getByCss('.partial-config-card')).toBeInTheDocument()

        await screen.getByTestId('redis-config-select-trigger').click()
        await screen.getByTestId('select-item-redis-2').click()
        await expect.poll(() => lastValue()?.partials).toEqual([{ id: REDIS_2.id }])
        await expect.element(screen.getByCss('.partial-config-card')).not.toBeInTheDocument()
      })
    })

    describe('Out-of-order partial responses', () => {
      const partialA = { id: 'redis-a', name: 'Redis A', type: 'redis-ce', config: { host: 'host-a.example.com', port: 6379 } }
      const partialB = { id: 'redis-b', name: 'Redis B', type: 'redis-ce', config: { host: 'host-b.example.com', port: 6379 } }

      const mockPartials = async (delays: { a: number, b: number }) => {
        await mockRequest({ method: 'get', url: '**/core-entities/partials?size=1000', body: { data: [partialA, partialB] } })
        const getA = await mockRequest({ method: 'get', url: '**/core-entities/partials/redis-a', body: partialA, delay: delays.a })
        const getB = await mockRequest({ method: 'get', url: '**/core-entities/partials/redis-b', body: partialB, delay: delays.b })
        return { getA, getB }
      }

      const select = async (screen: Screen, id: string) => {
        await screen.getByTestId('redis-config-select-trigger').click()
        await screen.getByTestId(`select-item-${id}`).click()
      }

      it('shows the card of the latest selection when an earlier response arrives last', async () => {
        const { getA, getB } = await mockPartials({ a: 800, b: 50 })
        const { screen, lastValue } = await mountForm()

        await select(screen, 'redis-a')
        await select(screen, 'redis-b')

        await expect.poll(() => getA.length).toBeGreaterThanOrEqual(1)
        await expect.poll(() => getB.length).toBeGreaterThanOrEqual(1)
        await expect.element(screen.getByCss('.partial-config-card')).toHaveTextContent('host-b.example.com')

        // Let A's slow response arrive, it must not replace B's card
        await new Promise(resolve => setTimeout(resolve, 1000))
        await expect.element(screen.getByCss('.partial-config-card')).toHaveTextContent('host-b.example.com')
        await expect.element(screen.getByCss('.partial-config-card')).not.toHaveTextContent('host-a.example.com')
        expect(lastValue()?.partials).toEqual([{ id: 'redis-b' }])
      })

      it('does not show a card for a response that arrives after the selection was cleared', async () => {
        const { getA } = await mockPartials({ a: 600, b: 50 })
        // The real select can't be cleared from the UI, so stub it with buttons that emit the selection
        const SelectorStub = defineComponent({
          emits: ['update:modelValue'],
          setup: (_, { emit }) => () => h('div', [
            h('button', { type: 'button', 'data-testid': 'pick-a', onClick: () => emit('update:modelValue', 'redis-a') }),
            h('button', { type: 'button', 'data-testid': 'clear', onClick: () => emit('update:modelValue', undefined) }),
          ]),
        })
        const { screen, lastValue } = await mountForm({ stubs: { RedisConfigurationSelector: SelectorStub } })

        await screen.getByTestId('pick-a').click()
        await expect.poll(() => getA.length).toBeGreaterThanOrEqual(1)
        await screen.getByTestId('clear').click()
        await expect.poll(() => lastValue()?.partials ?? []).toEqual([])

        await new Promise(resolve => setTimeout(resolve, 1000))
        await expect.element(screen.getByCss('.partial-config-card')).not.toBeInTheDocument()
      })

      it('does not keep the previous card while the next partial loads or if it fails to load', async () => {
        await mockRequest({ method: 'get', url: '**/core-entities/partials?size=1000', body: { data: [partialA, partialB] } })
        await mockRequest({ method: 'get', url: '**/core-entities/partials/redis-a', body: partialA })
        await mockRequest({ method: 'get', url: '**/core-entities/partials/redis-b', status: 500, body: { message: 'boom' }, delay: 1500 })
        const { screen } = await mountForm()

        await select(screen, 'redis-a')
        await expect.element(screen.getByCss('.partial-config-card')).toHaveTextContent('host-a.example.com')

        await select(screen, 'redis-b')
        // B still loads here: the card must be gone before its 500 arrives
        await expect.element(screen.getByCss('.partial-config-card'), { timeout: 500 }).not.toBeInTheDocument()

        await new Promise(resolve => setTimeout(resolve, 1600))
        await expect.element(screen.getByCss('.partial-config-card')).not.toBeInTheDocument()
      })
    })

    describe('Dedicated Mode Functionality', () => {
      it('Fill in dedicated config and update config field', async () => {
        await mockGetRedisConfig()
        const { screen, onChange, lastValue } = await mountForm()

        await screen.getByTestId('dedicated-redis-config-radio').click()

        await replaceValue(screen.getByTestId('ff-config.redis.port'), '1234')

        // Verify onChange is called and config.redis is updated
        await expect.poll(() => onChange).toHaveBeenCalled()
        await expect.poll(() => lastValue()?.config?.redis.port).toBe(1234)
      })
    })

    describe('Switching Modes', () => {
      it('Switches from Shared to Dedicated mode', async () => {
        const { getRedisConfigList } = await mockGetRedisConfig()
        const { screen, onChange, lastValue } = await mountForm()

        // Wait for API call to complete
        await expect.poll(() => getRedisConfigList.length).toBeGreaterThanOrEqual(1)

        // Choose partial config first
        await screen.getByTestId('redis-config-select-trigger').click()
        await screen.getByTestId('select-item-redis-1').click()

        // Switch to Dedicated mode
        await screen.getByTestId('dedicated-redis-config-radio').click()

        // Verify onChange is called and config.redis is updated
        await expect.poll(() => onChange).toHaveBeenCalled()
        await expect.poll(() => lastValue()?.config?.redis).toStrictEqual(createDefaultRedisConfig())
      })

      it('Switches from Dedicated to Shared mode', async () => {
        const { getRedisConfigList } = await mockGetRedisConfig()
        const { screen, lastValue } = await mountForm()

        // Wait for API call to complete
        await expect.poll(() => getRedisConfigList.length).toBeGreaterThanOrEqual(1)

        // Switch to Dedicated mode first
        await screen.getByTestId('dedicated-redis-config-radio').click()

        // Fill in host and port
        await replaceValue(screen.getByTestId('ff-config.redis.host'), 'localhost')
        await replaceValue(screen.getByTestId('ff-config.redis.port'), '6379')

        // Verify form data
        await expect.poll(() => lastValue()?.config?.redis).toStrictEqual({ host: 'localhost', port: 6379 })
        await expect.poll(() => lastValue()?.partials).toBeUndefined()

        // Switch to Shared mode
        await screen.getByTestId('shared-redis-config-radio').click()
        await screen.getByTestId('redis-config-select-trigger').click()
        await screen.getByTestId('select-item-redis-1').click()

        await expect.poll(() => lastValue()?.partials).toEqual([{ id: REDIS_1.id }])
        await expect.poll(() => lastValue()?.config?.redis).toBeUndefined()

        // Switch back to Dedicated mode
        await screen.getByTestId('dedicated-redis-config-radio').click()

        // Verify form data is restored
        await expect.poll(() => lastValue()?.config?.redis).toStrictEqual({ host: 'localhost', port: 6379 })
        await expect.poll(() => lastValue()?.partials).toBeUndefined()

        // Verify field values are still displayed
        await expect.element(screen.getByTestId('ff-config.redis.host')).toHaveValue('localhost')
        // A number input: `toHaveValue` would compare a number, the DOM `value` is the string
        await expect.poll(() => (screen.getByTestId('ff-config.redis.port').element() as HTMLInputElement).value).toBe('6379')
      })
    })

    describe('RenderRules Dependency Handling', () => {
      it('Clears partials when field is hidden in Shared mode', async () => {
        const { getRedisConfigList, getRedisConfig } = await mockGetRedisConfig()
        const { screen, lastValue } = await mountForm({ renderRules: createRenderRules() })

        // Wait for API call to complete
        await expect.poll(() => getRedisConfigList.length).toBeGreaterThanOrEqual(1)

        // Set enable_redis to true, redis field is visible
        await setChecked(screen.getByTestId('ff-config.enable_redis'), true)

        // In Shared mode, select config 'redis-1'
        await screen.getByTestId('redis-config-select-trigger').click()
        await screen.getByTestId('select-item-redis-1').click()

        // Wait for get config detail API
        await expect.poll(() => getRedisConfig.length).toBeGreaterThanOrEqual(1)

        // Verify partials is set
        await expect.poll(() => lastValue()?.partials).toEqual([{ id: REDIS_1.id }])

        // Set enable_redis to false, trigger redis field to hide
        await setChecked(screen.getByTestId('ff-config.enable_redis'), false)

        // Verify partials is cleared to undefined (create mode)
        await expect.poll(() => lastValue()?.partials).toBeUndefined()
      })

      it('Restores partials when field is shown again in Shared mode', async () => {
        const { getRedisConfigList, getRedisConfig } = await mockGetRedisConfig()
        const { screen, lastValue } = await mountForm({ renderRules: createRenderRules() })

        // Wait for API call to complete
        await expect.poll(() => getRedisConfigList.length).toBeGreaterThanOrEqual(1)

        // Set enable_redis to true, redis field is visible
        await setChecked(screen.getByTestId('ff-config.enable_redis'), true)

        // In Shared mode, select config 'redis-1'
        await screen.getByTestId('redis-config-select-trigger').click()
        await screen.getByTestId('select-item-redis-1').click()

        // Wait for get config detail API
        await expect.poll(() => getRedisConfig.length).toBeGreaterThanOrEqual(1)

        // Verify partials is set
        await expect.poll(() => lastValue()?.partials).toEqual([{ id: REDIS_1.id }])

        // Set enable_redis to false, trigger redis field to hide
        await setChecked(screen.getByTestId('ff-config.enable_redis'), false)

        // Verify partials is cleared
        await expect.poll(() => lastValue()?.partials).toBeUndefined()

        // Redis should be default values, because it is required field
        await expect.poll(() => lastValue()?.config?.redis).toStrictEqual(createDefaultRedisConfig())

        // Set enable_redis to true again, field is shown again
        await setChecked(screen.getByTestId('ff-config.enable_redis'), true)

        // Verify partials is restored
        await expect.poll(() => lastValue()?.partials).toEqual([{ id: REDIS_1.id }])
        await expect.poll(() => lastValue()?.config?.redis).toBeUndefined()
      })

      it('Hides redis field when dependency condition is not met in Dedicated mode', async () => {
        const { getRedisConfigList } = await mockGetRedisConfig()
        const { screen, lastValue } = await mountForm({ renderRules: createRenderRules() })

        // Wait for API call to complete
        await expect.poll(() => getRedisConfigList.length).toBeGreaterThanOrEqual(1)

        // Switch to Dedicated mode
        await screen.getByTestId('dedicated-redis-config-radio').click()

        // Set enable_redis to true
        await setChecked(screen.getByTestId('ff-config.enable_redis'), true)

        // Fill in host and port
        await replaceValue(screen.getByTestId('ff-config.redis.host'), 'localhost')
        await replaceValue(screen.getByTestId('ff-config.redis.port'), '6379')

        // Verify form data
        await expect.poll(() => lastValue()?.config?.redis).toStrictEqual({ host: 'localhost', port: 6379 })

        // Set enable_redis to false
        await setChecked(screen.getByTestId('ff-config.enable_redis'), false)

        // Verify redis value is reset to default (create mode)
        await expect.poll(() => lastValue()?.config?.redis).toStrictEqual(createDefaultRedisConfig())
      })

      it('Restores redis values when field is shown again in Dedicated mode', async () => {
        const { getRedisConfigList } = await mockGetRedisConfig()
        const { screen, lastValue } = await mountForm({ renderRules: createRenderRules() })

        // Wait for API call to complete
        await expect.poll(() => getRedisConfigList.length).toBeGreaterThanOrEqual(1)

        // Switch to Dedicated mode
        await screen.getByTestId('dedicated-redis-config-radio').click()

        // Set enable_redis to true
        await setChecked(screen.getByTestId('ff-config.enable_redis'), true)

        // Fill in host and port
        await replaceValue(screen.getByTestId('ff-config.redis.host'), 'localhost')
        await replaceValue(screen.getByTestId('ff-config.redis.port'), '6379')

        // Verify form data
        await expect.poll(() => lastValue()?.config?.redis).toStrictEqual({ host: 'localhost', port: 6379 })

        // Set enable_redis to false
        await setChecked(screen.getByTestId('ff-config.enable_redis'), false)

        // Verify redis value is reset to default
        await expect.poll(() => lastValue()?.config?.redis).toStrictEqual(createDefaultRedisConfig())

        // Set enable_redis to true again, field is shown again
        await setChecked(screen.getByTestId('ff-config.enable_redis'), true)

        // Verify redis values are restored (component caches the state)
        await expect.poll(() => lastValue()?.config?.redis).toStrictEqual({ host: 'localhost', port: 6379 })

        // Verify field values are still displayed
        await expect.element(screen.getByTestId('ff-config.redis.host')).toHaveValue('localhost')
        // A number input: `toHaveValue` would compare a number, the DOM `value` is the string
        await expect.poll(() => (screen.getByTestId('ff-config.redis.port').element() as HTMLInputElement).value).toBe('6379')
      })
    })

    describe('Auth Provider Dependency Handling', () => {
      it('Handles visibility of fields based on auth provider selection', async () => {
        const schema: FormSchema = {
          type: 'record',
          supported_partials: { 'redis-ce': ['config.redis'] },
          fields: [{
            config: {
              type: 'record',
              required: true,
              fields: [{
                redis: {
                  type: 'record',
                  required: true,
                  fields: [
                    {
                      cloud_authentication: {
                        required: true, // make it required to expand the fields by default
                        type: 'record',
                        fields: [
                          { auth_provider: { type: 'string', one_of: ['aws', 'gcp', 'azure'] } },
                          { aws_cache_name: { type: 'string' } },
                          { aws_region: { type: 'string' } },
                          { aws_is_serverless: { type: 'boolean', default: true } },
                          { aws_access_key_id: { type: 'string' } },
                          { aws_secret_access_key: { type: 'string' } },
                          { aws_assume_role_arn: { type: 'string' } },
                          { aws_role_session_name: { type: 'string' } },
                          { gcp_service_account_json: { type: 'string' } },
                          { azure_client_id: { type: 'string' } },
                          { azure_client_secret: { type: 'string' } },
                          { azure_tenant_id: { type: 'string' } },
                        ],
                      },
                    }],
                },
              }],
            },
          }],
        }

        const { screen } = await mountForm({ schema })

        // Select Dedicated mode
        await screen.getByTestId('dedicated-redis-config-radio').click()

        // All other fields are hidden by default
        await verifyFieldVisibility(screen, {
          hiddenFields: [
            'aws_cache_name',
            'aws_region',
            'aws_is_serverless',
            'aws_access_key_id',
            'aws_secret_access_key',
            'aws_assume_role_arn',
            'aws_role_session_name',
            'gcp_service_account_json',
            'azure_client_id',
            'azure_client_secret',
            'azure_tenant_id',
          ],
        })

        // Select AWS auth provider
        await screen.getByTestId('ff-config.redis.cloud_authentication.auth_provider').click()
        await screen.getByTestId('select-item-aws').click()

        await verifyFieldVisibility(screen, {
          visibleFields: [
            'aws_cache_name',
            'aws_region',
            'aws_is_serverless',
            'aws_access_key_id',
            'aws_secret_access_key',
            'aws_assume_role_arn',
            'aws_role_session_name',
          ],
          hiddenFields: [
            'gcp_service_account_json',
            'azure_client_id',
            'azure_client_secret',
            'azure_tenant_id',
          ],
        })

        // Select GCP auth provider
        await screen.getByTestId('ff-config.redis.cloud_authentication.auth_provider').click()
        await screen.getByTestId('select-item-gcp').click()

        await verifyFieldVisibility(screen, {
          visibleFields: [
            'gcp_service_account_json',
          ],
          hiddenFields: [
            'aws_cache_name',
            'aws_region',
            'aws_is_serverless',
            'aws_access_key_id',
            'aws_secret_access_key',
            'aws_assume_role_arn',
            'aws_role_session_name',
            'azure_client_id',
            'azure_client_secret',
            'azure_tenant_id',
          ],
        })

        // Select Azure auth provider
        await screen.getByTestId('ff-config.redis.cloud_authentication.auth_provider').click()
        await screen.getByTestId('select-item-azure').click()

        await verifyFieldVisibility(screen, {
          visibleFields: [
            'azure_client_id',
            'azure_client_secret',
            'azure_tenant_id',
          ],
          hiddenFields: [
            'gcp_service_account_json',
            'aws_cache_name',
            'aws_region',
            'aws_is_serverless',
            'aws_access_key_id',
            'aws_secret_access_key',
            'aws_assume_role_arn',
            'aws_role_session_name',
          ],
        })
      })
    })
  })

  describe('Edit Mode', () => {
    describe('RenderRules Dependency Handling', () => {
      it('Clears partials with null when field is hidden in Shared mode (edit mode)', async () => {
        const { getRedisConfigList } = await mockGetRedisConfig()
        const { screen, lastValue } = await mountForm({ renderRules: createRenderRules(), isEditing: true })

        // Wait for API call to complete
        await expect.poll(() => getRedisConfigList.length).toBeGreaterThanOrEqual(1)

        await screen.getByTestId('shared-redis-config-radio').click()

        // Set enable_redis to true, redis field is visible
        await setChecked(screen.getByTestId('ff-config.enable_redis'), true)

        // In Shared mode, select config 'redis-1'
        await screen.getByTestId('redis-config-select-trigger').click()
        await screen.getByTestId('select-item-redis-1').click()

        // Verify partials is set
        await expect.poll(() => lastValue()?.partials).toEqual([{ id: REDIS_1.id }])

        // Set enable_redis to false, trigger field to hide
        await setChecked(screen.getByTestId('ff-config.enable_redis'), false)

        // Verify partials is cleared to null (edit mode, not undefined)
        await expect.poll(() => lastValue()?.partials).toBeNull()
      })
    })
  })

  describe('Field errors', () => {
    const partialNotFound = 'partial with ID "redis-1" not found'

    it('shows an error on the partial on the partial selector', async () => {
      const { getRedisConfig } = await mockGetRedisConfig()
      const { screen, form } = await mountForm({
        isEditing: true,
        schema: withPartials(createRedisSchema()),
        data: { config: { redis: null }, partials: [{ id: 'redis-1' }] },
        errors: [{ path: 'partials.0.id', message: partialNotFound }],
      })
      await expect.poll(() => getRedisConfig.length).toBeGreaterThanOrEqual(1)

      await expect.element(screen.getByTestId('redis-config-select')).toHaveTextContent(partialNotFound)
      await expect.poll(() => form().unmatchedErrors).toHaveLength(0)
      expect(await form().reveal('partials.0.id')).toEqual({ path: 'partials', exact: false })
    })

    it('lands a reveal of a dedicated field on the card in shared mode, keeping the data', async () => {
      const { getRedisConfigList } = await mockGetRedisConfig()
      const { screen, form } = await mountForm({
        schema: withPartials(createRedisSchema()),
        errors: [{ path: 'config.redis.host', message: 'required field missing' }],
      })
      await expect.poll(() => getRedisConfigList.length).toBeGreaterThanOrEqual(1)
      await expect.element(screen.getByTestId('shared-redis-config-radio')).toHaveAttribute('checked')

      // Switching to dedicated mode would change the data (`partials`, `config.redis`),
      // and a reveal only changes the view: it stops at the card, where the user picks the mode
      expect(await form().reveal('config.redis.host')).toEqual({ path: 'config.redis', exact: false })
      await expect.element(screen.getByTestId('shared-redis-config-radio')).toHaveAttribute('checked')
      await expect.element(screen.getByTestId('ff-config.redis.host')).not.toBeInTheDocument()
    })

    it('shows the errors of the Redis record itself in the borderless variant', async () => {
      const { getRedisConfigList } = await mockGetRedisConfig()
      const { screen } = await mountForm({
        borderless: true,
        schema: withPartials(createRedisSchema()),
        errors: [{ path: 'config.redis', message: 'redis is invalid' }],
      })
      await expect.poll(() => getRedisConfigList.length).toBeGreaterThanOrEqual(1)

      const recordErrors = screen.getByTestId('redis-config-card').getByCss('[data-testid="ff-field-errors-config.redis"]:visible')
      await expect.poll(() => recordErrors.elements()).toHaveLength(1)
      await expect.element(recordErrors).toHaveTextContent(/^redis is invalid$/)
      await screen.getByTestId('dedicated-redis-config-radio').click()
      await expect.poll(() => recordErrors.elements()).toHaveLength(1)
      await expect.element(recordErrors).toHaveTextContent(/^redis is invalid$/)
    })

    it('shows the errors of the Redis record itself once', async () => {
      const { getRedisConfigList } = await mockGetRedisConfig()
      const { screen } = await mountForm({
        schema: withPartials(createRedisSchema()),
        errors: [{ path: 'config.redis', message: 'redis is invalid' }],
      })
      await expect.poll(() => getRedisConfigList.length).toBeGreaterThanOrEqual(1)

      const recordErrors = screen.getByTestId('redis-config-card').getByCss('[data-testid="ff-field-errors-config.redis"]:visible')
      await expect.poll(() => recordErrors.elements()).toHaveLength(1)
      await screen.getByTestId('dedicated-redis-config-radio').click()
      await expect.poll(() => recordErrors.elements()).toHaveLength(1)
    })
  })
})
