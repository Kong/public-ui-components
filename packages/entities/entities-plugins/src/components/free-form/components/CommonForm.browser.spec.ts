import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderComponent } from '@test-utils/browser'
import CommonForm from './CommonForm.vue'
import { FEATURE_FLAGS } from '../../../constants'
import { FORMS_CONFIG } from '../const'
import { StringField, MapField } from '@kong-ui-public/freeform'

describe('<CommonForm />', () => {
  const createBaseSchema = () => ({
    type: 'record',
    fields: [
      {
        config: {
          type: 'record',
          fields: [
            { some_setting: { type: 'string' } },
          ],
        },
      },
    ],
  })

  const createScopeOptions = (disabled = false, defaults = {}) => ({
    disabled,
    global: {
      label: 'Global',
      description: 'Plugin will apply to all requests',
    },
    scoped: {
      label: 'Scoped',
      description: 'Specific Services, Routes, Consumers, and/or Consumer Groups',
    },
    entityFields: [
      {
        name: 'service',
        entity: 'services',
        label: 'Service',
        placeholder: 'Select a Service',
        help: 'The service this plugin will target',
        labelField: 'name',
        fields: ['name', 'id'],
        disabled: false,
        disabledTooltip: '',
      },
      {
        name: 'route',
        entity: 'routes',
        label: 'Route',
        placeholder: 'Select a Route',
        help: 'The route this plugin will target',
        labelField: 'name',
        fields: ['name', 'id'],
        disabled: false,
        disabledTooltip: '',
      },
    ],
    defaults,
  })

  const createBaseModel = () => ({
    enabled: true,
    config: {},
  })

  const mountCommonForm = async (overrides: {
    schema?: any
    scopeOptions?: any
    model?: any
    isEditing?: boolean
    onFormChange?: any
    provide?: any
    [key: string]: any
  } = {}) => {
    const {
      schema = createBaseSchema(),
      scopeOptions = createScopeOptions(),
      model = createBaseModel(),
      isEditing = false,
      onFormChange = vi.fn(),
      provide,
      ...extraProps
    } = overrides

    const mountOptions: any = {
      props: {
        schema,
        scopeOptions,
        model,
        isEditing,
        onFormChange,
        pluginName: 'test-plugin',
        ...extraProps,
      },
    }

    // The code editor injects the form config (the Cypress spec ran without it, and Vue's error
    // handler failed the test only after the spec had finished)
    mountOptions.global = {
      provide: {
        [FORMS_CONFIG]: { app: 'konnect', apiBaseUrl: '/us/kong-api', controlPlaneId: 'cp-1' },
        ...provide,
      },
    }

    return renderComponent(CommonForm as any, mountOptions)
  }

  it('Advanced fields should be visible when it has content', async () => {
    const screen = await mountCommonForm({
      schema: {
        type: 'record',
        fields: [
          {
            config: {
              type: 'record',
              fields: [
                {
                  foo: {
                    type: 'string',
                    required: true,
                  },
                },
                {
                  bar: {
                    type: 'string',
                  },
                },
              ],
            },
          },
        ],
      },
    })

    await expect.element(screen.getByTestId('ff-advanced-fields-container')).toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-advanced-fields-container')).toBeVisible()
  })

  it('renders config-driven string field renderers', async () => {
    const screen = await mountCommonForm({
      schema: {
        type: 'record',
        fields: [
          {
            config: {
              type: 'record',
              fields: [
                {
                  replace: {
                    type: 'record',
                    fields: [
                      { body: { type: 'string' } },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
      model: {
        enabled: true,
        config: {
          replace: {
            body: 'test body',
          },
        },
      },
      fieldRenderers: [
        {
          match: 'config.replace.body',
          component: StringField,
          propsOverrides: {
            multiline: true,
            rows: 3,
          },
        },
      ],
    } as any)

    const body = screen.getByTestId('ff-config.replace.body')
    await expect.element(body).toBeInTheDocument()
    expect(body.element().matches('textarea')).toBe(true)
  })

  it('renders config-driven key value renderers', async () => {
    const screen = await mountCommonForm({
      schema: {
        type: 'record',
        fields: [
          {
            config: {
              type: 'record',
              fields: [
                {
                  custom_fields_by_lua: {
                    type: 'map',
                    keys: { type: 'string' },
                    values: { type: 'string' },
                  },
                },
              ],
            },
          },
        ],
      },
      model: {
        enabled: true,
        config: {
          custom_fields_by_lua: {
            my_key: 'my_value',
          },
        },
      },
      fieldRenderers: [
        {
          match: 'config.custom_fields_by_lua',
          component: MapField,
          propsOverrides: {
            appearance: { string: { multiline: true } },
          },
        },
      ],
    } as any)

    await expect.element(screen.getByTestId('ff-map-container-config.custom_fields_by_lua.0').getByCss('textarea')).toBeInTheDocument()
  })

  it('Advanced fields should be hidden when it is empty', async () => {
    const screen = await mountCommonForm({
      schema: {
        type: 'record',
        fields: [
          {
            config: {
              type: 'record',
              fields: [
                {
                  foo: {
                    type: 'string',
                    required: true,
                  },
                },
              ],
            },
          },
        ],
      },
    })

    await expect.element(screen.getByTestId('ff-advanced-fields-container')).toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-advanced-fields-container')).not.toBeVisible()
  })

  it('Advanced fields container should not exist when all fields are advanced', async () => {
    const screen = await mountCommonForm({
      schema: {
        type: 'record',
        fields: [
          {
            config: {
              type: 'record',
              fields: [
                {
                  foo: {
                    type: 'string',
                  },
                },
                {
                  bar: {
                    type: 'string',
                  },
                },
              ],
            },
          },
        ],
      },
    })

    // All fields are optional (no required fields), so all are categorized as advanced.
    // The AdvancedFields container should not be rendered (v-if="!allFieldsAdvanced").
    await expect.element(screen.getByTestId('ff-advanced-fields-container')).not.toBeInTheDocument()

    // All fields should still be rendered in the default visible section
    await expect.element(screen.getByCss('.ff-default-visible-fields').getByTestId('ff-config.foo')).toBeInTheDocument()
    await expect.element(screen.getByCss('.ff-default-visible-fields').getByTestId('ff-config.bar')).toBeInTheDocument()
  })

  describe('Condition field', () => {
    it('should not render condition field when the condition flag is off', async () => {
      const screen = await mountCommonForm()

      await expect.element(screen.getByTestId('ff-condition')).not.toBeInTheDocument()
    })

    it('should render condition field when the condition flag is on', async () => {
      const screen = await mountCommonForm({
        provide: { [FEATURE_FLAGS.KM_2306_CONDITION_FIELD_314]: true },
      })

      await expect.element(screen.getByTestId('ff-condition')).toBeInTheDocument()
    })
  })

  describe('Editor mode switcher', () => {
    beforeEach(() => {
      // Create the teleport target element for the editor mode switcher
      const el = document.createElement('div')
      el.id = 'plugin-form-page-actions'
      document.body.appendChild(el)
    })

    afterEach(() => {
      document.getElementById('plugin-form-page-actions')?.remove()
    })

    it('should not render editor mode switcher when KM_2262_CODE_MODE feature flag is not provided', async () => {
      const screen = await mountCommonForm()

      await expect.element(screen.getByTestId('plugin-editor-mode-switcher')).not.toBeInTheDocument()
    })

    it('should render editor mode switcher when KM_2262_CODE_MODE feature flag is enabled', async () => {
      const screen = await mountCommonForm({
        provide: {
          [FEATURE_FLAGS.KM_2262_CODE_MODE]: true,
        },
      })

      await expect.element(screen.getByTestId('plugin-editor-mode-switcher')).toBeInTheDocument()
    })

    it('should default to form mode and show form sections', async () => {
      const screen = await mountCommonForm({
        provide: {
          [FEATURE_FLAGS.KM_2262_CODE_MODE]: true,
        },
      })

      // Form sections should be visible
      await expect.element(screen.getByTestId('form-section-plugin-scope')).toBeInTheDocument()
      await expect.element(screen.getByTestId('form-section-plugin-config')).toBeInTheDocument()
      await expect.element(screen.getByTestId('form-section-general-info')).toBeInTheDocument()

      // Code editor should not exist
      await expect.element(screen.getByTestId('plugin-code-editor')).not.toBeInTheDocument()
    })

    it('should switch to code editor when clicking code mode option', async () => {
      const screen = await mountCommonForm({
        provide: {
          [FEATURE_FLAGS.KM_2262_CODE_MODE]: true,
        },
      })

      // Click the "Code editor" option in the segmented control
      await screen.getByTestId('plugin-editor-mode-switcher').getByText('Code editor').click()

      // Code editor should now be visible
      await expect.element(screen.getByTestId('plugin-code-editor')).toBeInTheDocument()
      // Let Monaco finish loading before the test ends, so unmounting doesn't cancel its pending work
      await expect.element(screen.getByTestId('plugin-code-editor').getByCss('.view-lines')).toBeInTheDocument()

      // Form sections should not exist
      await expect.element(screen.getByTestId('form-section-plugin-scope')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('form-section-plugin-config')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('form-section-general-info')).not.toBeInTheDocument()
    })

    it('should switch back to form mode from code mode', async () => {
      const screen = await mountCommonForm({
        provide: {
          [FEATURE_FLAGS.KM_2262_CODE_MODE]: true,
        },
      })

      // Switch to code mode
      await screen.getByTestId('plugin-editor-mode-switcher').getByText('Code editor').click()
      await expect.element(screen.getByTestId('plugin-code-editor')).toBeInTheDocument()

      // Switch back to form mode
      await screen.getByTestId('plugin-editor-mode-switcher').getByText('Visual editor').click()

      // Form sections should be visible again
      await expect.element(screen.getByTestId('form-section-plugin-scope')).toBeInTheDocument()
      await expect.element(screen.getByTestId('form-section-plugin-config')).toBeInTheDocument()
      await expect.element(screen.getByTestId('form-section-general-info')).toBeInTheDocument()

      // Code editor should not exist
      await expect.element(screen.getByTestId('plugin-code-editor')).not.toBeInTheDocument()
    })
  })
})
