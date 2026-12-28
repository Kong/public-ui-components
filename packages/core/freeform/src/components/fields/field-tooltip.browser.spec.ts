import { defineCelKind } from '@kong-ui-public/monaco-editor/languages/cel'
import { KUI_SPACE_40 } from '@kong/design-tokens'
import { renderComponent } from '@test-utils/browser'
import { describe, expect, it } from 'vitest'
import { h, ref, type Component } from 'vue'
import type { FormSchema, UnionFieldSchema } from '../../form-schema'
import ArrayField from './ArrayField.vue'
import BooleanField from './BooleanField.vue'
import CelField from './CelField.vue'
import EnumField from './EnumField.vue'
import ForeignField from './ForeignField.vue'
import Form from '../Form.vue'
import JsonField from './JsonField.vue'
import MapField from './MapField.vue'
import NumberField from './NumberField.vue'
import ObjectField from './ObjectField.vue'
import StringArrayField from './StringArrayField.vue'
import StringField from './StringField.vue'

const mapSchema = { type: 'map', keys: { type: 'string' }, values: { type: 'string' } } as const
const kind = defineCelKind([])

describe('field label tooltips', () => {
  it.each<[string, Component, UnionFieldSchema]>([
    ['array', ArrayField as Component, { type: 'array', elements: { type: 'string' } }],
    ['boolean', BooleanField, { type: 'boolean' }],
    ['cel', CelField, { type: 'string' }],
    ['enum', EnumField, { type: 'string', one_of: ['a', 'b'] }],
    ['foreign', ForeignField, { type: 'foreign', reference: 'services' }],
    ['json', JsonField, { type: 'json', json_schema: {} }],
    ['map', MapField, mapSchema],
    ['number', NumberField, { type: 'number' }],
    ['object', ObjectField, { type: 'record', fields: [] }],
    ['string array', StringArrayField, { type: 'set', elements: { type: 'string' } }],
    ['string', StringField, { type: 'string' }],
  ])('renders an independent tooltip slot for %s', async (_, Field, field) => {
    const schema: FormSchema = { type: 'record', fields: [{ value: field }] }
    const props = Field === CelField ? { name: 'value', kind } : { name: 'value' }
    const screen = await renderComponent(() => h(Form, { schema }, {
      default: () => h(Field, props, {
        tooltip: () => h('p', 'Custom tooltip'),
      }),
    }))

    await expect.element(screen.getByText('Custom tooltip')).toBeInTheDocument()
  })

  it('keeps the slot when sanitization removes the info and hides the icon without either', async () => {
    const custom = ref(true)
    const schema: FormSchema = { type: 'record', fields: [{ value: { type: 'string' } }] }
    const screen = await renderComponent(() => h(Form, { schema }, {
      default: () => h(StringField, {
        name: 'value', labelAttributes: { info: '<!-- empty -->' },
      }, custom.value ? { tooltip: () => h('p', 'Custom tooltip') } : {}),
    }))

    await expect.element(screen.getByText('Custom tooltip')).toHaveStyle({ margin: '0px' })
    const icon = screen.getByTestId('kui-icon-wrapper-info-icon')
    await expect.element(icon).toBeInTheDocument()
    custom.value = false
    await expect.element(icon).not.toBeInTheDocument()
  })

  it('replaces both the description and the version note with a custom tooltip', async () => {
    const schema: FormSchema = { type: 'record', fields: [
      { value: { type: 'string', description: 'Default', min_ai_gateway_version: '2.4' } },
    ] }
    const screen = await renderComponent(() => h(Form, { schema, config: { minRuntimeVersion: '2.3' } }, {
      default: () => h(StringField, { name: 'value' }, { tooltip: () => 'Custom tooltip' }),
    }))

    await expect.element(screen.getByTestId('ff-value')).toBeDisabled()
    await expect.element(screen.getByCss('[role="tooltip"]')).toHaveTextContent(/^Custom tooltip$/)
  })

  it('adds a single gap between the version note and Markdown for CEL and map labels', async () => {
    const details = { description: '**Details**', min_ai_gateway_version: '2.4' }
    const schema: FormSchema = { type: 'record', fields: [
      { rule: { type: 'string', ...details } },
      { headers: { ...mapSchema, ...details } },
    ] }
    const screen = await renderComponent(() => h(Form, { schema, config: { minRuntimeVersion: '2.3' } }, {
      default: () => [h(CelField, { name: 'rule', kind }), h(MapField, { name: 'headers' })],
    }))

    for (const name of ['rule', 'headers']) {
      const label = screen.getByTestId(`ff-label-${name}`)
      await expect.element(label.getByCss('.ff-version-compatibility-note')).toHaveStyle({ margin: '0px' })
      await expect.element(label.getByCss('.ff-label-tooltip-info')).toHaveStyle({ marginTop: KUI_SPACE_40 })
      await expect.element(label.getByCss('.ff-label-tooltip-info p')).toHaveStyle({ margin: '0px' })
    }
  })
})
