import { describe, it, expect, expectTypeOf, vi } from 'vitest'
import DOMPurify from 'dompurify'
import { mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, reactive, ref } from 'vue'
import Form from '../components/Form.vue'
import FieldTooltip from '../components/fields/FieldTooltip.vue'
import { useFieldAttrs } from './labels'

import type { FormSchema } from '../form-schema'

const schema: FormSchema = {
  type: 'record',
  fields: [{ known: { type: 'string', description: '**Schema**' } }, { other: { type: 'string', required: true } }],
}

/** Run the composable inside the form's provided context. */
function mountUseFieldAttrs(...args: Parameters<typeof useFieldAttrs>) {
  let captured: ReturnType<typeof useFieldAttrs> | undefined

  const Probe = defineComponent({
    setup() {
      captured = useFieldAttrs(...args)
      return () => null
    },
  })

  mount(Form, { props: { schema }, slots: { default: () => h(Probe) } })

  return captured!
}

describe('useFieldAttrs', () => {
  it('sanitizes each tooltip source once, including when a field renders it', async () => {
    const sanitize = vi.spyOn(DOMPurify, 'sanitize')
    const props = reactive<{ label?: string, labelAttributes?: { info: string } }>({})
    const version = ref<string>()
    const attrs = mountUseFieldAttrs('known', () => ({ ...props }))
    type TooltipInfo = InstanceType<typeof FieldTooltip>['$props']['info']
    expectTypeOf(attrs.value.labelAttributes.info).toExtend<TooltipInfo>()
    expectTypeOf<string>().not.toExtend<TooltipInfo>()

    const wrapper = mount(() => h(FieldTooltip, {
      info: attrs.value.labelAttributes.info,
      versionInfo: version.value ? { tooltip: version.value } : undefined,
    }))
    try {
      expect(wrapper.get('strong').text()).toBe('Schema')
      expect(sanitize).toHaveBeenCalledTimes(1)

      props.label = 'Renamed'
      version.value = '2.4'
      await nextTick()
      expect(wrapper.text()).toContain('2.4')
      expect(sanitize).toHaveBeenCalledTimes(1)

      props.labelAttributes = { info: '<em onclick="">Override</em>' }
      await nextTick()
      expect(wrapper.get('em').attributes('onclick')).toBeUndefined()
      expect(sanitize).toHaveBeenCalledTimes(2)

      props.labelAttributes = { ...props.labelAttributes }
      version.value = undefined
      await nextTick()
      expect(sanitize).toHaveBeenCalledTimes(2)

      props.labelAttributes.info = '<em>Updated</em>'
      await nextTick()
      expect(wrapper.get('em').text()).toBe('Updated')
      expect(sanitize).toHaveBeenCalledTimes(3)

      props.labelAttributes = undefined
      await nextTick()
      expect(wrapper.get('strong').text()).toBe('Schema')
      expect(sanitize).toHaveBeenCalledTimes(3)
    } finally {
      sanitize.mockRestore()
      wrapper.unmount()
    }
  })

  it('derives the label from the path', () => {
    expect(mountUseFieldAttrs('known', {}).value.label).toBe('Known')
  })

  it('also sanitizes overrides for a field without a schema path', () => {
    const attrs = mountUseFieldAttrs(undefined, { label: 'Given', labelAttributes: { info: '<b onclick="">Help</b>' } })

    expect(attrs.value.label).toBe('Given')
    expect(attrs.value.labelAttributes.info).toBe('<b>Help</b>')
  })

  it('re-reads props when they are passed as a getter', () => {
    const props = reactive<{ label?: string, required?: boolean, placeholder?: string }>({ label: 'First' })
    const attrs = mountUseFieldAttrs('known', () => ({ ...props }))

    expect(attrs.value.label).toBe('First')

    props.label = 'Second'
    props.required = true
    props.placeholder = 'Typed'

    expect(attrs.value.label).toBe('Second')
    expect(attrs.value.required).toBe(true)
    expect(attrs.value.placeholder).toBe('Typed')
  })

  it('re-reads the path when it is passed as a ref', async () => {
    const path = ref<string | undefined>('known')
    const attrs = mountUseFieldAttrs(path, {})

    expect(attrs.value.label).toBe('Known')
    expect(attrs.value.required).toBeFalsy()

    // the derived label and schema attributes follow the live path
    path.value = 'other'
    await nextTick()

    expect(attrs.value.label).toBe('Other')
    expect(attrs.value.required).toBe(true)

    path.value = undefined

    expect(attrs.value.label).toBe('')
  })
})
