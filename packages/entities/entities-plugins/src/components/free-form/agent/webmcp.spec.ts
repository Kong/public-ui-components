import { afterEach, describe, expect, it, vi } from 'vitest'
import { registerWebMcpTools } from './webmcp'

import type { AgentTool } from './types'

const tool: AgentTool = {
  name: 'kong_plugin_form.get_value',
  title: 'Get',
  description: 'Gets values',
  inputSchema: { type: 'object' },
  annotations: { readOnly: true, untrustedContent: true },
  execute: async (input) => ({ ok: true, input }),
}

function stubModelContext(target: 'document' | 'navigator', modelContext: unknown) {
  Object.defineProperty(target === 'document' ? document : navigator, 'modelContext', {
    configurable: true,
    value: modelContext,
  })
}

afterEach(() => {
  delete (document as any).modelContext
  delete (navigator as any).modelContext
})

describe('registerWebMcpTools', () => {
  it('does nothing without WebMCP', () => {
    expect(registerWebMcpTools([tool], { signal: new AbortController().signal })).toEqual([])
  })

  it('registers with `document.modelContext`, unregistering through the signal', async () => {
    const registerTool = vi.fn()
    stubModelContext('document', { registerTool })
    const controller = new AbortController()

    expect(registerWebMcpTools([tool], { signal: controller.signal })).toEqual(['kong_plugin_form.get_value'])

    const [registered, options] = registerTool.mock.calls[0]
    expect(registered).toMatchObject({
      name: 'kong_plugin_form.get_value',
      title: 'Get',
      description: 'Gets values',
      inputSchema: { type: 'object' },
      annotations: { readOnlyHint: true, untrustedContentHint: true },
    })
    expect(options.signal).toBe(controller.signal)
    expect(await registered.execute(undefined)).toEqual({ ok: true, input: {} })
  })

  it('unregisters a tool of the older `navigator.modelContext` by its handle', () => {
    const unregister = vi.fn()
    stubModelContext('navigator', { registerTool: vi.fn(() => ({ unregister })) })
    const controller = new AbortController()

    registerWebMcpTools([tool], { signal: controller.signal })
    controller.abort()

    expect(unregister).toHaveBeenCalledOnce()
  })

  it('unregisters a tool of the older `navigator.modelContext` by name, without a handle', () => {
    const unregisterTool = vi.fn()
    stubModelContext('navigator', { registerTool: vi.fn(), unregisterTool })
    const controller = new AbortController()

    registerWebMcpTools([tool], { signal: controller.signal })
    controller.abort()

    expect(unregisterTool).toHaveBeenCalledWith('kong_plugin_form.get_value')
  })

  it('skips a tool the browser rejects', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    stubModelContext('document', {
      registerTool: vi.fn((t: { name: string }) => {
        if (t.name === 'bad') throw new Error('duplicate')
      }),
    })

    expect(registerWebMcpTools([{ ...tool, name: 'bad' }, tool], { signal: new AbortController().signal }))
      .toEqual(['kong_plugin_form.get_value'])
  })
})
