import { defineComponent, h } from 'vue'
import { describe, expect, it } from 'vitest'
import { Form } from '@kong-ui-public/freeform'

import NodeFormStatic from './NodeFormStatic.vue'
import { useEditorStore } from '../store/store'
import { provideConfirmModal } from '../composables/useConflictConfirm'
import { mountWithStore } from '../../test-utils/mount'
import { DATAKIT_PLUGIN_SCHEMA } from '../../test-utils/schema'

import type { DatakitPluginData, NodeName } from '../../types'

async function mountStaticForm(values: Record<string, unknown>) {
  const pluginData = {
    config: { nodes: [{ name: 'STATIC', type: 'static', values }] },
  } as DatakitPluginData

  const Wrapper = defineComponent({
    setup() {
      const { getNodeByName } = useEditorStore()
      provideConfirmModal(async () => true)
      const nodeId = getNodeByName('STATIC' as NodeName)!.id
      return () => h(Form, { schema: DATAKIT_PLUGIN_SCHEMA, data: pluginData }, () => h(NodeFormStatic, { nodeId }))
    },
  })

  return mountWithStore(Wrapper, { pluginData })
}

describe('<NodeFormStatic />', () => {
  it('keeps the types of values that were not edited', async () => {
    const { screen, store } = await mountStaticForm({ CODE: '123', FLAG: 'true', NAME: 'x' })
    const input = screen.getByTestId('ff-value-values.2')

    await input.clear()
    await input.fill('y')
    input.element().blur()

    await expect.poll(() => store.toConfigNodes()[0]).toHaveProperty('values', { CODE: '123', FLAG: 'true', NAME: 'y' })
  })

  it('parses the edited value from its text', async () => {
    const { screen, store } = await mountStaticForm({ COUNT: 'x' })
    const input = screen.getByTestId('ff-value-values.0')

    await input.clear()
    await input.fill('42')
    input.element().blur()

    await expect.poll(() => store.toConfigNodes()[0]).toHaveProperty('values', { COUNT: 42 })
  })
})
