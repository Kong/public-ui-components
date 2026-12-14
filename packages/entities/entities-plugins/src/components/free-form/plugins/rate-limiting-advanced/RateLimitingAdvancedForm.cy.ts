import { ref, shallowRef } from 'vue'
import { FORMS_CONFIG } from '../../const'
import RateLimitingAdvancedForm from './RateLimitingAdvancedForm.vue'
import { REDIS_PARTIAL_INFO } from '../../const'
import { PLUGIN_FORM_FIELD_ERRORS } from '../../field-errors/context'
import schema from '../../../../../fixtures/schemas/rate-limiting-advanced'

import type { FieldError, FormSchema } from '@kong-ui-public/freeform'

/**
 * Covers the plugin-level wiring only: which fields Advanced renders, the
 * field renderers, and the render rules that place and toggle `config.redis`.
 * The hide-and-prune mechanism behind those rules is covered by the freeform
 * component tests.
 */

// Rendered by hand above Advanced, so never in it
const PRIMARY_FIELDS = ['custom_key', 'identifier', 'limit', 'window_size', 'window_type', 'error_code', 'error_message']

const redis = { host: 'redis.example.com', port: 6379 }

const partial = { id: 'redis-1', name: 'Shared Redis', type: 'redis-ee', config: { host: '127.0.0.1', port: 6379 } }

const mockPartials = () => {
  cy.intercept('GET', '**/partials?size=1000', { body: { data: [partial] } }).as('getPartials')
  cy.intercept('GET', `**/partials/${partial.id}`, { body: partial }).as('getPartial')
}

const mountForm = (
  config: Record<string, any>,
  { isEditing = false, fieldErrors, model, celEditor = false }: { isEditing?: boolean, fieldErrors?: FieldError[], model?: Record<string, any>, celEditor?: boolean } = {},
) => {
  cy.mount(RateLimitingAdvancedForm, {
    props: {
      schema: { type: 'record', ...schema } as unknown as FormSchema,
      model: { ...model, config: { identifier: 'consumer', limit: [10], window_size: [60], ...config } },
      isEditing,
      pluginName: 'rate-limiting-advanced',
      onFormChange: cy.spy().as('onFormChange'),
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
          enableCelEditor: celEditor,
        },
        ...(fieldErrors
          ? { [PLUGIN_FORM_FIELD_ERRORS as symbol]: { enabled: ref(true), errors: ref(fieldErrors), schema: shallowRef() } }
          : {}),
      },
    },
  })

  cy.getTestId('view-advanced').findTestId('collapse-trigger-content').click()
}

const lastFormChange = () => cy.get('@onFormChange').its('lastCall').its('args.0')

describe('<RateLimitingAdvancedForm />', () => {
  it('renders config.compound_identifier as one multiselect', () => {
    mountForm({ strategy: 'local' })

    // The schema types it as an array; without its renderer it falls back to
    // ArrayField, one select per item
    cy.getTestId('ff-config.compound_identifier').should('have.length', 1).and('have.class', 'multiselect-trigger')
    cy.getTestId('ff-array-config.compound_identifier').should('not.exist')
  })

  it('renders the redis settings right under the strategy', () => {
    mountForm({ strategy: 'redis', redis })

    cy.getTestId('view-advanced').then(($advanced) => {
      // Top-level config fields plus the redis card, in document order
      const order = [...$advanced[0].querySelectorAll('[data-testid]')]
        .map(el => el.getAttribute('data-testid')!)
        .filter(id => /^ff-(object-)?config\.[a-z_]+$/.test(id) || id === 'redis-config-card')

      expect(order[order.indexOf('ff-config.strategy') + 1]).to.equal('redis-config-card')
    })
  })

  it('keeps the hand-rendered fields out of Advanced', () => {
    mountForm({ strategy: 'local' })

    for (const name of PRIMARY_FIELDS) {
      cy.get(`[data-testid^="ff-config.${name}"], [data-testid^="ff-radio-config.${name}-"]`).should('exist')
      cy.getTestId('view-advanced')
        .find(`[data-testid^="ff-config.${name}"], [data-testid^="ff-radio-config.${name}-"]`)
        .should('not.exist')
    }
  })

  it('shows config.redis and keeps it in the payload when the strategy is redis', () => {
    mountForm({ strategy: 'redis', redis })

    cy.getTestId('redis-config-card').should('be.visible')
    lastFormChange().its('config.redis').should('deep.include', redis)
  })

  it('hides config.redis and drops the entered values from the payload when the strategy is not redis', () => {
    mountForm({ strategy: 'local', redis })

    cy.getTestId('redis-config-card').should('not.be.visible')
    // `config.redis` is required, so a hidden one resets to its schema defaults rather than null
    lastFormChange().its('config.redis.host').should('not.equal', redis.host)
  })

  for (const isEditing of [false, true]) {
    it(`clears a selected partial once the strategy leaves redis (${isEditing ? 'edit' : 'create'})`, () => {
      mockPartials()
      mountForm({ strategy: 'redis' }, { isEditing })

      cy.wait('@getPartials')
      // Editing an entry without a partial opens in dedicated mode
      cy.getTestId('shared-redis-config-radio').click()
      cy.getTestId('redis-config-select-trigger').click()
      cy.getTestId(`select-item-${partial.id}`).click()
      cy.wait('@getPartial')
      lastFormChange().its('partials').should('deep.equal', [{ id: partial.id }])

      cy.getTestId('ff-config.strategy').click()
      cy.getTestId('ff-enum-config.strategy-items').findTestId('select-item-local').click()

      // Editing PATCHes the plugin, so only `null` unlinks a stored partial
      lastFormChange().its('partials').should(isEditing ? 'be.null' : 'be.undefined')
    })
  }
  it('removes a row of a model saved with no window sizes', () => {
    // Code mode can save the limits alone
    mountForm({ strategy: 'local', limit: [10, 20], window_size: undefined })

    cy.getTestId('rla-form-remove-limit-1').click()

    cy.getTestId('ff-config.limit.1').should('not.exist')
    lastFormChange().its('config.limit').should('deep.equal', [10])
  })

  describe('errors on the request limits', () => {
    it('moves the errors of the rows after a removed one along with them', () => {
      mountForm({ strategy: 'local', limit: [1, 2, 3], window_size: [60, 60, 60] }, {
        model: { expressions: { limit: ['', '', 'true'] } },
        fieldErrors: [
          { path: 'config.limit.0', message: 'first limit' },
          { path: 'config.limit.2', message: 'third limit' },
          { path: 'config.window_size.2', message: 'third window' },
          { path: 'expressions.limit.2', message: 'third expression' },
        ],
      })
      cy.getTestId('ff-field-errors-config.limit.2').should('contain.text', 'third limit')

      cy.getTestId('rla-form-remove-limit-0').click()

      // The first row's error goes with it; the third row's errors are now the second row's
      cy.getTestId('ff-config.limit.2').should('not.exist')
      cy.getTestId('ff-field-errors-config.limit.0').should('not.exist')
      cy.getTestId('ff-field-errors-config.limit.1').should('have.text', 'third limit')
      cy.getTestId('ff-field-errors-config.window_size.1').should('have.text', 'third window')
      cy.getTestId('ff-error-summary-item-expressions.limit.1').should('contain.text', 'third expression')
      cy.getTestId('ff-error-summary-item-expressions.limit.2').should('not.exist')
    })

    it('lists an expression error under its editor, which keeps its width and help', () => {
      const message = "invalid expression: undeclared reference to 'fwef'"
      mountForm({ strategy: 'local' }, {
        celEditor: true,
        model: { expressions: { limit: ['fwef'] } },
        fieldErrors: [{ path: 'expressions.limit.0', message }],
      })

      cy.getTestId('ff-expression-config.limit.0').find('.ff-expression-editor-expanded').then(($row) => {
        // The editor and its errors are one column, beside only the remove button
        const [field, remove] = [...$row.children()]
        expect($row.children()).to.have.length(2)
        expect(remove).to.have.class('ff-expression-editor-remove')

        const editor = field.querySelector('.cel-input-editor')!.getBoundingClientRect()
        const errors = field.querySelector('[data-testid="ff-field-errors-expressions.limit.0"]')!
        expect(errors).to.have.text(message)
        expect(errors.getBoundingClientRect().top).to.be.at.least(editor.bottom)
        // The editor spans the row up to the remove button
        expect(editor.width).to.be.closeTo(field.getBoundingClientRect().width, 2)
        expect(field.getBoundingClientRect().right).to.be.at.most(remove.getBoundingClientRect().left)
        expect(field.getBoundingClientRect().width).to.be.greaterThan($row[0].getBoundingClientRect().width / 2)
      })
      cy.getTestId('ff-expression-config.limit.0').find('.cel-input').should('have.class', 'input-error')
      cy.getTestId('ff-expression-config.limit.0').find('.cel-input-help').should('contain.text', 'must return a number')
    })

    it('keeps the texts and the buttons beside an input on its middle, under its error too', () => {
      mountForm({ strategy: 'local', limit: [null, 10], window_size: [null, 60] }, {
        fieldErrors: [
          { path: 'config.limit.0', message: 'required field missing' },
          { path: 'config.window_size.0', message: 'required field missing' },
        ],
      })
      cy.getTestId('ff-field-errors-config.limit.0').should('be.visible')

      // The first row has errors, the second has none
      cy.get('.rla-form-request-limits-row').should('have.length', 2).each(($row) => {
        const middle = (el: Element) => {
          const { top, bottom } = el.getBoundingClientRect()
          return (top + bottom) / 2
        }
        const legend = $row[0].querySelector('legend')!
        const input = middle(legend.querySelector('input')!)
        const besides = [
          ...[...legend.children].filter(child => !child.querySelector('input')),
          ...$row[0].querySelectorAll('.k-button'),
        ]
        expect(besides).to.have.length.at.least(3)
        for (const element of besides) {
          expect(middle(element)).to.be.closeTo(input, 1)
        }
      })
    })

    it('shows the errors of the whole arrays below the rows and links to them', () => {
      mountForm({ strategy: 'local', limit: [], window_size: [] }, {
        fieldErrors: [
          { path: 'config.limit', message: 'length must be at least 1' },
          { path: 'config.window_size', message: 'length must be at least 1' },
        ],
      })

      // No limit yet, so one empty row shows
      cy.getTestId('ff-config.limit.0').should('exist')
      cy.getTestId('ff-field-errors-config.limit').should('have.text', 'length must be at least 1')
      cy.getTestId('ff-field-errors-config.window_size').should('have.text', 'length must be at least 1')
      // Each lands on its own control in the first row
      cy.getTestId('ff-error-summary-item-config.window_size').find('.ff-error-summary-link').click()
      cy.getTestId('ff-config.window_size.0').should('have.focus')
      cy.getTestId('ff-error-summary-item-config.limit').find('.ff-error-summary-link').click()
      cy.getTestId('ff-config.limit.0').should('have.focus')
    })

    it('leaves the errors of the items to their rows', () => {
      mountForm({ strategy: 'local' }, { fieldErrors: [{ path: 'config.limit.0', message: 'invalid limit' }] })

      cy.getTestId('ff-field-errors-config.limit.0').should('have.text', 'invalid limit')
      cy.getTestId('ff-field-errors-config.limit').should('not.exist')
    })
  })
})
