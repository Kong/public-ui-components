import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, reactive, ref } from 'vue'
import Form from '../components/Form.vue'
import { useFieldAttrs } from './labels'

import type { FormSchema } from '../form-schema'

const schema: FormSchema = {
  type: 'record',
  fields: [{ known: { type: 'string' } }, { other: { type: 'string', required: true } }],
}

/** Mounts `useFieldAttrs(path, props)` as a child of `Form`, so it can read the provided form context. */
function mountUseFieldAttrs(path: string | undefined, props: { label?: string } = {}) {
  let captured: ReturnType<typeof useFieldAttrs> | undefined

  const Probe = defineComponent({
    setup() {
      captured = useFieldAttrs(path, props)
      return () => null
    },
  })

  mount(defineComponent({
    setup() {
      return () => h(Form, { schema }, { default: () => h(Probe) })
    },
  }))

  return captured!
}

describe('useFieldAttrs', () => {
  it('derives the label from the path', () => {
    expect(mountUseFieldAttrs('known').value.label).toBe('Known')
  })

  it('does not throw for a field that is not in the schema (no path)', () => {
    const attrs = mountUseFieldAttrs(undefined, { label: 'Given' })

    expect(attrs.value.label).toBe('Given')
  })

  it('re-reads props when they are passed as a getter', () => {
    const props = reactive<{ label?: string, required?: boolean, placeholder?: string }>({ label: 'First' })
    let captured: ReturnType<typeof useFieldAttrs> | undefined

    const Probe = defineComponent({
      setup() {
        captured = useFieldAttrs('known', () => ({ ...props }))
        return () => null
      },
    })

    mount(defineComponent({
      setup() {
        return () => h(Form, { schema }, { default: () => h(Probe) })
      },
    }))

    expect(captured!.value.label).toBe('First')

    props.label = 'Second'
    props.required = true
    props.placeholder = 'Typed'

    expect(captured!.value.label).toBe('Second')
    expect(captured!.value.required).toBe(true)
    expect(captured!.value.placeholder).toBe('Typed')
  })

  it('re-reads the path when it is passed as a ref', async () => {
    const path = ref<string | undefined>('known')
    let captured: ReturnType<typeof useFieldAttrs> | undefined

    const Probe = defineComponent({
      setup() {
        captured = useFieldAttrs(path, {})
        return () => null
      },
    })

    mount(defineComponent({
      setup() {
        return () => h(Form, { schema }, { default: () => h(Probe) })
      },
    }))

    expect(captured!.value.label).toBe('Known')
    expect(captured!.value.required).toBeFalsy()

    // the derived label and schema attributes follow the live path
    path.value = 'other'
    await nextTick()

    expect(captured!.value.label).toBe('Other')
    expect(captured!.value.required).toBe(true)

    path.value = undefined

    expect(captured!.value.label).toBe('')
  })
})
