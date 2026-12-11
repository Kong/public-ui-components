import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import PluginConfigurationForm from '../components/PluginConfigurationForm.vue'
import { PLUGIN_FORM_AGENT, PLUGIN_FORM_AGENT_VALIDATE } from './context'

import type { FormSchema } from '@kong-ui-public/freeform'
import type { PluginFormAgentOptions } from './context'
import type { PluginFormValidate } from './types'

const schema = {
  type: 'record',
  fields: [
    {
      config: {
        type: 'record',
        required: true,
        fields: [
          { minute: { type: 'number', gt: 0 } },
        ],
      },
    },
  ],
} as unknown as FormSchema

interface RegisteredTool {
  name: string
  description: string
  execute: (input: Record<string, unknown>) => Promise<any>
}

let registered: Map<string, RegisteredTool>

beforeEach(() => {
  registered = new Map()
  Object.defineProperty(document, 'modelContext', {
    configurable: true,
    value: {
      registerTool: (tool: RegisteredTool, { signal }: { signal: AbortSignal }) => {
        registered.set(tool.name, tool)
        signal.addEventListener('abort', () => registered.delete(tool.name))
      },
    },
  })
})

afterEach(() => {
  delete (document as any).modelContext
})

async function mountForm({ agent, validate, pluginName = 'rate-limiting' }: {
  agent?: PluginFormAgentOptions
  validate?: PluginFormValidate
  pluginName?: string
} = {}) {
  const onFormChange = vi.fn()
  const Host = defineComponent({
    props: { pluginName: { type: String, required: true } },
    setup: (props) => () => h(PluginConfigurationForm as any, {
      schema,
      model: { config: { minute: 5 } },
      pluginName: props.pluginName,
      onFormChange,
    }),
  })
  const provide: Record<symbol, unknown> = {}
  if (agent) provide[PLUGIN_FORM_AGENT as symbol] = agent
  if (validate) provide[PLUGIN_FORM_AGENT_VALIDATE as symbol] = validate

  const wrapper = mount(Host, { props: { pluginName }, global: { provide } })
  // The form loads the plugin registry before it registers the tools
  await vi.dynamicImportSettled()
  await flushPromises()
  return { wrapper, onFormChange }
}

describe('usePluginFormAgentTools', () => {
  it('registers no tools unless the host exposes its plugin forms', async () => {
    await mountForm()

    expect(registered.size).toBe(0)
  })

  it('registers the tools while the form is mounted', async () => {
    const { wrapper } = await mountForm({ agent: {} })

    expect([...registered.keys()]).toEqual([
      'kong_plugin_form.get_schema',
      'kong_plugin_form.get_value',
      'kong_plugin_form.set_fields',
      'kong_plugin_form.reveal',
    ])

    wrapper.unmount()
    expect(registered.size).toBe(0)
  })

  it('adds the validate tool of the plugin form that saves the form', async () => {
    await mountForm({ agent: {}, validate: async () => ({ valid: true, errors: [] }) })

    expect(registered.has('kong_plugin_form.validate')).toBe(true)
  })

  it('links the docs of a bundled plugin by default, and the host\'s docs instead', async () => {
    await mountForm({ agent: {} })
    expect(registered.get('kong_plugin_form.get_schema')!.description)
      .toContain('https://developer.konghq.com/plugins/rate-limiting/reference.md')

    await mountForm({
      agent: { docs: name => ({ reference: `https://developer.konghq.com/ai-gateway/policies/${name}/reference.md` }) },
    })
    expect(registered.get('kong_plugin_form.get_schema')!.description)
      .toContain('https://developer.konghq.com/ai-gateway/policies/rate-limiting/reference.md')
  })

  it('links no docs for a custom plugin', async () => {
    await mountForm({ agent: {}, pluginName: 'my-custom-plugin' })

    expect(registered.get('kong_plugin_form.get_schema')!.description).not.toContain('developer.konghq.com')
  })

  it('registers no tools for a plugin that opts out', async () => {
    await mountForm({ agent: {}, pluginName: 'datakit' })

    expect(registered.size).toBe(0)
  })

  it('registers the tools of the last form mounted', async () => {
    const first = await mountForm({ agent: {} })
    await mountForm({ agent: {}, pluginName: 'cors' })

    expect(registered.get('kong_plugin_form.get_schema')!.description).toContain('"cors"')

    // The other form's tools are gone already: unmounting it changes nothing
    first.wrapper.unmount()
    expect(registered.get('kong_plugin_form.get_schema')!.description).toContain('"cors"')
  })

  it('registers the tools again for another plugin', async () => {
    const { wrapper } = await mountForm({ agent: {} })

    await wrapper.setProps({ pluginName: 'cors' })

    expect(registered.get('kong_plugin_form.get_schema')!.description).toContain('"cors"')
  })

  it('fills the form through set_fields', async () => {
    const { onFormChange } = await mountForm({ agent: {} })
    await flushPromises()
    onFormChange.mockClear()

    const result = await registered.get('kong_plugin_form.set_fields')!.execute({
      patches: [{ path: 'config.minute', value: 10 }],
    })
    await flushPromises()

    expect(result).toEqual({ ok: true, applied: ['config.minute'] })
    expect(onFormChange).toHaveBeenLastCalledWith(expect.objectContaining({ config: { minute: 10 } }), undefined)
    expect(await registered.get('kong_plugin_form.get_value')!.execute({ paths: ['config.minute'] }))
      .toEqual({ ok: true, values: { 'config.minute': 10 } })
  })
})
