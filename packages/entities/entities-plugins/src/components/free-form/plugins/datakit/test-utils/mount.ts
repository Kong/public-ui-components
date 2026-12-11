import { defineComponent, h } from 'vue'
import { vi } from 'vitest'
import { renderComponent } from '@test-utils/browser'
import { FORMS_CONFIG } from '../../../const'
import { provideEditorStore } from '../flow-editor/store/store'

import type { Component } from 'vue'
import type { MountingOptions } from '@vue/test-utils'
import type { DatakitPluginData } from '../types'
import type { EditorStore } from './store'

interface MountWithStoreOptions {
  pluginData?: DatakitPluginData
  props?: Record<string, unknown>
  isEditing?: boolean
  global?: MountingOptions<any>['global']
}

/**
 * Render a flow editor component under a real editor store (for Vitest Browser Mode).
 *
 * Every store `onChange` is recorded by the returned `onStoreChange` spy.
 * Returns the store so tests can assert on its state or serialization.
 */
export async function mountWithStore(
  component: Component,
  { pluginData = { config: { nodes: [] } }, props = {}, isEditing = false, global = {} }: MountWithStoreOptions = {},
) {
  const onStoreChange = vi.fn()
  let store!: EditorStore

  const Harness = defineComponent({
    setup() {
      store = provideEditorStore(pluginData, { isEditing, onChange: onStoreChange })
      return () => h(component, props)
    },
  })

  const screen = await renderComponent(Harness, {
    global: {
      ...global,
      provide: {
        [FORMS_CONFIG]: { app: 'konnect' },
        ...global.provide,
      },
    },
  })

  return { screen, store, onStoreChange }
}
