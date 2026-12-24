import { describe, expect, it } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { renderComponent } from '@test-utils/browser'
import Form from '../Form.vue'
import ObjectField from './ObjectField.vue'
import StringField from './StringField.vue'
import type { FormSchema } from '../../form-schema'

// KM-4037: `label` / `placeholder` / `required` passed to a field must stay reactive after mount

const schema: FormSchema = {
  type: 'record',
  fields: [
    { name: { type: 'string' } },
    { nested: { type: 'record', fields: [{ foo: { type: 'string' } }] } },
  ],
}

describe('reactive field attrs', () => {
  it('StringField follows label changes', async () => {
    const label = ref('First label')

    const Host = defineComponent({
      setup() {
        return () => h(Form, { schema }, {
          default: () => h(StringField, { name: 'name', label: label.value }),
        })
      },
    })
    const screen = await renderComponent(Host)

    await expect.element(screen.getByText('First label')).toBeInTheDocument()

    label.value = 'Second label'

    await expect.element(screen.getByText('Second label')).toBeInTheDocument()
  })

  it('ObjectField follows label and required changes', async () => {
    const label = ref('First label')
    const required = ref(false)

    const Host = defineComponent({
      setup() {
        return () => h(Form, { schema }, {
          default: () => h(ObjectField, { name: 'nested', label: label.value, required: required.value }),
        })
      },
    })
    const screen = await renderComponent(Host)

    await expect.element(screen.getByTestId('ff-label-nested')).toHaveTextContent('First label')
    await expect.element(screen.getByTestId('ff-object-switch-nested')).toBeInTheDocument()

    label.value = 'Second label'
    required.value = true

    await expect.element(screen.getByTestId('ff-label-nested')).toHaveTextContent('Second label')
    // a required object has no on/off switch
    await expect.element(screen.getByTestId('ff-object-switch-nested')).not.toBeInTheDocument()
  })

  it('a child label follows its parent resetLabelPath changes', async () => {
    const resetLabelPath = ref<'reset' | 'inherit'>('reset')

    const Host = defineComponent({
      setup() {
        return () => h(Form, { schema }, {
          default: () => h(ObjectField, { name: 'nested', required: true, resetLabelPath: resetLabelPath.value }),
        })
      },
    })
    const screen = await renderComponent(Host)

    await expect.element(screen.getByText('Foo', { exact: true })).toBeInTheDocument()
    await expect.element(screen.getByText('Nested › Foo')).not.toBeInTheDocument()

    resetLabelPath.value = 'inherit'

    await expect.element(screen.getByText('Nested › Foo')).toBeInTheDocument()
  })
})
