import { ref } from 'vue'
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

const mockPartials = () => {
  cy.intercept('GET', '**/partials?size=1000', { body: { data: [cePartial, eePartial] } }).as('getPartials')
  cy.intercept('GET', `**/partials/${cePartial.id}`, { body: cePartial }).as('getCePartial')
  cy.intercept('GET', `**/partials/${eePartial.id}`, { body: eePartial }).as('getEePartial')
}

const mountForm = ({ isEditing = false, model = {} }: { isEditing?: boolean, model?: Record<string, any> } = {}) => {
  const redisPartials = getRedisPartialPaths(supportedPartials)

  cy.mount(PluginConfigurationForm as any, {
    props: {
      schema,
      model,
      pluginName: 'basic-auth',
      renderRules,
      onFormChange: cy.spy().as('onFormChange'),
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
}

/** The Redis card of the record at `path` */
const redisCard = (path: string) => cy.getTestId(`ff-object-header-${path}`).first().closest('[data-testid="redis-config-card"]')

const selectPartial = (path: string, id: string) => {
  redisCard(path).find('[data-testid="redis-config-select-trigger"]').click()
  cy.getTestId(`select-item-${id}`).click()
}

const lastValue = () => cy.get('@onFormChange').its('lastCall.args.0')

describe('PluginConfigurationForm with several Redis partial paths', () => {
  it('renders a partial selector at each path', () => {
    mockPartials()
    mountForm()

    cy.getTestId('redis-config-card').should('have.length', 2)
    redisCard(BRUTE_FORCE_REDIS).find('[data-testid="shared-redis-config-radio"]').should('have.attr', 'checked')
    redisCard(PRINCIPALS_CACHE_REDIS).find('[data-testid="shared-redis-config-radio"]').should('have.attr', 'checked')
  })

  it('lists the partials of the type of each path', () => {
    mockPartials()
    mountForm()
    cy.wait('@getPartials')

    redisCard(BRUTE_FORCE_REDIS).find('[data-testid="redis-config-select-trigger"]').click()
    redisCard(BRUTE_FORCE_REDIS).find(`[data-testid="select-item-${cePartial.id}"]`).should('be.visible')
    redisCard(BRUTE_FORCE_REDIS).find(`[data-testid="select-item-${eePartial.id}"]`).should('not.exist')
    redisCard(BRUTE_FORCE_REDIS).find('[data-testid="redis-config-select-trigger"]').click()

    redisCard(PRINCIPALS_CACHE_REDIS).find('[data-testid="redis-config-select-trigger"]').click()
    redisCard(PRINCIPALS_CACHE_REDIS).find(`[data-testid="select-item-${eePartial.id}"]`).should('be.visible')
    redisCard(PRINCIPALS_CACHE_REDIS).find(`[data-testid="select-item-${cePartial.id}"]`).should('not.exist')
  })

  it('links a partial at each path with its path', () => {
    mockPartials()
    mountForm()
    cy.wait('@getPartials')

    selectPartial(BRUTE_FORCE_REDIS, cePartial.id)
    lastValue().its('partials').should('deep.equal', [{ id: cePartial.id, path: BRUTE_FORCE_REDIS }])

    selectPartial(PRINCIPALS_CACHE_REDIS, eePartial.id)
    lastValue().its('partials').should('deep.equal', [
      { id: cePartial.id, path: BRUTE_FORCE_REDIS },
      { id: eePartial.id, path: PRINCIPALS_CACHE_REDIS },
    ])
    lastValue().its('config.brute_force_protection.redis').should('be.undefined')
    lastValue().its('config.principals_cache.redis').should('be.undefined')
  })

  it('switches one path to a dedicated configuration, keeping the partial of the other', () => {
    mockPartials()
    mountForm()
    cy.wait('@getPartials')

    selectPartial(BRUTE_FORCE_REDIS, cePartial.id)
    selectPartial(PRINCIPALS_CACHE_REDIS, eePartial.id)

    redisCard(PRINCIPALS_CACHE_REDIS).find('[data-testid="dedicated-redis-config-radio"]').click()
    lastValue().its('partials').should('deep.equal', [{ id: cePartial.id, path: BRUTE_FORCE_REDIS }])
    lastValue().its('config.principals_cache.redis').should('deep.equal', { host: '127.0.0.1', port: 6379 })

    // Back to the shared configuration: the partial is linked again
    redisCard(PRINCIPALS_CACHE_REDIS).find('[data-testid="shared-redis-config-radio"]').click()
    lastValue().its('partials').should('deep.equal', [
      { id: cePartial.id, path: BRUTE_FORCE_REDIS },
      { id: eePartial.id, path: PRINCIPALS_CACHE_REDIS },
    ])
  })

  it('unlinks only the partial of a hidden path', () => {
    mockPartials()
    mountForm()
    cy.wait('@getPartials')

    selectPartial(BRUTE_FORCE_REDIS, cePartial.id)
    selectPartial(PRINCIPALS_CACHE_REDIS, eePartial.id)

    // Brute force protection no longer uses Redis
    cy.getTestId('ff-config.brute_force_protection.strategy').click()
    cy.getTestId('select-item-off').click()
    lastValue().its('partials').should('deep.equal', [{ id: eePartial.id, path: PRINCIPALS_CACHE_REDIS }])

    // It uses Redis again: its partial is linked again
    cy.getTestId('ff-config.brute_force_protection.strategy').click()
    cy.getTestId('select-item-redis').click()
    lastValue().its('partials').should('deep.equal', [
      { id: eePartial.id, path: PRINCIPALS_CACHE_REDIS },
      { id: cePartial.id, path: BRUTE_FORCE_REDIS },
    ])
  })

  it('shows the partial linked at each path when editing', () => {
    mockPartials()
    mountForm({
      isEditing: true,
      model: {
        config: { brute_force_protection: { strategy: 'redis', redis: { host: '192.168.0.1', port: 6380 } }, principals_cache: { redis: null } },
        partials: [{ id: eePartial.id, name: eePartial.name, path: PRINCIPALS_CACHE_REDIS }],
      },
    })
    cy.wait('@getEePartial')

    redisCard(PRINCIPALS_CACHE_REDIS).find('[data-testid="shared-redis-config-radio"]').should('have.attr', 'checked')
    redisCard(PRINCIPALS_CACHE_REDIS).find('.partial-config-card').should('exist')
    redisCard(BRUTE_FORCE_REDIS).find('[data-testid="dedicated-redis-config-radio"]').should('have.attr', 'checked')
    cy.getTestId(`ff-${BRUTE_FORCE_REDIS}.host`).should('have.value', '192.168.0.1')

    // Unlinking the partial of the only linked path unlinks every partial of the plugin
    redisCard(PRINCIPALS_CACHE_REDIS).find('[data-testid="dedicated-redis-config-radio"]').click()
    lastValue().should((value: Record<string, any>) => {
      expect(value.partials).to.equal(null)
    })
  })
})
