import { afterEach, describe, expect, it, vi } from 'vitest'
import english from '../../../../../../locales/en.json'

describe('DataKit node descriptions', () => {
  afterEach(() => vi.restoreAllMocks())

  it('loads HTML descriptions without FormatJS errors', async () => {
    const consoleError = vi.spyOn(console, 'error')
    const { CONFIG_NODE_META_MAP } = await import('./node')
    const nodeTypes = english.plugins['free-form'].datakit.flow_editor.node_types

    expect(CONFIG_NODE_META_MAP.jq.description).toBe(nodeTypes.jq.description)
    expect(CONFIG_NODE_META_MAP.static.description).toBe(nodeTypes.static.description)
    expect(consoleError).not.toHaveBeenCalled()
  })
})
