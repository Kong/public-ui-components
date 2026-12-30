import { h } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { renderComponent } from '@test-utils/browser'
import StandardLayout from './StandardLayout.vue'
import { FEATURE_FLAGS, FREE_FORM_SCHEMA_MAP_KEY } from '../../../constants'
import { FORMS_CONFIG } from '../const'

describe('<StandardLayout />', () => {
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

  const createEmptyConfigSchema = () => ({
    type: 'record',
    fields: [
      {
        config: {
          type: 'record',
          fields: [],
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

  const mountStandardLayout = (overrides: {
    schema?: any
    scopeOptions?: any
    model?: any
    isEditing?: boolean
    onFormChange?: any
    provide?: any
  } = {}) => {
    const {
      schema = createBaseSchema(),
      scopeOptions = createScopeOptions(),
      model = createBaseModel(),
      isEditing = false,
      onFormChange = vi.fn(),
      provide,
    } = overrides

    return renderComponent(StandardLayout as any, {
      props: {
        schema,
        scopeOptions,
        model,
        isEditing,
        onFormChange,
        pluginName: 'test-plugin',
      },
      global: {
        provide: {
          // The code editor injects the form config (the Cypress spec ran without it, and Vue's error
          // handler failed the test only after the spec had finished)
          [FORMS_CONFIG]: { app: 'konnect', apiBaseUrl: '/us/kong-api', controlPlaneId: 'cp-1' },
          ...provide,
        },
      },
    })
  }

  const readSchemaMap = () => (window as any)[FREE_FORM_SCHEMA_MAP_KEY]

  it('should render with minimal required props', async () => {
    const screen = await mountStandardLayout()

    await expect.element(screen.getByCss('.ff-standard-layout')).toBeInTheDocument()

    // Verify all sections render
    await expect.element(screen.getByTestId('form-section-plugin-scope')).toBeInTheDocument()
    await expect.element(screen.getByTestId('form-section-plugin-config')).toBeInTheDocument()
    await expect.element(screen.getByTestId('form-section-general-info')).toBeInTheDocument()

    // Verify scope radio group renders
    await expect.element(screen.getByCss('.radio-group')).toBeInTheDocument()
    await expect.poll(() => screen.getByCss('.k-radio').elements()).toHaveLength(2)

    // Verify radio buttons are not disabled
    for (const radio of screen.getByCss('.k-radio').elements()) {
      expect(radio.hasAttribute('disabled')).toBe(false)
    }
  })

  it('should disable scope selection when disabled flag is true', async () => {
    const screen = await mountStandardLayout({
      scopeOptions: createScopeOptions(true), // disabled = true
    })

    // Verify component renders successfully
    await expect.element(screen.getByCss('.ff-standard-layout')).toBeInTheDocument()

    // Verify disabled-scope class exists
    await expect.element(screen.getByCss('.disabled-scope')).toBeInTheDocument()

    // Verify both radio buttons are disabled
    await expect.poll(() => screen.getByCss('.k-radio').elements()).toHaveLength(2)
    const radios = screen.getByCss('.k-radio')
    for (let i = 0; i < radios.elements().length; i++) {
      await expect.element(radios.nth(i).getByCss('input[type="radio"]')).toBeDisabled()
    }
  })

  it('should initialize scope from the scope defaults when creating new plugin', async () => {
    const onFormChangeSpy = vi.fn()

    const screen = await mountStandardLayout({
      scopeOptions: createScopeOptions(false, {
        service: { id: 'test-service-123' },
        route: { id: 'test-route-456' },
      }),
      onFormChange: onFormChangeSpy,
    })

    // Verify component renders successfully
    await expect.element(screen.getByCss('.ff-standard-layout')).toBeInTheDocument()

    // Verify onFormChange is called with the scope defaults
    await expect.poll(() => onFormChangeSpy).toHaveBeenCalled()
    const firstPayload = onFormChangeSpy.mock.calls[0][0]
    expect(firstPayload).toHaveProperty('service')
    expect(firstPayload.service).toEqual({ id: 'test-service-123' })
    expect(firstPayload).toHaveProperty('route')
    expect(firstPayload.route).toEqual({ id: 'test-route-456' })
  })

  describe('Scope entity integration', () => {
    it('should map AutoSuggest scope fields to freeform foreign fields', async () => {
      const screen = await mountStandardLayout()

      const form = screen.getByTestId('ff-standard-layout-form')
      await expect.element(form).toBeInTheDocument()
      const instanceId = form.element().getAttribute('data-instance-id')
      const freeFormSchema = readSchemaMap()[instanceId as string]

      const serviceField = freeFormSchema.fields.find((item: any) => item.service)?.service
      const routeField = freeFormSchema.fields.find((item: any) => item.route)?.route

      expect(serviceField.type).toBe('foreign')
      expect(serviceField.reference).toBe('services')
      expect(routeField.type).toBe('foreign')
      expect(routeField.reference).toBe('routes')
    })

    it('should clear and restore cached scope ids when toggling scoped mode', async () => {
      const onFormChangeSpy = vi.fn()

      const screen = await mountStandardLayout({
        isEditing: true,
        model: {
          ...createBaseModel(),
          service: { id: 'svc-1' },
          route: { id: 'rt-1' },
        },
        onFormChange: onFormChangeSpy,
      })

      await screen.getByCss('.k-radio').filter({ hasText: 'Global' }).click()

      await expect.poll(() => onFormChangeSpy.mock.lastCall?.[0].service).toBeNull()
      await expect.poll(() => onFormChangeSpy.mock.lastCall?.[0].route).toBeNull()

      await screen.getByCss('.k-radio').filter({ hasText: 'Scoped' }).click()

      await expect.poll(() => onFormChangeSpy.mock.lastCall?.[0].service).toEqual({ id: 'svc-1' })
      await expect.poll(() => onFormChangeSpy.mock.lastCall?.[0].route).toEqual({ id: 'rt-1' })
    })
  })

  it('should show form sections and hide code editor when editorMode is form (default)', async () => {
    const screen = await mountStandardLayout()

    await expect.element(screen.getByCss('.ff-standard-layout')).toBeInTheDocument()

    // Form mode sections should be visible
    await expect.element(screen.getByTestId('form-section-plugin-scope')).toBeInTheDocument()
    await expect.element(screen.getByTestId('form-section-plugin-config')).toBeInTheDocument()
    await expect.element(screen.getByTestId('form-section-general-info')).toBeInTheDocument()

    // Code editor section should not exist
    await expect.element(screen.getByCss('.plugin-code-editor')).not.toBeInTheDocument()
  })

  it('should own plugin configuration block slots', async () => {
    const screen = await renderComponent(StandardLayout as any, {
      props: {
        schema: createBaseSchema(),
        scopeOptions: createScopeOptions(),
        model: createBaseModel(),
        isEditing: false,
        onFormChange: vi.fn(),
        pluginName: 'test-plugin',
      },
      slots: {
        default: () => h('div', { 'data-testid': 'plugin-config-fields' }, 'Plugin config fields'),
        'plugin-config-title': () => h('span', { 'data-testid': 'custom-config-title' }, 'Custom config title'),
        'plugin-config-description': () => h('span', { 'data-testid': 'custom-config-description' }, 'Custom config description'),
        'plugin-config-extra': () => h('button', { 'data-testid': 'custom-config-extra' }, 'Extra action'),
      },
    })

    await expect.element(screen.getByTestId('form-section-plugin-config')).toBeInTheDocument()
    await expect.element(screen.getByTestId('plugin-config-fields')).toHaveTextContent('Plugin config fields')
    await expect.element(screen.getByTestId('custom-config-title')).toHaveTextContent('Custom config title')
    await expect.element(screen.getByTestId('custom-config-description')).toHaveTextContent('Custom config description')
    await expect.element(screen.getByTestId('custom-config-extra')).toHaveTextContent('Extra action')
  })

  describe('Multi-section configuration (configSections)', () => {
    const mountMultiSection = () => renderComponent(StandardLayout as any, {
      props: {
        schema: createBaseSchema(),
        scopeOptions: createScopeOptions(),
        model: createBaseModel(),
        isEditing: false,
        onFormChange: vi.fn(),
        pluginName: 'test-plugin',
        configSections: [
          { name: 'configuration', title: 'Plugin configuration', description: 'First section' },
          { name: 'governance', title: 'Governance settings', description: 'Second section' },
        ],
      },
      slots: {
        'section-configuration': () => h('div', { 'data-testid': 'section-configuration-content' }, 'Configuration fields'),
        'section-governance': () => h('div', { 'data-testid': 'section-governance-content' }, 'Governance fields'),
      },
    })

    it('should render one numbered step block per section', async () => {
      const screen = await mountMultiSection()

      // The default single config block must NOT render
      await expect.element(screen.getByTestId('form-section-plugin-config')).not.toBeInTheDocument()

      // Each section renders its own block with content from its slot
      await expect.element(screen.getByTestId('form-section-configuration')).toBeInTheDocument()
      await expect.element(screen.getByTestId('form-section-configuration').getByTestId('form-block-step')).toHaveTextContent('2')
      await expect.element(screen.getByTestId('section-configuration-content')).toHaveTextContent('Configuration fields')

      await expect.element(screen.getByTestId('form-section-governance')).toBeInTheDocument()
      await expect.element(screen.getByTestId('form-section-governance').getByTestId('form-block-step')).toHaveTextContent('3')
      await expect.element(screen.getByTestId('section-governance-content')).toHaveTextContent('Governance fields')
    })

    it('should renumber the General Info step after the configured sections', async () => {
      const screen = await mountMultiSection()

      // 2 sections -> General Info is step 4
      await expect.element(screen.getByTestId('form-section-general-info').getByTestId('form-block-step')).toHaveTextContent('4')
    })

    it('should keep the default single config block and step 3 General Info when configSections is omitted', async () => {
      const screen = await mountStandardLayout()

      await expect.element(screen.getByTestId('form-section-plugin-config')).toBeInTheDocument()
      await expect.element(screen.getByTestId('form-section-plugin-config').getByTestId('form-block-step')).toHaveTextContent('2')
      await expect.element(screen.getByTestId('form-section-general-info').getByTestId('form-block-step')).toHaveTextContent('3')
    })
  })

  describe('Empty config schema', () => {
    it('should hide the default config block when schema.config has no fields', async () => {
      const screen = await mountStandardLayout({ schema: createEmptyConfigSchema() })

      await expect.element(screen.getByTestId('form-section-plugin-config')).not.toBeInTheDocument()
    })

    it('should renumber General Info to step 2 when the config block is hidden', async () => {
      const screen = await mountStandardLayout({ schema: createEmptyConfigSchema() })

      await expect.element(screen.getByTestId('form-section-general-info').getByTestId('form-block-step')).toHaveTextContent('2')
    })

    it('should still render one numbered step per section even when schema.config has no fields', async () => {
      const screen = await renderComponent(StandardLayout as any, {
        props: {
          schema: createEmptyConfigSchema(),
          scopeOptions: createScopeOptions(),
          model: createBaseModel(),
          isEditing: false,
          onFormChange: vi.fn(),
          pluginName: 'test-plugin',
          configSections: [
            { name: 'configuration', title: 'Plugin configuration', description: 'First section' },
          ],
        },
        slots: {
          'section-configuration': () => h('div', { 'data-testid': 'section-configuration-content' }, 'Configuration fields'),
        },
      })

      await expect.element(screen.getByTestId('form-section-plugin-config')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('form-section-configuration')).toBeInTheDocument()
      await expect.element(screen.getByTestId('form-section-configuration').getByTestId('form-block-step')).toHaveTextContent('2')
      await expect.element(screen.getByTestId('form-section-general-info').getByTestId('form-block-step')).toHaveTextContent('3')
    })
  })

  it('should show code editor and hide form sections when editorMode is code', async () => {
    const screen = await renderComponent(StandardLayout as any, {
      props: {
        schema: createBaseSchema(),
        scopeOptions: createScopeOptions(),
        model: createBaseModel(),
        isEditing: false,
        onFormChange: vi.fn(),
        pluginName: 'test-plugin',
        editorMode: 'code',
      },
      global: {
        provide: {
          // The code editor injects the form config (the Cypress spec ran without it)
          [FORMS_CONFIG]: { app: 'konnect', apiBaseUrl: '/us/kong-api', controlPlaneId: 'cp-1' },
        },
      },
    })

    await expect.element(screen.getByCss('.ff-standard-layout')).toBeInTheDocument()

    // Form mode sections should not exist
    await expect.element(screen.getByTestId('form-section-plugin-scope')).not.toBeInTheDocument()
    await expect.element(screen.getByTestId('form-section-plugin-config')).not.toBeInTheDocument()
    await expect.element(screen.getByTestId('form-section-general-info')).not.toBeInTheDocument()

    // Code editor section should exist
    await expect.element(screen.getByCss('.plugin-code-editor')).toBeInTheDocument()
  })

  describe('Condition field', () => {
    it('should not render condition field when the condition flag is off', async () => {
      const screen = await mountStandardLayout()

      await expect.element(screen.getByCss('.ff-standard-layout')).toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-condition')).not.toBeInTheDocument()
    })

    it('should render condition field when the condition flag is on', async () => {
      const screen = await mountStandardLayout({
        provide: { [FEATURE_FLAGS.KM_2306_CONDITION_FIELD_314]: true },
      })

      await expect.element(screen.getByCss('.ff-standard-layout')).toBeInTheDocument()
      await screen.getByTestId('view-general-info-additional-settings')
        .getByTestId('collapse-trigger-label')
        .click()
      await expect.element(screen.getByTestId('ff-condition')).toBeInTheDocument()
    })
  })

  describe('SwitchField (enabled toggle)', () => {
    it('should render enabled toggle in general info section', async () => {
      const screen = await mountStandardLayout()

      await expect.element(screen.getByCss('.ff-standard-layout')).toBeInTheDocument()
      await expect.element(screen.getByTestId('form-section-general-info')).toBeInTheDocument()

      await expect.element(screen.getByTestId('ff-enabled')).toBeInTheDocument()

      await expect.element(screen.getByTestId('ff-enabled').getByCss('.k-input-switch')).toBeInTheDocument()
    })

    it('should display enabled text when switch is on', async () => {
      const screen = await mountStandardLayout()

      await expect.element(screen.getByTestId('ff-enabled')).toHaveTextContent('Enabled')
    })

    it('should toggle the switch and emit form change', async () => {
      const onFormChangeSpy = vi.fn()

      const screen = await mountStandardLayout({
        onFormChange: onFormChangeSpy,
      })

      // Click the switch to toggle it
      // The input is visually hidden, so a forced click (Cypress `{ force: true }`) is a DOM click
      const toggle = screen.getByTestId('ff-enabled').getByCss('input[type="checkbox"]')
      await expect.element(toggle).toBeInTheDocument()
      const toggleInput = toggle.element() as HTMLElement
      toggleInput.click()

      await expect.poll(() => onFormChangeSpy).toHaveBeenCalled()
    })
  })

  describe('ScopeEntityField (scope entity selection)', () => {
    it('should render scope entity fields when scoped radio is selected', async () => {
      const screen = await mountStandardLayout()

      // Initially in Global mode, scope fields should be hidden
      await expect.element(screen.getByCss('.scope-detail')).not.toBeVisible()

      // Click "Scoped" radio
      await screen.getByCss('.k-radio').nth(1).click()

      await expect.element(screen.getByCss('.scope-detail')).toBeVisible()

      await expect.element(screen.getByTestId('ff-service')).toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-route')).toBeInTheDocument()
    })

    it('should render scope entity labels', async () => {
      const screen = await mountStandardLayout()

      // Click "Scoped" radio to show entity fields
      await screen.getByCss('.k-radio').nth(1).click()

      await expect.element(screen.getByTestId('ff-service')).toHaveTextContent('Service')
      await expect.element(screen.getByTestId('ff-route')).toHaveTextContent('Route')
    })

    it('should render scope entity help text', async () => {
      const screen = await mountStandardLayout()

      // Click "Scoped" radio
      await screen.getByCss('.k-radio').nth(1).click()

      const help = screen.getByTestId('ff-service').getByCss('.ff-scope-entity-help')
      await expect.element(help).toBeInTheDocument()
      await expect.element(help).toHaveTextContent('The service this plugin will target')
    })
  })

  describe('section titles', () => {
    it('should render the plugin scope block with its own title and description', async () => {
      const screen = await mountStandardLayout()

      const scope = screen.getByTestId('form-section-plugin-scope')
      await expect.element(scope).toHaveTextContent('Plugin scope')
      await expect.element(scope).toHaveTextContent('Choose whether this plugin applies to all traffic')
    })

    it('should render the general info block with the general information title', async () => {
      const screen = await mountStandardLayout()

      const general = screen.getByTestId('form-section-general-info')
      await expect.element(general).toHaveTextContent('General information')
      await expect.element(general).toHaveTextContent('Add a name or tags to help you identify')
    })

    it('should not let legacy general info props or slots override the plugin scope block (KM-4038)', async () => {
      const withLegacy = await renderComponent(StandardLayout as any, {
        props: {
          schema: createBaseSchema(),
          scopeOptions: createScopeOptions(),
          model: createBaseModel(),
          isEditing: false,
          onFormChange: vi.fn(),
          pluginName: 'test-plugin',
          generalInfoTitle: 'Custom general title',
          generalInfoDescription: 'Custom general description',
        },
        slots: {
          'general-info-title': () => h('span', 'Slot general title'),
        },
        global: {
          provide: {
            [FORMS_CONFIG]: { app: 'konnect', apiBaseUrl: '/us/kong-api', controlPlaneId: 'cp-1' },
          },
        },
      })

      const scope = withLegacy.getByTestId('form-section-plugin-scope')
      await expect.element(scope).toHaveTextContent('Plugin scope')
      await expect.element(scope).not.toHaveTextContent('Custom general title')
      await expect.element(scope).not.toHaveTextContent('Slot general title')
    })
  })

  it('should expose freeform schema on window and clean up on unmount', async () => {
    const screen = await mountStandardLayout()

    const form = screen.getByTestId('ff-standard-layout-form')
    await expect.element(form).toBeInTheDocument()
    const instanceId = form.element().getAttribute('data-instance-id') as string

    const map = readSchemaMap()
    expect(map ?? null).not.toBeNull()
    expect(map[instanceId] ?? null).not.toBeNull()

    await screen.unmount()

    expect(readSchemaMap()?.[instanceId]).toBeUndefined()
  })
})
