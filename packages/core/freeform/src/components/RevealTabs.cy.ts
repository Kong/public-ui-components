import { defineComponent, h, ref } from 'vue'
import Form from './Form.vue'
import Field from './Field.vue'
import RevealTabs from './RevealTabs.vue'
import { useField } from '../composables'
import type { FormSchema } from '../form-schema'
import type { RevealResult } from '../composables'

const schema: FormSchema = {
  type: 'record',
  fields: [
    { host: { type: 'string' } },
    { issuer: { type: 'string' } },
    { scopes: { type: 'string' } },
  ],
}

const TABS = [
  { hash: '#general', title: 'General' },
  { hash: '#auth', title: 'Auth' },
]

/** Is the field `issuer`, rendered in its own template */
const IssuerPicker = defineComponent({
  setup() {
    useField('issuer')
    return () => h('input', { 'data-testid': 'issuer-picker' })
  },
})

type FormApi = { reveal: (path: string) => Promise<RevealResult | null> }

function mountTabs(withModel: boolean) {
  const active = ref('#general')
  let form: FormApi
  cy.mount(() => h(Form, { ref: (instance: unknown) => (form = instance as FormApi), schema, data: { host: 'a', issuer: 'b', scopes: 'c' } }, {
    default: () => [
      h(RevealTabs, withModel
        ? { tabs: TABS, modelValue: active.value, 'onUpdate:modelValue': (value: string | undefined) => (active.value = value ?? '') }
        : { tabs: TABS }, {
        general: () => [h(Field, { name: 'host' }), h(IssuerPicker)],
        auth: () => [h(Field, { name: 'scopes' })],
      }),
    ],
  }))
  return { active, form: () => form }
}

describe('RevealTabs', () => {
  for (const withModel of [true, false]) {
    describe(withModel ? 'with v-model' : 'without v-model', () => {
      it('switches to the tab of a field written in its slot', () => {
        const { form } = mountTabs(withModel)
        cy.getTestId('ff-host').should('be.visible')

        cy.then(() => form().reveal('scopes')).should('deep.equal', { path: 'scopes', exact: true })
        cy.getTestId('ff-scopes').should('have.focus')
      })

      it('switches back to a tab the user left', () => {
        const { active, form } = mountTabs(withModel)
        cy.getTestId('issuer-picker').should('be.visible')

        cy.getTestId('auth-tab').find('.tab-link').click()
        cy.getTestId('issuer-picker').should('not.exist')
        if (withModel) {
          cy.then(() => active.value).should('equal', '#auth')
        }

        cy.then(() => form().reveal('issuer')).should('deep.equal', { path: 'issuer', exact: true })
        cy.getTestId('issuer-picker').should('have.focus')
        if (withModel) {
          cy.then(() => active.value).should('equal', '#general')
        }
      })
    })
  }
})
