import { describe, expect, it, vi } from 'vitest'
import { renderComponent } from '@test-utils/browser'
import RequestCalloutForm from './RequestCalloutForm.vue'
import { FORMS_CONFIG } from '../../const'
import type { FormConfig, FormSchema } from '@kong-ui-public/freeform'

const schema = {
  type: 'record',
  fields: [{
    config: {
      type: 'record',
      required: true,
      fields: [
        { callouts: { type: 'array', required: true, elements: { type: 'record', fields: [{ name: { type: 'string' } }] } } },
        { upstream: { type: 'record', fields: [{ by_lua: { type: 'string' } }] } },
        { cache: { type: 'record', fields: [{ ttl: { type: 'integer', default: 300 } }] } },
      ],
    },
  }],
} as FormSchema

const mountForm = async (formConfig?: FormConfig) => {
  const onFormChange = vi.fn()
  const screen = await renderComponent(RequestCalloutForm, {
    props: { schema, model: {}, isEditing: false, pluginName: 'request-callout', onFormChange, formConfig },
    global: { provide: { [FORMS_CONFIG]: { app: 'konnect', apiBaseUrl: '/us/kong-api', controlPlaneId: '123' } } },
  })
  return { screen, onFormChange }
}

describe('RequestCalloutForm - host formConfig', () => {
  it('applies the host transformLabel', async () => {
    const { screen } = await mountForm({ transformLabel: (label) => `host:${label}` })

    await expect.element(screen.getByTestId('ff-label-config.callouts')).toHaveTextContent('host:')
  })

  it('runs the host prepareFormData together with its own', async () => {
    const hostPrepare = vi.fn((data: any) => ({
      ...data,
      name: 'from-host',
      config: {
        ...data.config,
        callouts: [{ name: 'from-host', depends_on: [], request: { body: {} } }],
      },
    }))
    const { onFormChange } = await mountForm({ prepareFormData: hostPrepare })

    await vi.waitFor(() => {
      const payload = onFormChange.mock.lastCall?.[0]
      expect(payload?.name).toBe('from-host')
      // Set by the plugin's own prepareFormData
      expect(payload?.config?.callouts?.[0]?.request?.body?.custom).toEqual({})
    })
  })
})
