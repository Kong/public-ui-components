import { h } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { renderComponent } from '@test-utils/browser'
import { Form } from '@kong-ui-public/freeform'
import type { FormSchema, FormConfig, FieldError } from '@kong-ui-public/freeform'
import ScopeEntityField from './ScopeEntityField.vue'
import { FORMS_API_KEY } from '../const'

const FIELD_NAME = 'service'
const ENTITY_ID = 'svc-1'
const ENTITY_ITEM = { id: ENTITY_ID, name: 'Service One' }

function createForeignSchema(): FormSchema {
  return {
    type: 'record',
    fields: [{
      [FIELD_NAME]: { type: 'foreign', reference: 'services' },
    }],
  } as FormSchema
}

function createFakeApi() {
  return {
    peek: () => Promise.resolve({ data: { data: [ENTITY_ITEM], next: null, offset: null } }),
    getAllV2: () => Promise.resolve({ data: { data: [ENTITY_ITEM] } }),
    getOne: () => Promise.resolve({ status: 200, data: ENTITY_ITEM }),
  }
}

async function mountScopeEntityForm(options: {
  data?: Record<string, unknown>
  config?: FormConfig
  errors?: FieldError[]
}) {
  const onChange = vi.fn()
  const props = {
    schema: createForeignSchema(),
    data: options.data,
    config: options.config,
    errors: options.errors,
    onChange,
  }

  const screen = await renderComponent(() => h(Form, props, {
    default: () => h(ScopeEntityField, { name: FIELD_NAME, entity: 'services' }),
  }), {
    global: {
      provide: {
        [FORMS_API_KEY]: createFakeApi(),
      },
    },
  })

  const assertLastChange = (expected: Record<string, unknown>) =>
    expect.poll(() => onChange.mock.lastCall?.[0]).toStrictEqual(expected)

  return { screen, assertLastChange }
}

describe('ScopeEntityField', () => {
  it('should emit null when clearing a selected entity (default behavior)', async () => {
    const { screen, assertLastChange } = await mountScopeEntityForm({
      data: { [FIELD_NAME]: { id: ENTITY_ID } },
    })

    await screen.getByTestId('clear-selection-icon').click()

    await assertLastChange({ [FIELD_NAME]: null })
  })

  describe('emptyFieldValue config', () => {
    it('should emit undefined when clearing a selected entity with emptyFieldValue: undefined', async () => {
      const { screen, assertLastChange } = await mountScopeEntityForm({
        data: { [FIELD_NAME]: { id: ENTITY_ID } },
        config: { emptyFieldValue: 'undefined' },
      })

      await screen.getByTestId('clear-selection-icon').click()

      await assertLastChange({ [FIELD_NAME]: undefined })
    })
  })

  describe('field errors', () => {
    for (const path of [FIELD_NAME, `${FIELD_NAME}.id`]) {
      it(`should show an error at ${path} on the select`, async () => {
        const { screen } = await mountScopeEntityForm({
          data: { [FIELD_NAME]: { id: ENTITY_ID } },
          errors: [{ path, message: 'service not found' }],
        })

        await expect.element(screen.getByTestId(`ff-${FIELD_NAME}`).getByCss('.help-text')).toHaveTextContent(/^service not found$/)
      })
    }

    it('should show no error when the field has none', async () => {
      const { screen } = await mountScopeEntityForm({
        data: { [FIELD_NAME]: { id: ENTITY_ID } },
        errors: [],
      })

      await expect.element(screen.getByTestId(`ff-${FIELD_NAME}`).getByCss('.help-text')).not.toBeInTheDocument()
    })
  })
})
