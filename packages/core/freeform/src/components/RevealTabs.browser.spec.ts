import { describe, expect, it } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { renderComponent } from '@test-utils/browser'
import Form from './Form.vue'
import Field from './fields/Field.vue'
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

async function renderTabs(withModel: boolean) {
  const active = ref('#general')
  let form: FormApi
  const screen = await renderComponent(() => h(Form, { ref: (instance: unknown) => (form = instance as FormApi), schema, data: { host: 'a', issuer: 'b', scopes: 'c' } }, {
    default: () => [
      h(RevealTabs, withModel
        ? { tabs: TABS, modelValue: active.value, 'onUpdate:modelValue': (value: string | undefined) => (active.value = value ?? '') }
        : { tabs: TABS }, {
        general: () => [h(Field, { name: 'host' }), h(IssuerPicker)],
        auth: () => [h(Field, { name: 'scopes' })],
      }),
    ],
  }))
  return { screen, active, form: () => form }
}

describe('RevealTabs', () => {
  for (const withModel of [true, false]) {
    describe(withModel ? 'with v-model' : 'without v-model', () => {
      it('switches to the tab of a field written in its slot', async () => {
        const { screen, form } = await renderTabs(withModel)
        await expect.element(screen.getByTestId('ff-host')).toBeVisible()

        expect(await form().reveal('scopes')).toEqual({ path: 'scopes', exact: true })
        await expect.element(screen.getByTestId('ff-scopes')).toHaveFocus()
      })

      it('switches back to a tab the user left', async () => {
        const { screen, active, form } = await renderTabs(withModel)
        await expect.element(screen.getByTestId('issuer-picker')).toBeVisible()

        await screen.getByTestId('auth-tab').getByCss('.tab-link').click()
        await expect.element(screen.getByTestId('issuer-picker')).not.toBeInTheDocument()
        if (withModel) {
          await expect.poll(() => active.value).toBe('#auth')
        }

        expect(await form().reveal('issuer')).toEqual({ path: 'issuer', exact: true })
        await expect.element(screen.getByTestId('issuer-picker')).toHaveFocus()
        if (withModel) {
          await expect.poll(() => active.value).toBe('#general')
        }
      })
    })
  }
})
