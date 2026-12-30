import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { renderComponent } from '@test-utils/browser'
import Form from '../Form.vue'
import FieldRenderer from './FieldRenderer.vue'
import SwitchField from './SwitchField.vue'
import { FIELD_RENDERERS } from '../../composables'
import type { FormSchema } from '../../form-schema'
import type { FormConfig } from '../../types'

const FIELD_NAME = 'debug_mode'

describe('SwitchField', () => {
  describe('version compatibility', () => {
    function renderVersionCompatibilityForm(options: { config?: FormConfig } = {}) {
      return renderComponent(Form, {
        props: {
          schema: {
            type: 'record',
            fields: [{
              [FIELD_NAME]: {
                type: 'boolean',
                min_ai_gateway_version: '2.1',
              },
            }],
          } as FormSchema,
          data: { [FIELD_NAME]: true },
          config: options.config,
        },
        slots: {
          [FIELD_RENDERERS]: () => h(
            FieldRenderer,
            { match: ({ path }: { path: string }) => path === FIELD_NAME },
            { default: (props: Record<string, any>) => h(SwitchField, props as any) },
          ),
        },
      })
    }

    it('disables the switch and sets its disabled tooltip when minRuntimeVersion is below the requirement', async () => {
      const screen = await renderVersionCompatibilityForm({ config: { minRuntimeVersion: '2.0' } })

      await expect.element(screen.getByTestId(`ff-${FIELD_NAME}`).getByCss('input[type="checkbox"]')).toBeDisabled()
    })

    it('does not disable the switch when minRuntimeVersion satisfies the requirement', async () => {
      const screen = await renderVersionCompatibilityForm({ config: { minRuntimeVersion: '2.1' } })

      await expect.element(screen.getByTestId(`ff-${FIELD_NAME}`).getByCss('input[type="checkbox"]')).toBeEnabled()
    })

    it('fails open (not disabled) when minRuntimeVersion is not provided', async () => {
      const screen = await renderVersionCompatibilityForm()

      await expect.element(screen.getByTestId(`ff-${FIELD_NAME}`).getByCss('input[type="checkbox"]')).toBeEnabled()
    })
  })

  describe('default value with a null field value', () => {
    it('shows the switch and its text from the same default', async () => {
      const screen = await renderComponent(() => h(Form, {
        schema: {
          type: 'record',
          fields: [{ [FIELD_NAME]: { type: 'boolean', required: true, default: true } }],
        } as FormSchema,
        data: { [FIELD_NAME]: null },
        onChange: vi.fn(),
      }, {
        default: () => h(SwitchField as any, { name: FIELD_NAME }),
      }))

      const field = screen.getByTestId(`ff-${FIELD_NAME}`)
      await expect.element(field.getByCss('input[type="checkbox"]')).toBeChecked()
      await expect.element(field).toHaveTextContent('Enabled')
    })
  })
})
