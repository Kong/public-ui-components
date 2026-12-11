import { h, ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import * as monaco from 'monaco-editor'
import { mockRequest, renderComponent } from '@test-utils/browser'
import { FORMS_CONFIG } from '../../const'

import { getPluginConfig } from '../../plugin-registry'
import { usePreferences } from './composables'
import { goldenFixtures } from './test-utils/fixtures'
import { DATAKIT_PLUGIN_SCHEMA } from './test-utils/schema'

import type { DatakitPluginData, EditorMode } from './types'

const DatakitForm = getPluginConfig('datakit')!.component

const schema = {
  type: 'record',
  fields: [{
    config: {
      type: 'record',
      fields: [
        { nodes: { type: 'array', elements: { type: 'record', fields: [] } } },
        { debug: { type: 'boolean' } },
        { ca_certificates: { type: 'array', elements: { type: 'string' } } },
        { resources: { type: 'record', fields: [] } },
      ],
    },
  }],
}

const CODE_ONLY_CONFIG = goldenFixtures.find(({ id }) => id === 'authenticate-third-party-with-dynamic-url')!.pluginData.config

interface MountOptions {
  app?: 'konnect' | 'kongManager'
  editorMode?: EditorMode
  model?: DatakitPluginData
  isEditing?: boolean
  pluginSchema?: object
}

async function mountForm({ app = 'konnect', editorMode = 'code', model = { config: {} } as DatakitPluginData, isEditing = false, pluginSchema = schema }: MountOptions = {}) {
  usePreferences().editorMode.value = editorMode

  await mockRequest({ method: 'get', url: '**/ca_certificates*', body: { data: [], next: null } })

  const onFormChange = vi.fn()
  const onValidityChange = vi.fn()

  const Host = () => h('main', [
    h('div', { id: 'plugin-form-page-actions' }),
    h(DatakitForm as any, {
      schema: pluginSchema,
      model,
      pluginName: 'datakit',
      isEditing,
      onFormChange,
      onValidityChange,
    }),
  ])

  const screen = await renderComponent(Host, {
    global: {
      provide: {
        [FORMS_CONFIG]: app === 'konnect'
          ? { app: 'konnect', apiBaseUrl: '/us/kong-api', controlPlaneId: '123' }
          : { app: 'kongManager', apiBaseUrl: '/kong-manager' },
      },
    },
  })

  /** The payload of the last `validity-change` event */
  const lastValidity = () => onValidityChange.mock.lastCall?.[0]
  /** The payload of the last `form-change` event */
  const lastFormData = () => onFormChange.mock.lastCall?.[0]
  const flowOption = () => screen.getByCss('[data-testid="datakit-editor-mode-switcher"] [data-testid="flow-option"]')

  return { screen, lastValidity, lastFormData, flowOption }
}

/** Replace the code editor content, as if the user typed it. */
async function setCode(screen: Awaited<ReturnType<typeof renderComponent>>, code: string) {
  await expect.element(screen.getByCss('.dk-code-editor .monaco-editor'), { timeout: 20000 }).toBeVisible()
  monaco.editor.getEditors()[0].setValue(code)
}

describe('<DatakitForm />', () => {
  it('teleports actions to a target mounted in the same tree and unmounts cleanly', async () => {
    const showForm = ref(true)
    const Host = () => h('main', [
      h('div', { id: 'plugin-form-page-actions' }),
      showForm.value
        ? h(DatakitForm as any, {
          schema: { type: 'record', fields: [] },
          model: { config: {} },
          pluginName: 'datakit',
          isEditing: false,
          onFormChange: () => {},
        })
        : h('div', { 'data-testid': 'done-page' }),
    ])

    const screen = await renderComponent(Host, {
      global: {
        provide: {
          [FORMS_CONFIG]: { app: 'konnect' },
        },
        stubs: {
          DynamicLayout: true,
          KSegmentedControl: true,
        },
      },
    })

    await expect.element(
      screen.getByCss('#plugin-form-page-actions').getByTestId('datakit-editor-mode-switcher'),
    ).toBeInTheDocument()

    showForm.value = false

    await expect.element(screen.getByTestId('done-page')).toBeInTheDocument()
    await expect.element(screen.getByTestId('datakit-editor-mode-switcher')).not.toBeInTheDocument()
  })

  describe('saving from the code editor (Konnect)', () => {
    it('accepts a flow-compatible config and keeps the flow editor available', async () => {
      const { screen, lastValidity, lastFormData, flowOption } = await mountForm()
      await setCode(screen, 'config:\n  nodes:\n  - name: JQ\n    type: jq\n    jq: "."\n')

      await expect.poll(lastValidity).toEqual({ model: 'config', valid: true })
      await expect.poll(() => lastFormData()?.config?.nodes?.[0]?.name).toBe('JQ')
      await expect.element(flowOption()).not.toHaveAttribute('disabled')
    })

    it('does not block saving a config the flow editor cannot represent', async () => {
      const { screen, lastValidity, lastFormData, flowOption } = await mountForm()
      await setCode(screen, `config: ${JSON.stringify(CODE_ONLY_CONFIG)}`)

      await expect.poll(lastValidity).toEqual({ model: 'config', valid: true })
      await expect.poll(() => lastFormData()?.config?.nodes?.[3]?.inputs?.url).toBe('BUILD_URL')
      await expect.element(flowOption()).toHaveAttribute('disabled')
    })

    it('explains why the flow editor is unavailable', async () => {
      const { screen, flowOption } = await mountForm()
      await setCode(screen, `config: ${JSON.stringify(CODE_ONLY_CONFIG)}`)

      await flowOption().getByCss('.dk-option-label').hover({ force: true })
      await expect.element(screen.getByCss('.popover-content')).toHaveTextContent('nodes[3].inputs')
      await expect.element(screen.getByCss('.popover-content')).toHaveTextContent('Unrecognized key: "url"')
    })

    it('does not render config content as HTML in the reason', async () => {
      const { screen, flowOption } = await mountForm()
      await setCode(screen, 'config:\n  nodes:\n  - name: X\n    type: "<img src=x>"\n')

      await flowOption().getByCss('.dk-option-label').hover({ force: true })
      await expect.element(screen.getByCss('.popover-content')).toHaveTextContent('unknown node type "<img src=x>"')
      await expect.element(screen.getByCss('.popover-content img')).not.toBeInTheDocument()
    })

    it('blocks saving when the YAML cannot be parsed', async () => {
      const { screen, lastValidity, flowOption } = await mountForm()
      await setCode(screen, 'config:\n  nodes: [\n')

      await expect.poll(lastValidity).toHaveProperty('valid', false)
      await expect.poll(() => lastValidity()?.error).toEqual(expect.any(String))
      await expect.poll(() => lastValidity()?.error).not.toBe('')
      await expect.element(flowOption()).toHaveAttribute('disabled')
    })

    it('makes the flow editor available again once the config is fixed', async () => {
      const { screen, flowOption } = await mountForm()
      await setCode(screen, `config: ${JSON.stringify(CODE_ONLY_CONFIG)}`)
      await expect.element(flowOption()).toHaveAttribute('disabled')

      await setCode(screen, 'config:\n  nodes:\n  - name: JQ\n    type: jq\n')
      await expect.element(flowOption()).not.toHaveAttribute('disabled')
    })
  })

  describe('saving from the code editor (Kong Manager)', () => {
    it('always uses the code editor and never blocks schema-invalid configs', async () => {
      const { screen, lastValidity, lastFormData } = await mountForm({ app: 'kongManager', editorMode: 'flow' })

      await expect.element(screen.getByTestId('datakit-editor-mode-switcher')).not.toBeInTheDocument()
      await setCode(screen, `config: ${JSON.stringify(CODE_ONLY_CONFIG)}`)

      await expect.poll(lastValidity).toEqual({ model: 'config', valid: true })
      await expect.poll(() => lastFormData()?.config?.nodes?.[3]?.inputs?.url).toBe('BUILD_URL')
    })
  })

  describe('opening a new plugin', () => {
    it('uses the flow editor', async () => {
      const { screen, flowOption } = await mountForm({ editorMode: 'flow' })

      await expect.element(flowOption()).not.toHaveAttribute('disabled')
      await expect.element(screen.getByCss('.dk-flow-editor')).toBeInTheDocument()
    })
  })

  describe('opening an existing plugin', () => {
    it('uses the flow editor when the saved config can be represented', async () => {
      const { screen, flowOption } = await mountForm({ editorMode: 'flow', isEditing: true, model: { config: { nodes: [{ name: 'JQ', type: 'jq', jq: '.' }] } as DatakitPluginData['config'] } })

      await expect.element(flowOption()).not.toHaveAttribute('disabled')
      await expect.element(screen.getByCss('.dk-flow-editor')).toBeInTheDocument()
    })

    it('falls back to the code editor when the saved config cannot be represented in the flow editor', async () => {
      const { screen, flowOption } = await mountForm({ editorMode: 'flow', isEditing: true, model: { config: CODE_ONLY_CONFIG } })

      await expect.element(flowOption()).toHaveAttribute('disabled')
      await expect.element(screen.getByCss('.dk-code-editor')).toBeInTheDocument()
      await expect.element(screen.getByCss('.dk-flow-editor')).not.toBeInTheDocument()
    })

    it('keeps fields the flow editor does not support in the form data', async () => {
      const { lastFormData } = await mountForm({ editorMode: 'flow', isEditing: true, model: { config: CODE_ONLY_CONFIG } })

      await expect.poll(() => lastFormData()?.config?.nodes?.[3]?.inputs?.url).toBe('BUILD_URL')
    })

    it('uses the flow editor for unsupported fields the gateway filled with null', async () => {
      // A call node as the gateway returns it (AMV-57)
      const config = {
        debug: false,
        resources: null,
        nodes: [{
          name: 'CALL',
          type: 'call',
          method: 'POST',
          url: 'http://localhost:8000/chat',
          input: null,
          inputs: { body: 'request.body', headers: null, http_proxy: null, https_proxy: null, proxy_auth_password: null, proxy_auth_username: null, query: null, url: null },
          output: null,
          outputs: null,
          ssl_server_name: null,
          ssl_verify: true,
          timeout: null,
        }],
      } as unknown as DatakitPluginData['config']

      const { screen, flowOption } = await mountForm({ editorMode: 'flow', isEditing: true, model: { config }, pluginSchema: DATAKIT_PLUGIN_SCHEMA })

      await expect.element(flowOption()).not.toHaveAttribute('disabled')
      await expect.element(screen.getByCss('.dk-flow-editor')).toBeInTheDocument()
    })

    it('stays in the code editor after the fallback until switching back', async () => {
      const { screen, flowOption } = await mountForm({ editorMode: 'flow', isEditing: true, model: { config: CODE_ONLY_CONFIG } })
      await expect.element(flowOption()).toHaveAttribute('disabled')

      // Removing the unsupported fields makes the flow editor available, without switching to it
      await setCode(screen, 'config:\n  nodes:\n  - name: JQ\n    type: jq\n    jq: "."\n')
      await expect.element(flowOption()).not.toHaveAttribute('disabled')
      await expect.element(screen.getByCss('.dk-code-editor')).toBeInTheDocument()
      await expect.element(screen.getByCss('.dk-flow-editor')).not.toBeInTheDocument()

      await flowOption().click()
      await expect.element(screen.getByCss('.dk-flow-editor')).toBeInTheDocument()
    })
  })

  describe('advanced configuration', () => {
    const pluginSchema = (supportsCaCertificates: boolean) => ({
      type: 'record',
      fields: [{
        config: {
          type: 'record',
          fields: [
            { nodes: { type: 'array', elements: { type: 'record', fields: [] } } },
            { debug: { type: 'boolean' } },
            ...(supportsCaCertificates ? [{ ca_certificates: { type: 'array', elements: { type: 'string' } } }] : []),
          ],
        },
      }],
    })

    const mountForm = async (supportsCaCertificates: boolean) => {
      usePreferences().editorMode.value = 'flow'
      await mockRequest({ method: 'get', url: '**/ca_certificates*', body: { data: [], next: null } })

      return renderComponent(() => h(DatakitForm as any, {
        schema: pluginSchema(supportsCaCertificates),
        model: { config: {} },
        pluginName: 'datakit',
        isEditing: false,
        onFormChange: () => {},
      }), {
        global: {
          provide: {
            [FORMS_CONFIG]: { app: 'konnect', apiBaseUrl: '/us/kong-api', controlPlaneId: '123' },
          },
        },
      })
    }

    it('shows CA certificates when the gateway supports them', async () => {
      const screen = await mountForm(true)

      await expect.element(screen.getByTestId('form-section-advanced')).toBeInTheDocument()
      await expect.element(screen.getByTestId('dk-advanced-configuration-collapse')).toBeInTheDocument()
    })

    it('is hidden when the gateway does not support CA certificates', async () => {
      const screen = await mountForm(false)

      await expect.element(screen.getByTestId('form-section-plugin-config')).toBeInTheDocument()
      await expect.element(screen.getByTestId('form-section-advanced')).not.toBeInTheDocument()
      await expect.element(screen.getByCss('.k-alert.danger')).not.toBeInTheDocument()
    })
  })

  describe('with the gateway schema', () => {
    // `resources.vault` is a map in the gateway schema, which the form keys by internal ids (`kid:N`)
    const VAULT_CONFIG = {
      nodes: [{ name: 'JQ', type: 'jq', jq: '.', inputs: { token: 'vault.TOKEN' } }],
      resources: { vault: { TOKEN: '{vault://env/token}' } },
    } as unknown as DatakitPluginData['config']

    const codeEditorValue = async (screen: Awaited<ReturnType<typeof renderComponent>>) => {
      await expect.element(screen.getByCss('.dk-code-editor .monaco-editor'), { timeout: 20000 }).toBeVisible()
      return monaco.editor.getEditors()[0].getValue()
    }

    it('shows map keys by name in the code editor', async () => {
      const { screen } = await mountForm({ isEditing: true, model: { config: VAULT_CONFIG }, pluginSchema: DATAKIT_PLUGIN_SCHEMA })

      const value = await codeEditorValue(screen)
      expect(value).toContain('TOKEN: \'{vault://env/token}\'')
      expect(value).not.toContain('kid:')
    })

    it('keeps map keys by name when switching from the flow editor to the code editor', async () => {
      const { screen, lastFormData, flowOption } = await mountForm({ editorMode: 'flow', isEditing: true, model: { config: VAULT_CONFIG }, pluginSchema: DATAKIT_PLUGIN_SCHEMA })
      await expect.element(screen.getByCss('.dk-flow-editor')).toBeInTheDocument()

      await expect.element(flowOption()).not.toHaveAttribute('disabled')
      await screen.getByTestId('code-option').click()

      const value = await codeEditorValue(screen)
      expect(value).toContain('TOKEN: \'{vault://env/token}\'')
      expect(value).not.toContain('kid:')
      await expect.poll(() => lastFormData()?.config?.resources?.vault).toEqual({ TOKEN: '{vault://env/token}' })
    })
  })
})
