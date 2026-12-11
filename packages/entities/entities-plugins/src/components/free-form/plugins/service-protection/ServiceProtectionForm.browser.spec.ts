import { describe, expect, it, vi } from 'vitest'
import { mockRequest, renderComponent, waitForRequests } from '@test-utils/browser'
import { ref, shallowRef } from 'vue'
import { FORMS_CONFIG } from '../../const'
import ServiceProtectionForm from './ServiceProtectionForm.vue'
import { REDIS_PARTIAL_INFO } from '../../const'
import { PLUGIN_FORM_FIELD_ERRORS } from '../../field-errors/context'
import schema from '../../../../../fixtures/schemas/service-protection'

import type { FieldError, FormSchema } from '@kong-ui-public/freeform'

/**
 * Covers the plugin-level wiring only: which fields Advanced renders, and the
 * render rules that place and toggle `config.redis`. The hide-and-prune
 * mechanism behind those rules is covered by the freeform component tests.
 */

// Rendered by RequestLimitsForm / ErrorMessageForm above, so never in Advanced
const PRIMARY_FIELDS = ['limit', 'window_size', 'window_type', 'error_code', 'error_message']

const redis = { host: 'redis.example.com', port: 6379 }

const partial = { id: 'redis-1', name: 'Shared Redis', type: 'redis-ee', config: { host: '127.0.0.1', port: 6379 } }

const mockPartials = async () => {
  const getPartials = await mockRequest({ method: 'get', url: '**/partials?size=1000', body: { data: [partial] } })
  const getPartial = await mockRequest({ method: 'get', url: `**/partials/${partial.id}`, body: partial })
  return { getPartials, getPartial }
}

const mountForm = async (
  config: Record<string, any>,
  { isEditing = false, fieldErrors }: { isEditing?: boolean, fieldErrors?: FieldError[] } = {},
) => {
  const onFormChange = vi.fn()

  const screen = await renderComponent(ServiceProtectionForm, {
    props: {
      schema: { type: 'record', ...schema } as unknown as FormSchema,
      model: { config: { limit: [10], window_size: [60], ...config } },
      isEditing,
      pluginName: 'service-protection',
      onFormChange,
    },
    global: {
      // PluginForm.vue always provides REDIS_PARTIAL_INFO; the fixture declares
      // `supported_partials: { 'redis-ee': ['config.redis'] }`. FORMS_CONFIG is
      // required by RedisConfigurationSelector inside RedisSelector.
      provide: {
        [REDIS_PARTIAL_INFO as symbol]: {
          redisType: ref('redis-ee'),
          redisPath: ref('config.redis'),
          isEditing,
        },
        [FORMS_CONFIG]: {
          app: 'kongManager',
          workspace: 'default',
          apiBaseUrl: '/kong-manager',
        },
        ...(fieldErrors
          ? { [PLUGIN_FORM_FIELD_ERRORS as symbol]: { enabled: ref(true), errors: ref(fieldErrors), schema: shallowRef() } }
          : {}),
      },
    },
  })

  await screen.getByTestId('view-advanced').getByTestId('collapse-trigger-content').click()

  /** The payload of the last `form-change` event */
  const lastFormChange = () => onFormChange.mock.lastCall?.[0]

  return { screen, lastFormChange }
}

/** The ids of the top-level config fields plus the redis card in Advanced, in document order */
const advancedOrder = (advanced: Element) =>
  [...advanced.querySelectorAll('[data-testid]')]
    .map(el => el.getAttribute('data-testid')!)
    .filter(id => /^ff-(object-)?config\.[a-z_]+$/.test(id) || id === 'redis-config-card')

describe('<ServiceProtectionForm />', () => {
  it('renders the redis settings right under the strategy', async () => {
    const { screen } = await mountForm({ strategy: 'redis', redis })

    const advanced = screen.getByTestId('view-advanced')
    await expect.element(advanced).toBeInTheDocument()

    // Top-level config fields plus the redis card, in document order
    await expect.poll(() => {
      const order = advancedOrder(advanced.element())
      return order[order.indexOf('ff-config.strategy') + 1]
    }).toBe('redis-config-card')
  })

  it('keeps the hand-rendered fields out of Advanced', async () => {
    const { screen } = await mountForm({ strategy: 'local' })

    for (const name of PRIMARY_FIELDS) {
      const selector = `[data-testid^="ff-config.${name}"], [data-testid^="ff-radio-config.${name}-"]`
      await expect.element(screen.getByCss(selector).first()).toBeInTheDocument()
      await expect.element(screen.getByTestId('view-advanced').getByCss(selector)).not.toBeInTheDocument()
    }
  })

  it('shows config.redis and keeps it in the payload when the strategy is redis', async () => {
    const { screen, lastFormChange } = await mountForm({ strategy: 'redis', redis })

    await expect.element(screen.getByTestId('redis-config-card')).toBeVisible()
    await expect.poll(() => lastFormChange()?.config?.redis).toMatchObject(redis)
  })

  it('hides config.redis and drops the entered values from the payload when the strategy is not redis', async () => {
    const { screen, lastFormChange } = await mountForm({ strategy: 'local', redis })

    await expect.element(screen.getByTestId('redis-config-card')).not.toBeVisible()
    // `config.redis` is required, so a hidden one resets to its schema defaults rather than null
    // `its('lastCall')` failed when no event came, so require one before the negative check
    await expect.poll(() => lastFormChange()).toBeDefined()
    await expect.poll(() => lastFormChange()?.config?.redis?.host).not.toBe(redis.host)
  })

  for (const isEditing of [false, true]) {
    it(`clears a selected partial once the strategy leaves redis (${isEditing ? 'edit' : 'create'})`, async () => {
      const { getPartials, getPartial } = await mockPartials()
      const { screen, lastFormChange } = await mountForm({ strategy: 'redis' }, { isEditing })

      await waitForRequests(getPartials)
      // Editing an entry without a partial opens in dedicated mode
      await screen.getByTestId('shared-redis-config-radio').click()
      await screen.getByTestId('redis-config-select-trigger').click()
      await screen.getByTestId(`select-item-${partial.id}`).click()
      await waitForRequests(getPartial)
      await expect.poll(() => lastFormChange()?.partials).toEqual([{ id: partial.id }])

      await screen.getByTestId('ff-config.strategy').click()
      await screen.getByTestId('ff-enum-config.strategy-items').getByTestId('select-item-local').click()

      // Editing PATCHes the plugin, so only `null` unlinks a stored partial
      if (isEditing) {
        await expect.poll(() => lastFormChange()?.partials).toBeNull()
      } else {
        await expect.poll(() => lastFormChange()?.partials).toBeUndefined()
      }
    })
  }
  it('removes a row of a model saved with no window sizes', async () => {
    // Code mode can save the limits alone
    const { screen, lastFormChange } = await mountForm({ strategy: 'local', limit: [10, 20], window_size: undefined })

    await screen.getByTestId('sp-form-remove-limit-1').click()

    await expect.element(screen.getByTestId('ff-config.limit.1')).not.toBeInTheDocument()
    await expect.poll(() => lastFormChange()?.config?.limit).toEqual([10])
  })

  describe('errors on the request limits', () => {
    const fieldErrors: FieldError[] = [
      { path: 'config.limit.0', message: 'first limit' },
      { path: 'config.limit.2', message: 'third limit' },
      { path: 'config.window_size.2', message: 'third window' },
    ]

    it('moves the errors of the rows after a removed one along with them', async () => {
      const { screen } = await mountForm({ strategy: 'local', limit: [1, 2, 3], window_size: [60, 60, 60] }, { fieldErrors })
      await expect.element(screen.getByTestId('ff-field-errors-config.limit.2')).toHaveTextContent('third limit')

      await screen.getByTestId('sp-form-remove-limit-0').click()

      // The first row's error goes with it; the third row's errors are now the second row's
      await expect.element(screen.getByTestId('ff-config.limit.2')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-field-errors-config.limit.0')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-field-errors-config.limit.1')).toHaveTextContent(/^third limit$/)
      await expect.element(screen.getByTestId('ff-field-errors-config.window_size.1')).toHaveTextContent(/^third window$/)
    })

    it('moves the errors of the rows after an inserted one along with them', async () => {
      const { screen } = await mountForm({ strategy: 'local', limit: [1, 2, 3], window_size: [60, 60, 60] }, { fieldErrors })
      await expect.element(screen.getByTestId('ff-field-errors-config.limit.2')).toHaveTextContent('third limit')

      // Inserts a row after the first one
      await screen.getByTestId('sp-form-add-limit-0').click()

      await expect.element(screen.getByTestId('ff-config.limit.3')).toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-field-errors-config.limit.0')).toHaveTextContent(/^first limit$/)
      await expect.element(screen.getByTestId('ff-field-errors-config.limit.1')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-field-errors-config.limit.2')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-field-errors-config.limit.3')).toHaveTextContent(/^third limit$/)
      await expect.element(screen.getByTestId('ff-field-errors-config.window_size.3')).toHaveTextContent(/^third window$/)
    })

    it('keeps the texts and the buttons beside an input on its middle, under its error too', async () => {
      const { screen } = await mountForm({ strategy: 'local', limit: [null, 10], window_size: [null, 60] }, {
        fieldErrors: [
          { path: 'config.limit.0', message: 'required field missing' },
          { path: 'config.window_size.0', message: 'required field missing' },
        ],
      })
      await expect.element(screen.getByTestId('ff-field-errors-config.limit.0')).toBeVisible()

      // The first row has errors, the second has none
      const rows = screen.getByCss('.sp-form-request-limits-row')
      await expect.poll(() => rows.elements()).toHaveLength(2)
      for (const row of rows.elements()) {
        const middle = (el: Element) => {
          const { top, bottom } = el.getBoundingClientRect()
          return (top + bottom) / 2
        }
        const legend = row.querySelector('legend')!
        const input = middle(legend.querySelector('input')!)
        const besides = [
          ...[...legend.children].filter(child => !child.querySelector('input')),
          ...row.querySelectorAll('.k-button'),
        ]
        expect(besides.length).toBeGreaterThanOrEqual(3)
        for (const element of besides) {
          expect(Math.abs(middle(element) - input)).toBeLessThanOrEqual(1)
        }
      }
    })

    it('shows the errors of the whole arrays below the rows and links to them', async () => {
      const { screen } = await mountForm({ strategy: 'local', limit: [], window_size: [] }, {
        fieldErrors: [
          { path: 'config.limit', message: 'length must be at least 1' },
          { path: 'config.window_size', message: 'length must be at least 1' },
        ],
      })

      // No limit yet, so one empty row shows
      await expect.element(screen.getByTestId('ff-config.limit.0')).toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-field-errors-config.limit')).toHaveTextContent(/^length must be at least 1$/)
      await expect.element(screen.getByTestId('ff-field-errors-config.window_size')).toHaveTextContent(/^length must be at least 1$/)
      // Each lands on its own control in the first row
      await screen.getByTestId('ff-error-summary-item-config.window_size').getByCss('.ff-error-summary-link').click()
      await expect.element(screen.getByTestId('ff-config.window_size.0')).toHaveFocus()
      await screen.getByTestId('ff-error-summary-item-config.limit').getByCss('.ff-error-summary-link').click()
      await expect.element(screen.getByTestId('ff-config.limit.0')).toHaveFocus()
    })

    it('leaves the errors of the items to their rows', async () => {
      const { screen } = await mountForm({ strategy: 'local' }, { fieldErrors: [{ path: 'config.limit.0', message: 'invalid limit' }] })

      await expect.element(screen.getByTestId('ff-field-errors-config.limit.0')).toHaveTextContent(/^invalid limit$/)
      await expect.element(screen.getByTestId('ff-field-errors-config.limit')).not.toBeInTheDocument()
    })
  })
})
