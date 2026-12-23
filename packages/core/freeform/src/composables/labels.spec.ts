import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import Form from '../components/Form.vue'
import { useFieldAttrs } from './labels'

import type { FormSchema } from '../form-schema'

const schema: FormSchema = {
  type: 'record',
  fields: [{ known: { type: 'string' } }],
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
})
