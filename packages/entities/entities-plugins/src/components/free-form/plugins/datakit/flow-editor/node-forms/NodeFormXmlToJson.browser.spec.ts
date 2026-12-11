import { defineComponent, h } from 'vue'
import { beforeEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { renderComponent } from '@test-utils/browser'
import { Form } from '@kong-ui-public/freeform'
import { FORMS_CONFIG } from '../../../../const'

import NodeFormXmlToJson from './NodeFormXmlToJson.vue'
import { provideEditorStore } from '../store/store'
import { provideConfirmModal } from '../composables/useConflictConfirm'

import type { FormSchema } from '@kong-ui-public/freeform'
import type { DatakitPluginData } from '../../types'

type EditorStore = ReturnType<typeof provideEditorStore>

const XML_TO_JSON_FIELDS = [
  { name: { type: 'string', required: true } },
  { type: { type: 'string', required: true } },
  { input: { type: 'string' } },
  { output: { type: 'string' } },
  { recognize_type: { type: 'boolean', default: true } },
  { attributes_block_name: { type: 'string' } },
  { attributes_name_prefix: { type: 'string' } },
  { text_block_name: { type: 'string', default: '#text' } },
  { text_as_property: { type: 'boolean', default: false } },
  { xpath: { type: 'string' } },
]

const FORCE_ARRAY_PATHS_FIELD = {
  force_array_paths: { type: 'array', elements: { type: 'string' }, default: [] },
}

/** The plugin schema served by the gateway, with or without `force_array_paths`. */
function pluginSchema(supportsForceArrayPaths: boolean): FormSchema {
  return {
    type: 'record',
    fields: [{
      config: {
        type: 'record',
        fields: [{
          nodes: {
            type: 'array',
            elements: {
              type: 'record',
              fields: [],
              subschema_definitions: {
                xml_to_json: {
                  type: 'record',
                  fields: supportsForceArrayPaths ? [...XML_TO_JSON_FIELDS, FORCE_ARRAY_PATHS_FIELD] : XML_TO_JSON_FIELDS,
                },
              },
            },
          },
        }],
      },
    }],
  } as unknown as FormSchema
}

async function mountNodeForm({ supportsForceArrayPaths = true, forceArrayPaths }: { supportsForceArrayPaths?: boolean, forceArrayPaths?: string[] } = {}) {
  const pluginData = {
    config: {
      nodes: [{
        name: 'XML',
        type: 'xml_to_json',
        attributes_name_prefix: '@',
        ...(forceArrayPaths && { force_array_paths: forceArrayPaths }),
      }],
    },
  } as DatakitPluginData

  let store!: EditorStore

  const Harness = defineComponent({
    setup() {
      store = provideEditorStore(pluginData)
      provideConfirmModal(async () => true)
      const nodeId = store.getNodeByName('XML' as never)!.id

      return () => h(Form, { schema: pluginSchema(supportsForceArrayPaths), data: pluginData }, () => h(NodeFormXmlToJson, { nodeId }))
    },
  })

  const screen = await renderComponent(Harness, {
    global: { provide: { [FORMS_CONFIG]: { app: 'konnect' } } },
  })

  const forceArrayPathsField = () => screen.getByTestId('ff-array-force_array_paths')
  const forceArrayPathInput = (index: number) => screen.getByTestId(`ff-force_array_paths.${index}`)
  /** The `.k-input` wrapper of a path input, like `.parents('.k-input')` */
  const forceArrayPathWrapper = (index: number) => screen.getByCss(`.k-input:has([data-testid="ff-force_array_paths.${index}"])`)
  const addForceArrayPath = () => screen.getByTestId('ff-add-item-btn-force_array_paths').first().click()
  const removeForceArrayPath = (index: number) => screen.getByTestId(`ff-array-remove-item-btn-force_array_paths.${index}`)

  return { screen, store, forceArrayPathsField, forceArrayPathInput, forceArrayPathWrapper, addForceArrayPath, removeForceArrayPath }
}

describe('<NodeFormXmlToJson /> force_array_paths', () => {
  // The real mouse stays where the previous test left it, and can hover a button of this test and open its tooltip over the next click
  beforeEach(async () => {
    await userEvent.unhover(document.body)
  })

  it('saves added paths to the node config', async () => {
    const { store, forceArrayPathInput, addForceArrayPath } = await mountNodeForm()

    await addForceArrayPath()
    await forceArrayPathInput(0).fill('store/product')
    await addForceArrayPath()
    await forceArrayPathInput(1).fill('soap:Envelope/soap:Body')

    await expect.poll(() => store.toConfigNodes()[0]).toHaveProperty('force_array_paths', ['store/product', 'soap:Envelope/soap:Body'])
  })

  it('shows existing paths and saves removals', async () => {
    const { store, forceArrayPathInput, removeForceArrayPath } = await mountNodeForm({ forceArrayPaths: ['store/product', 'store/tags'] })

    await expect.element(forceArrayPathInput(0)).toHaveValue('store/product')
    await expect.element(forceArrayPathInput(1)).toHaveValue('store/tags')

    await removeForceArrayPath(0).click()

    await expect.poll(() => store.toConfigNodes()[0]).toHaveProperty('force_array_paths', ['store/tags'])
  })

  it('does not flag a new path until it is touched', async () => {
    const { store, forceArrayPathInput, forceArrayPathWrapper, addForceArrayPath } = await mountNodeForm()

    await addForceArrayPath()

    await expect.element(forceArrayPathInput(0)).toHaveFocus()
    await expect.element(forceArrayPathWrapper(0)).not.toHaveClass('input-error')
    await expect.poll(() => store.invalidConfigNodeIds.value.size).toBe(0)

    forceArrayPathInput(0).element().blur()

    await expect.element(forceArrayPathWrapper(0)).toHaveClass('input-error')
  })

  it('keeps errors on the right items after a removal', async () => {
    const { forceArrayPathInput, forceArrayPathWrapper, removeForceArrayPath } = await mountNodeForm({ forceArrayPaths: ['store/product', '/bad', 'store/tags'] })

    await expect.element(forceArrayPathInput(1)).toBeInTheDocument()
    forceArrayPathInput(1).element().focus()
    forceArrayPathInput(1).element().blur()
    await expect.element(forceArrayPathWrapper(1)).toHaveClass('input-error')

    await removeForceArrayPath(0).click()

    await expect.element(forceArrayPathInput(0)).toHaveValue('/bad')
    await expect.element(forceArrayPathWrapper(0)).toHaveClass('input-error')
    await expect.element(forceArrayPathWrapper(1)).not.toHaveClass('input-error')
  })

  it('shows why a saved node is invalid when the form is opened', async () => {
    const { store, forceArrayPathWrapper } = await mountNodeForm({ forceArrayPaths: ['store/product', '/bad'] })

    await expect.element(forceArrayPathWrapper(0)).not.toHaveClass('input-error')
    await expect.element(forceArrayPathWrapper(1)).toHaveClass('input-error')
    await expect.poll(() => store.invalidConfigNodeIds.value.size).toBe(1)
  })

  it('shows the remaining invalid path after a removal', async () => {
    const { store, forceArrayPathInput, forceArrayPathWrapper, addForceArrayPath, removeForceArrayPath } = await mountNodeForm({ forceArrayPaths: ['store/product'] })

    await forceArrayPathInput(0).clear()
    await forceArrayPathInput(0).fill('/bad')
    forceArrayPathInput(0).element().blur()
    await addForceArrayPath()
    await expect.element(forceArrayPathInput(1)).toHaveFocus()

    // Remove without moving the focus, so the new empty path is never touched
    await expect.element(removeForceArrayPath(0)).toBeInTheDocument()
    removeForceArrayPath(0).element().dispatchEvent(new MouseEvent('click', { bubbles: true }))

    await expect.element(forceArrayPathInput(0)).toHaveValue('')
    await expect.element(forceArrayPathWrapper(0)).toHaveClass('input-error')
    await expect.poll(() => store.invalidConfigNodeIds.value.size).toBe(1)
  })

  it('flags paths longer than 256 characters', async () => {
    const { forceArrayPathInput, forceArrayPathWrapper, addForceArrayPath } = await mountNodeForm()

    await addForceArrayPath()
    await expect.element(forceArrayPathInput(0)).toBeInTheDocument()
    const input = forceArrayPathInput(0).element() as HTMLInputElement
    input.value = 'a'.repeat(257)
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.blur()

    await expect.element(forceArrayPathWrapper(0)).toHaveClass('input-error')
  })

  it('flags paths the gateway would reject', async () => {
    const { store, forceArrayPathInput, forceArrayPathWrapper, addForceArrayPath } = await mountNodeForm()

    await addForceArrayPath()
    await forceArrayPathInput(0).fill('/store/product')
    forceArrayPathInput(0).element().blur()

    await expect.element(forceArrayPathWrapper(0)).toHaveClass('input-error')
    await expect.element(forceArrayPathWrapper(0).getByCss('.help-text')).toHaveTextContent('store/product')
    await expect.poll(() => store.invalidConfigNodeIds.value.size).toBe(1)

    await forceArrayPathInput(0).clear()
    await forceArrayPathInput(0).fill('store/product')
    forceArrayPathInput(0).element().blur()

    await expect.element(forceArrayPathWrapper(0)).not.toHaveClass('input-error')
    await expect.poll(() => store.invalidConfigNodeIds.value.size).toBe(0)
  })

  it('is hidden when the gateway does not support it', async () => {
    const { screen, forceArrayPathsField } = await mountNodeForm({ supportsForceArrayPaths: false })

    await expect.element(screen.getByTestId('ff-xpath')).toBeInTheDocument()
    await expect.element(forceArrayPathsField()).not.toBeInTheDocument()
    await expect.element(screen.getByCss('.ff-field-error, [role="alert"]')).not.toBeInTheDocument()
  })
})
