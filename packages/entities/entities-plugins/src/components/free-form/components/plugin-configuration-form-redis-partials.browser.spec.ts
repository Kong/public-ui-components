import { ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { closest, mockRequest, renderComponent } from '@test-utils/browser'
import type { Locator } from 'vitest/browser'
import type { FormSchema, RenderRules, UnionFieldSchema } from '@kong-ui-public/freeform'
import PluginConfigurationForm from './PluginConfigurationForm.vue'
import { FORMS_CONFIG, REDIS_PARTIAL_INFO } from '../const'
import { getRedisPartialPaths } from '../redis-partials'

/**
 * A plugin with several Redis partial paths, like basic-auth: brute force protection links
 * a `redis-ce` partial, the principals cache a `redis-ee` one. Each path gets its own selector,
 * which links its partial with its path and leaves the partial of the other path alone.
 */

const BRUTE_FORCE_REDIS = 'config.brute_force_protection.redis'
const PRINCIPALS_CACHE_REDIS = 'config.principals_cache.redis'

const supportedPartials = {
  'redis-ce': [BRUTE_FORCE_REDIS],
  'redis-ee': [PRINCIPALS_CACHE_REDIS],
}

const redisRecord = (): UnionFieldSchema => ({
  type: 'record',
  required: true,
  fields: [
    { host: { type: 'string', default: '127.0.0.1' } },
    { port: { type: 'integer', default: 6379 } },
  ],
})

const schema: FormSchema = {
  type: 'record',
  supported_partials: supportedPartials,
  fields: [
    {
      config: {
        type: 'record',
        required: true,
        fields: [
          {
            brute_force_protection: {
              type: 'record',
              required: true,
              fields: [
                { strategy: { type: 'string', one_of: ['off', 'redis'], default: 'redis', required: true } },
                { redis: redisRecord() },
              ],
            },
          },
          {
            principals_cache: {
              type: 'record',
              required: true,
              fields: [{ redis: redisRecord() }],
            },
          },
        ],
      },
    },
    {
      partials: {
        type: 'array',
        elements: { type: 'record', fields: [{ id: { type: 'string' } }, { name: { type: 'string' } }, { path: { type: 'string' } }] },
      },
    },
  ],
}

const renderRules: RenderRules = {
  dependencies: {
    [BRUTE_FORCE_REDIS]: ['config.brute_force_protection.strategy', 'redis'],
  },
}

const cePartial = { id: 'redis-ce-1', name: 'Shared CE Redis', type: 'redis-ce', config: { host: '10.0.0.1', port: 6379 } }
const eePartial = { id: 'redis-ee-1', name: 'Shared EE Redis', type: 'redis-ee', config: { host: '10.0.0.2', port: 6379 } }

const mockPartials = async () => {
  const getPartials = await mockRequest({ method: 'get', url: '**/partials?size=1000', body: { data: [cePartial, eePartial] } })
  const getCePartial = await mockRequest({ method: 'get', url: `**/partials/${cePartial.id}`, body: cePartial })
  const getEePartial = await mockRequest({ method: 'get', url: `**/partials/${eePartial.id}`, body: eePartial })
  return { getPartials, getCePartial, getEePartial }
}

const mountForm = async ({ isEditing = false, model = {} }: { isEditing?: boolean, model?: Record<string, any> } = {}) => {
  const redisPartials = getRedisPartialPaths(supportedPartials)
  const onFormChange = vi.fn()

  const screen = await renderComponent(PluginConfigurationForm as any, {
    props: {
      schema,
      model,
      pluginName: 'basic-auth',
      renderRules,
      onFormChange,
    },
    global: {
      provide: {
        [REDIS_PARTIAL_INFO as symbol]: {
          redisType: ref(redisPartials[0].type),
          redisPath: ref(redisPartials[0].path),
          redisPartials: ref(redisPartials),
          isEditing,
        },
        [FORMS_CONFIG]: { app: 'kongManager', workspace: 'default', apiBaseUrl: '/kong-manager' },
      },
    },
  })

  /** The Redis card of the record at `path` */
  const redisCard = (path: string): Promise<Locator> => closest(
    screen.getByTestId(`ff-object-header-${path}`).first(),
    '[data-testid="redis-config-card"]',
  )

  const selectPartial = async (path: string, id: string) => {
    await (await redisCard(path)).getByTestId('redis-config-select-trigger').click()
    await screen.getByTestId(`select-item-${id}`).click()
  }

  /** The payload of the last `form-change` event */
  const lastValue = (): Record<string, any> | undefined => onFormChange.mock.lastCall?.[0]

  return { screen, redisCard, selectPartial, lastValue }
}

describe('PluginConfigurationForm with several Redis partial paths', () => {
  it('renders a partial selector at each path', async () => {
    await mockPartials()
    const { screen, redisCard } = await mountForm()

    await expect.poll(() => screen.getByTestId('redis-config-card').elements()).toHaveLength(2)
    await expect.element((await redisCard(BRUTE_FORCE_REDIS)).getByTestId('shared-redis-config-radio')).toHaveAttribute('checked')
    await expect.element((await redisCard(PRINCIPALS_CACHE_REDIS)).getByTestId('shared-redis-config-radio')).toHaveAttribute('checked')
  })

  it('lists the partials of the type of each path', async () => {
    const { getPartials } = await mockPartials()
    const { redisCard } = await mountForm()
    await expect.poll(() => getPartials.length).toBeGreaterThanOrEqual(1)

    await (await redisCard(BRUTE_FORCE_REDIS)).getByTestId('redis-config-select-trigger').click()
    await expect.element((await redisCard(BRUTE_FORCE_REDIS)).getByTestId(`select-item-${cePartial.id}`)).toBeVisible()
    await expect.element((await redisCard(BRUTE_FORCE_REDIS)).getByTestId(`select-item-${eePartial.id}`)).not.toBeInTheDocument()
    await (await redisCard(BRUTE_FORCE_REDIS)).getByTestId('redis-config-select-trigger').click()

    await (await redisCard(PRINCIPALS_CACHE_REDIS)).getByTestId('redis-config-select-trigger').click()
    await expect.element((await redisCard(PRINCIPALS_CACHE_REDIS)).getByTestId(`select-item-${eePartial.id}`)).toBeVisible()
    await expect.element((await redisCard(PRINCIPALS_CACHE_REDIS)).getByTestId(`select-item-${cePartial.id}`)).not.toBeInTheDocument()
  })

  it('links a partial at each path with its path', async () => {
    const { getPartials } = await mockPartials()
    const { selectPartial, lastValue } = await mountForm()
    await expect.poll(() => getPartials.length).toBeGreaterThanOrEqual(1)

    await selectPartial(BRUTE_FORCE_REDIS, cePartial.id)
    await expect.poll(() => lastValue()?.partials).toStrictEqual([{ id: cePartial.id, path: BRUTE_FORCE_REDIS }])

    await selectPartial(PRINCIPALS_CACHE_REDIS, eePartial.id)
    await expect.poll(() => lastValue()?.partials).toStrictEqual([
      { id: cePartial.id, path: BRUTE_FORCE_REDIS },
      { id: eePartial.id, path: PRINCIPALS_CACHE_REDIS },
    ])
    await expect.poll(() => lastValue()?.config.brute_force_protection.redis).toBeUndefined()
    await expect.poll(() => lastValue()?.config.principals_cache.redis).toBeUndefined()
  })

  it('switches one path to a dedicated configuration, keeping the partial of the other', async () => {
    const { getPartials } = await mockPartials()
    const { redisCard, selectPartial, lastValue } = await mountForm()
    await expect.poll(() => getPartials.length).toBeGreaterThanOrEqual(1)

    await selectPartial(BRUTE_FORCE_REDIS, cePartial.id)
    await selectPartial(PRINCIPALS_CACHE_REDIS, eePartial.id)

    await (await redisCard(PRINCIPALS_CACHE_REDIS)).getByTestId('dedicated-redis-config-radio').click()
    await expect.poll(() => lastValue()?.partials).toStrictEqual([{ id: cePartial.id, path: BRUTE_FORCE_REDIS }])
    await expect.poll(() => lastValue()?.config.principals_cache.redis).toStrictEqual({ host: '127.0.0.1', port: 6379 })

    // Back to the shared configuration: the partial is linked again
    await (await redisCard(PRINCIPALS_CACHE_REDIS)).getByTestId('shared-redis-config-radio').click()
    await expect.poll(() => lastValue()?.partials).toStrictEqual([
      { id: cePartial.id, path: BRUTE_FORCE_REDIS },
      { id: eePartial.id, path: PRINCIPALS_CACHE_REDIS },
    ])
  })

  it('unlinks only the partial of a hidden path', async () => {
    const { getPartials } = await mockPartials()
    const { screen, selectPartial, lastValue } = await mountForm()
    await expect.poll(() => getPartials.length).toBeGreaterThanOrEqual(1)

    await selectPartial(BRUTE_FORCE_REDIS, cePartial.id)
    await selectPartial(PRINCIPALS_CACHE_REDIS, eePartial.id)

    // Brute force protection no longer uses Redis
    await screen.getByTestId('ff-config.brute_force_protection.strategy').click()
    await screen.getByTestId('select-item-off').click()
    await expect.poll(() => lastValue()?.partials).toStrictEqual([{ id: eePartial.id, path: PRINCIPALS_CACHE_REDIS }])

    // It uses Redis again: its partial is linked again
    await screen.getByTestId('ff-config.brute_force_protection.strategy').click()
    await screen.getByTestId('select-item-redis').click()
    await expect.poll(() => lastValue()?.partials).toStrictEqual([
      { id: eePartial.id, path: PRINCIPALS_CACHE_REDIS },
      { id: cePartial.id, path: BRUTE_FORCE_REDIS },
    ])
  })

  it('shows the partial linked at each path when editing', async () => {
    const { getEePartial } = await mockPartials()
    const { screen, redisCard, lastValue } = await mountForm({
      isEditing: true,
      model: {
        config: { brute_force_protection: { strategy: 'redis', redis: { host: '192.168.0.1', port: 6380 } }, principals_cache: { redis: null } },
        partials: [{ id: eePartial.id, name: eePartial.name, path: PRINCIPALS_CACHE_REDIS }],
      },
    })
    await expect.poll(() => getEePartial.length).toBeGreaterThanOrEqual(1)

    await expect.element((await redisCard(PRINCIPALS_CACHE_REDIS)).getByTestId('shared-redis-config-radio')).toHaveAttribute('checked')
    await expect.element((await redisCard(PRINCIPALS_CACHE_REDIS)).getByCss('.partial-config-card')).toBeInTheDocument()
    await expect.element((await redisCard(BRUTE_FORCE_REDIS)).getByTestId('dedicated-redis-config-radio')).toHaveAttribute('checked')
    await expect.element(screen.getByTestId(`ff-${BRUTE_FORCE_REDIS}.host`)).toHaveValue('192.168.0.1')

    // Unlinking the partial of the only linked path unlinks every partial of the plugin
    await (await redisCard(PRINCIPALS_CACHE_REDIS)).getByTestId('dedicated-redis-config-radio').click()
    await expect.poll(() => lastValue()?.partials).toBeNull()
  })
})
