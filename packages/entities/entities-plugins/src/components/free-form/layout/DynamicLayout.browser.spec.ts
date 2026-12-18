import { h } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { renderComponent } from '@test-utils/browser'
import DynamicLayout from './DynamicLayout.vue'
import { useProvideFreeFormPluginLayout } from './provider'

import type { FreeFormPluginData } from '../types'
import type { PluginFormLayoutComponent, PluginFormLayoutProps } from './provider'
import type { Slots } from 'vue'

type DynamicLayoutMountProps = PluginFormLayoutProps<FreeFormPluginData> & {
  scopeOptions?: any
}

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

const createScopeOptions = () => ({
  disabled: false,
  global: {
    label: 'Global',
    description: 'Plugin will apply to all requests',
  },
  scoped: {
    label: 'Scoped',
    description: 'Specific Services, Routes, Consumers, and/or Consumer Groups',
  },
  entityFields: [],
  defaults: {},
})

const createLayoutProps = (overrides: Partial<DynamicLayoutMountProps> = {}): DynamicLayoutMountProps => ({
  schema: createBaseSchema() as any,
  scopeOptions: createScopeOptions(),
  model: {
    enabled: true,
    config: {},
  },
  onFormChange: vi.fn(),
  pluginName: 'test-plugin',
  isEditing: false,
  ...overrides,
})

const InjectedLayout = {
  name: 'InjectedLayout',
  props: {
    pluginName: {
      type: String,
      required: true,
    },
    isEditing: {
      type: Boolean,
      required: true,
    },
  },
  setup(props: { pluginName: string, isEditing: boolean }, { slots }: { slots: Slots }) {
    return () => h('section', { 'data-testid': 'injected-layout' }, [
      h('span', { 'data-testid': 'injected-plugin-name' }, props.pluginName),
      h('span', { 'data-testid': 'injected-editing-state' }, String(props.isEditing)),
      slots.default?.(),
      slots['plugin-config-description']?.({ description: 'forwarded slot prop' }),
    ])
  },
} as PluginFormLayoutComponent

describe('<DynamicLayout />', () => {
  it('falls back to StandardLayout when no layout is provided', async () => {
    const screen = await renderComponent(DynamicLayout as any, {
      props: createLayoutProps(),
      slots: {
        default: () => h('div', { 'data-testid': 'default-config-slot' }, 'Plugin config fields'),
      },
    })

    await expect.element(screen.getByCss('.ff-standard-layout')).toBeInTheDocument()
    await expect.element(screen.getByTestId('form-section-plugin-config')).toHaveTextContent('Plugin config fields')
    await expect.element(screen.getByTestId('default-config-slot')).toBeInTheDocument()
  })

  it('renders the provided layout from useProvideFreeFormPluginLayout', async () => {
    const Host = {
      name: 'DynamicLayoutHost',
      setup() {
        useProvideFreeFormPluginLayout(InjectedLayout)

        return () => h(DynamicLayout as any, createLayoutProps({
          pluginName: 'provided-plugin',
          isEditing: true,
        }))
      },
    }

    const screen = await renderComponent(Host as any)

    await expect.element(screen.getByTestId('injected-layout')).toBeInTheDocument()
    await expect.element(screen.getByCss('.ff-standard-layout')).not.toBeInTheDocument()
    await expect.element(screen.getByTestId('injected-plugin-name')).toHaveTextContent('provided-plugin')
    await expect.element(screen.getByTestId('injected-editing-state')).toHaveTextContent('true')
  })

  it('forwards named slots and slot props through the provided layout', async () => {
    const Host = {
      name: 'DynamicLayoutSlotHost',
      setup() {
        useProvideFreeFormPluginLayout(InjectedLayout)

        return () => h(DynamicLayout as any, createLayoutProps(), {
          default: () => h('div', { 'data-testid': 'forwarded-default-slot' }, 'Default slot content'),
          'plugin-config-description': ({ description }: { description: string }) => h(
            'span',
            { 'data-testid': 'forwarded-named-slot' },
            description,
          ),
        })
      },
    }

    const screen = await renderComponent(Host as any)

    await expect.element(screen.getByTestId('forwarded-default-slot')).toHaveTextContent('Default slot content')
    await expect.element(screen.getByTestId('forwarded-named-slot')).toHaveTextContent('forwarded slot prop')
  })
})
