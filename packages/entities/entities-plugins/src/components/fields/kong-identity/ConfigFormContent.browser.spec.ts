import { describe, expect, it, vi } from 'vitest'
import { closest, mockRequest, renderComponent } from '@test-utils/browser'
import { page } from 'vitest/browser'
import { computed, h, ref, shallowRef } from 'vue'
import { FORMS_CONFIG } from '../../free-form/const'
import { Form } from '@kong-ui-public/freeform'
import type { FieldError, FormSchema } from '@kong-ui-public/freeform'
import ConfigFormContent from './ConfigFormContent.vue'
import ConfigFormWithIdentity from './ConfigFormWithIdentity.vue'
import { PLUGIN_FORM_FIELD_ERRORS } from '../../free-form/field-errors/context'
import { BEFORE_SAVE_KEY } from '../../const'
import { FEATURE_FLAGS } from '../../../constants'
import { FORM_EDITING } from '../../free-form/const'
import { PLUGIN_CONTEXT_KEY } from '../../free-form/plugin-context'

// Schema with both principals and identity_realms (like key-auth)
const schemaWithRealms: FormSchema = {
  type: 'record',
  fields: [
    {
      config: {
        type: 'record',
        fields: [
          {
            key_names: {
              type: 'array',
              required: true,
              elements: { type: 'string' },
              default: ['apikey'],
            },
          },
          {
            hide_credentials: {
              type: 'boolean',
              default: false,
            },
          },
          {
            principals: {
              type: 'record',
              fields: [
                {
                  enabled: {
                    type: 'boolean',
                    default: false,
                  },
                },
                {
                  directory: {
                    type: 'string',
                    required: true,
                    default: 'default',
                  },
                },
                {
                  error_on_miss: {
                    type: 'boolean',
                    default: true,
                  },
                },
              ],
            },
          },
          {
            identity_realms: {
              type: 'array',
              elements: {
                type: 'record',
                fields: [
                  { scope: { type: 'string' } },
                  { id: { type: 'string' } },
                  { region: { type: 'string' } },
                ],
              },
            },
          },
          {
            anonymous: {
              type: 'string',
            },
          },
          {
            realm: {
              type: 'string',
            },
          },
        ],
      },
    },
  ],
}

// Schema with identity_realms but no principals (old plugin with identity_realms)
const schemaWithRealmsNoPrincipals: FormSchema = {
  type: 'record',
  fields: [
    {
      config: {
        type: 'record',
        fields: [
          {
            key_names: {
              type: 'array',
              required: true,
              elements: { type: 'string' },
              default: ['apikey'],
            },
          },
          {
            hide_credentials: {
              type: 'boolean',
              default: false,
            },
          },
          {
            identity_realms: {
              type: 'array',
              elements: {
                type: 'record',
                fields: [
                  { scope: { type: 'string' } },
                  { id: { type: 'string' } },
                  { region: { type: 'string' } },
                ],
              },
            },
          },
        ],
      },
    },
  ],
}

// Schema with only principals (like basic-auth)
const schemaWithoutRealms: FormSchema = {
  type: 'record',
  fields: [
    {
      config: {
        type: 'record',
        fields: [
          {
            hide_credentials: {
              type: 'boolean',
              default: false,
            },
          },
          {
            principals: {
              type: 'record',
              fields: [
                {
                  enabled: {
                    type: 'boolean',
                    default: false,
                  },
                },
                {
                  directory: {
                    type: 'string',
                    required: true,
                    default: 'default',
                  },
                },
              ],
            },
          },
        ],
      },
    },
  ],
}

// Schema with principals required (like key-auth with required principals)
const schemaWithRequiredPrincipals: FormSchema = {
  type: 'record',
  fields: [
    {
      config: {
        type: 'record',
        fields: [
          {
            principals: {
              required: true,
              type: 'record',
              fields: [
                {
                  enabled: {
                    type: 'boolean',
                    default: false,
                  },
                },
                {
                  directory: {
                    type: 'string',
                    required: true,
                    default: 'default',
                  },
                },
                {
                  error_on_miss: {
                    type: 'boolean',
                    default: true,
                  },
                },
              ],
            },
          },
          {
            anonymous: {
              type: 'string',
            },
          },
        ],
      },
    },
  ],
}

// Schema without principals (older plugin version)
const schemaWithoutPrincipals: FormSchema = {
  type: 'record',
  fields: [
    {
      config: {
        type: 'record',
        fields: [
          {
            key_names: {
              type: 'array',
              required: true,
              elements: { type: 'string' },
              default: ['apikey'],
            },
          },
          {
            hide_credentials: {
              type: 'boolean',
              default: false,
            },
          },
        ],
      },
    },
  ],
}

type Screen = Awaited<ReturnType<typeof renderComponent>>

/** Click the radio of a Kong Identity mode, like `.closest('.k-radio').click()` */
const clickMode = async (screen: Screen, mode: string) => {
  await (await closest(screen.getByTestId(`kong-identity-mode-${mode}`), '.k-radio')).click()
}

/** Whether any call of the spy was made with a value that matches, like sinon's `calledWithMatch(sinon.match(fn))` */
const calledWithMatch = (spy: ReturnType<typeof vi.fn>, predicate: (value: any) => boolean) =>
  spy.mock.calls.some(([value]) => predicate(value))

async function mountContent(
  schema: FormSchema,
  options: {
    isKonnect: boolean
    hasExistingRealms?: boolean
    /** khcp-20393 Identity Principals UI flag. Defaults to on so the new-UI specs render it. */
    identityPrincipalsUiEnabled?: boolean
    /** Host-resolved directory name (see KonnectPluginFormConfig); host now owns the /v2/directories lookup. */
    principalsDirectoryName?: string | null
    /** Host-precomputed "show the Add principals empty-state guide" signal; host now owns this check. */
    principalsCreationGuideVisible?: boolean
    /** Kong Gateway versions of connected data plane nodes. */
    dataPlaneVersions?: string[]
    /** FORM_EDITING: set to `true` to simulate an edit-load rather than a fresh create. */
    isEditing?: boolean
    /** AI Manager auth strategies list and select Kong Identity principals first. */
    prioritizePrincipals?: boolean
  },
  data?: Record<string, any>,
) {
  const onChangeSpy = vi.fn()
  const onLearnMoreSpy = vi.fn()
  const onCreatePrincipalSpy = vi.fn()
  const formsConfig = options.isKonnect
    ? {
      app: 'konnect',
      apiBaseUrl: 'https://us.api.konghq.com',
      principalsDirectoryName: options.principalsDirectoryName,
      principalsCreationGuideVisible: options.principalsCreationGuideVisible,
      dataPlaneVersions: options.dataPlaneVersions,
    }
    : { app: 'kongManager' }

  // Mock the realms API
  const realmsResponse = options.hasExistingRealms !== false
    ? { data: [{ id: 'realm-1', name: 'My Realm' }], meta: { next: null } }
    : { data: [], meta: { next: null } }
  await mockRequest({ method: 'get', url: '**/v1/realms*', body: realmsResponse })

  const beforeSaveCallbacks: Array<() => boolean> = []

  const screen = await renderComponent(() =>
    h('div', { style: 'padding: 20px' },
      h(Form, {
        schema,
        data,
        onChange: onChangeSpy,
      }, {
        default: () => h(ConfigFormContent, {
          'onClick:learn-more': onLearnMoreSpy,
          'onClick:create-entity': onCreatePrincipalSpy,
        }),
      }),
    ), {
    global: {
      provide: {
        [FORMS_CONFIG]: formsConfig,
        [FEATURE_FLAGS.KHCP_20393_IDENTITY_PRINCIPALS_UI]: options.identityPrincipalsUiEnabled !== false,
        [BEFORE_SAVE_KEY as symbol]: (cb: () => boolean) => {
          beforeSaveCallbacks.push(cb); return () => {}
        },
        ...(options.isEditing !== undefined
          ? { [FORM_EDITING as symbol]: computed(() => options.isEditing) }
          : {}),
        ...(options.prioritizePrincipals
          ? { [PLUGIN_CONTEXT_KEY]: { 'key-auth': { source: 'ai-manager' } } }
          : {}),
      },
    },
  })

  return {
    screen,
    onChangeSpy,
    onLearnMoreSpy,
    onCreatePrincipalSpy,
    triggerSave: () => beforeSaveCallbacks.every(cb => cb()),
  }
}

describe('ConfigFormContent', () => {
  describe('Konnect', () => {
    describe('Rendering', () => {
      it('shows Kong Identity selector when schema has principals', async () => {
        const { screen } = await mountContent(schemaWithRealms, { isKonnect: true })

        await expect.element(screen.getByTestId('ff-kong-identity-field')).toBeInTheDocument()
      })

      it('renders all 3 options when schema has identity_realms and there are existing realms', async () => {
        const { screen } = await mountContent(schemaWithRealms, { isKonnect: true })

        await expect.element(screen.getByTestId('kong-identity-mode-kong-identity')).toBeInTheDocument()
        await expect.element(screen.getByTestId('kong-identity-mode-consumers')).toBeInTheDocument()
        await expect.element(screen.getByTestId('kong-identity-mode-centrally-managed')).toBeInTheDocument()
      })

      it('shows Kong Identity selector with only 2 options when schema has no identity_realms', async () => {
        const { screen } = await mountContent(schemaWithoutRealms, { isKonnect: true })

        await expect.element(screen.getByTestId('ff-kong-identity-field')).toBeInTheDocument()
        await expect.element(screen.getByTestId('kong-identity-mode-consumers')).toBeInTheDocument()
        await expect.element(screen.getByTestId('kong-identity-mode-kong-identity')).toBeInTheDocument()
        await expect.element(screen.getByTestId('kong-identity-mode-centrally-managed')).not.toBeInTheDocument()
      })

      it('shows centrally managed when schema has identity_realms even if no realms exist yet', async () => {
        // Launch decision: the option is shown unconditionally; hiding it is a fast-follow.
        const { screen } = await mountContent(schemaWithRealms, { isKonnect: true, hasExistingRealms: false })

        await expect.element(screen.getByTestId('kong-identity-mode-kong-identity')).toBeInTheDocument()
        await expect.element(screen.getByTestId('kong-identity-mode-consumers')).toBeInTheDocument()
        await expect.element(screen.getByTestId('kong-identity-mode-centrally-managed')).toBeInTheDocument()
      })

      it('does not show Kong Identity selector when schema has no principals (backward compat)', async () => {
        const { screen } = await mountContent(schemaWithoutPrincipals, { isKonnect: true })

        await expect.element(screen.getByTestId('ff-kong-identity-field')).not.toBeInTheDocument()
      })

      it('hides the Kong Identity principals UI when the feature flag is off, even with principals in schema', async () => {
        const { screen } = await mountContent(schemaWithRealms, { isKonnect: true, identityPrincipalsUiEnabled: false })

        // Legacy rendering: none of the new principals UI is shown
        await expect.element(screen.getByTestId('ff-kong-identity-field')).not.toBeInTheDocument()
        await expect.element(screen.getByTestId('kong-identity-principals-panel')).not.toBeInTheDocument()
        await expect.element(screen.getByTestId('ff-principals-error-on-miss-label')).not.toBeInTheDocument()
      })

      it('preserves an existing modified principals config (does not reset to default) when the flag is off', async () => {
        // Edit-load: the plugin was previously configured with Kong Identity principals while
        // the flag was on. Re-opening it with the flag off must NOT clobber that saved config.
        const { screen, onChangeSpy } = await mountContent(schemaWithRealms, { isKonnect: true, identityPrincipalsUiEnabled: false }, {
          config: {
            principals: { enabled: true, directory: 'my-custom-dir', error_on_miss: false },
            identity_realms: null,
          },
        })

        // The principals UI is hidden...
        await expect.element(screen.getByTestId('ff-kong-identity-field')).not.toBeInTheDocument()

        // ...but the saved principals is emitted unchanged — not replaced with the schema default.
        await expect.poll(() => calledWithMatch(onChangeSpy, (val: any) => {
          return val.config?.principals?.enabled === true
            && val.config?.principals?.directory === 'my-custom-dir'
            && val.config?.principals?.error_on_miss === false
        })).toBe(true)
      })

      it('defaults to "consumers" mode when no principals data', async () => {
        const { screen } = await mountContent(schemaWithRealms, { isKonnect: true })

        await expect.element(await closest(screen.getByTestId('kong-identity-mode-consumers'), '.k-radio')).toHaveClass('checked')
      })

      it('defaults to "kong-identity" mode when principals.enabled is true', async () => {
        const { screen } = await mountContent(schemaWithRealms, { isKonnect: true }, {
          config: { principals: { enabled: true, directory: 'default' }, identity_realms: null },
        })

        await expect.element(await closest(screen.getByTestId('kong-identity-mode-kong-identity'), '.k-radio')).toHaveClass('checked')
      })

      it('defaults to "centrally-managed" mode when identity_realms has items', async () => {
        const { screen } = await mountContent(schemaWithRealms, { isKonnect: true }, {
          config: {
            principals: null,
            identity_realms: [{ scope: 'realm', id: 'some-id', region: 'us' }],
          },
        })

        await expect.element(await closest(screen.getByTestId('kong-identity-mode-centrally-managed'), '.k-radio')).toHaveClass('checked')
      })

    })

    describe('Prioritized principals (AI Manager)', () => {
      type EmittedConfig = {
        config?: {
          principals?: { enabled?: boolean, directory?: string } | null
        }
      }

      it('selects Kong Identity by default and emits principals.enabled', async () => {
        const { screen, onChangeSpy } = await mountContent(schemaWithoutRealms, { isKonnect: true, prioritizePrincipals: true }, {
          config: {},
        })

        await expect.element(await closest(screen.getByTestId('kong-identity-mode-kong-identity'), '.k-radio')).toHaveClass('checked')
        await expect.poll(() => calledWithMatch(onChangeSpy, (val: EmittedConfig) => {
          return val.config?.principals?.enabled === true
        })).toBe(true)
      })

      it('uses the AI Manager copy and marks Consumers as Legacy', async () => {
        const { screen } = await mountContent(schemaWithoutRealms, { isKonnect: true, prioritizePrincipals: true }, {
          config: {},
        })

        await expect.element(await closest(screen.getByTestId('kong-identity-mode-kong-identity'), '.k-radio')).toHaveTextContent('authenticate Virtual Keys and map requests to Kong Identity Users and Agents')
        await expect.element(await closest(screen.getByTestId('kong-identity-mode-consumers'), '.k-radio')).toHaveTextContent('Use consumer-managed API Key credentials.')
        const consumersOption = await closest(screen.getByTestId('kong-identity-mode-consumers'), '.kong-identity-option')
        await expect.element(consumersOption).toHaveAttribute('style')
        expect(consumersOption.element().getAttribute('style')).toContain('--kong-ui-entities-plugins-legacy-label')
        const consumersRadio = await closest(screen.getByTestId('kong-identity-mode-consumers'), '.k-radio')
        const label = consumersRadio.element().querySelector('.radio-label')
        if (!label) throw new Error('Consumers radio label not found')
        expect(getComputedStyle(label, '::after').content).toContain('Legacy')
      })

      it('keeps the standard copy and no Legacy tag without the AI Manager priority', async () => {
        const { screen } = await mountContent(schemaWithoutRealms, { isKonnect: true }, { config: {} })

        await expect.element(await closest(screen.getByTestId('kong-identity-mode-kong-identity'), '.k-radio')).not.toHaveTextContent('Virtual Keys')
        await expect.element(await closest(screen.getByTestId('kong-identity-mode-consumers'), '.kong-identity-option')).not.toHaveAttribute('style')
      })

      it('lists Kong Identity before Consumers', async () => {
        const { screen } = await mountContent(schemaWithoutRealms, { isKonnect: true, prioritizePrincipals: true })

        const modes = screen.getByCss('.kong-identity-options [data-testid="kong-identity-mode-kong-identity"], .kong-identity-options [data-testid="kong-identity-mode-consumers"]')
        await expect.poll(() => modes.elements().map(mode => mode.getAttribute('data-testid'))).toEqual([
          'kong-identity-mode-kong-identity',
          'kong-identity-mode-consumers',
        ])
      })

      it('leaves Consumers first when the host does not prioritize principals', async () => {
        const { screen } = await mountContent(schemaWithoutRealms, { isKonnect: true })

        const modes = screen.getByCss('.kong-identity-options [data-testid="kong-identity-mode-kong-identity"], .kong-identity-options [data-testid="kong-identity-mode-consumers"]')
        await expect.poll(() => modes.elements().map(mode => mode.getAttribute('data-testid'))).toEqual([
          'kong-identity-mode-consumers',
          'kong-identity-mode-kong-identity',
        ])
      })

      it('does not convert a strategy saved as Consumers on edit', async () => {
        const { screen, onChangeSpy } = await mountContent(schemaWithoutRealms, {
          isKonnect: true,
          isEditing: true,
          prioritizePrincipals: true,
          principalsDirectoryName: 'my-directory',
        }, {
          config: { principals: null },
        })

        await expect.element(await closest(screen.getByTestId('kong-identity-mode-consumers'), '.k-radio')).toHaveClass('checked')
        expect(calledWithMatch(onChangeSpy, (val: EmittedConfig) => {
          return val.config?.principals?.enabled === true
        })).toBe(false)
      })

      it('keeps a centrally managed strategy in its saved mode', async () => {
        const { screen } = await mountContent(schemaWithRealms, {
          isKonnect: true,
          isEditing: true,
          prioritizePrincipals: true,
        }, {
          config: {
            principals: { enabled: false },
            identity_realms: [{ scope: 'realm', id: 'realm-1', region: 'us' }],
          },
        })

        await expect.element(await closest(screen.getByTestId('kong-identity-mode-centrally-managed'), '.k-radio')).toHaveClass('checked')
        await expect.element(screen.getByTestId('ff-identity-realms-field')).toBeInTheDocument()
      })

      it('keeps a saved principals directory when editing an already-principals strategy', async () => {
        const { screen, onChangeSpy } = await mountContent(schemaWithoutRealms, {
          isKonnect: true,
          isEditing: true,
          prioritizePrincipals: true,
          principalsDirectoryName: 'host-directory',
        }, {
          config: { principals: { enabled: true, directory: 'saved-directory' } },
        })

        await expect.element(screen.getByTestId('ff-kong-identity-field')).toBeInTheDocument()
        expect(calledWithMatch(onChangeSpy, (val: EmittedConfig) => {
          return val.config?.principals?.directory === 'host-directory'
        })).toBe(false)
      })

      it('does not prioritize principals when the identity principals UI flag is off', async () => {
        const { screen } = await mountContent(schemaWithoutRealms, {
          isKonnect: true,
          prioritizePrincipals: true,
          identityPrincipalsUiEnabled: false,
        })

        await expect.element(screen.getByTestId('ff-kong-identity-field')).not.toBeInTheDocument()
      })
    })

    describe('Mode switching', () => {
      it('sets principals when "Kong Identity" is selected', async () => {
        const { screen, onChangeSpy } = await mountContent(schemaWithRealms, { isKonnect: true }, {
          config: { principals: null, identity_realms: null },
        })

        await clickMode(screen, 'kong-identity')

        await expect.poll(() => calledWithMatch(onChangeSpy, (val: any) => {
          return val.config?.principals?.enabled === true
            && val.config?.principals?.directory === 'default'
        })).toBe(true)
      })

      it('clears principals when switching back to "Consumers"', async () => {
        const { screen, onChangeSpy } = await mountContent(schemaWithRealms, { isKonnect: true }, {
          config: { principals: null, identity_realms: null },
        })

        // First switch to kong-identity
        await clickMode(screen, 'kong-identity')

        // Then switch back to consumers
        await clickMode(screen, 'consumers')

        await expect.poll(() => calledWithMatch(onChangeSpy, (val: any) => {
          return val.config?.principals === null
        })).toBe(true)
      })

      it('sets identity_realms when "Centrally managed" is selected', async () => {
        const { screen, onChangeSpy } = await mountContent(schemaWithRealms, { isKonnect: true }, {
          config: { principals: null, identity_realms: null },
        })

        await clickMode(screen, 'centrally-managed')

        await expect.poll(() => calledWithMatch(onChangeSpy, (val: any) => {
          return Array.isArray(val.config?.identity_realms)
            && val.config.identity_realms[0]?.scope === 'cp'
        })).toBe(true)
      })

      it('clears principals and sets identity_realms when "Centrally managed" is selected', async () => {
        const { screen, onChangeSpy } = await mountContent(schemaWithRealms, { isKonnect: true }, {
          config: { principals: { enabled: true, directory: 'default' }, identity_realms: null },
        })

        await clickMode(screen, 'centrally-managed')

        await expect.poll(() => calledWithMatch(onChangeSpy, (val: any) => {
          return val.config?.principals === null
            && Array.isArray(val.config?.identity_realms)
        })).toBe(true)
      })

      it('clears realm when switching to kong-identity (not required)', async () => {
        const { screen, onChangeSpy } = await mountContent(schemaWithRealms, { isKonnect: true }, {
          config: { principals: null, identity_realms: null, realm: 'my-realm' },
        })

        await clickMode(screen, 'kong-identity')

        await expect.poll(() => calledWithMatch(onChangeSpy, (val: any) => {
          return val.config?.realm === null
        })).toBe(true)
      })

      it('restores identity_realms to its default when switching from centrally-managed to consumers', async () => {
        const { screen, onChangeSpy } = await mountContent(schemaWithRealms, { isKonnect: true }, {
          config: { principals: null, identity_realms: null },
        })

        // Switch to centrally-managed first
        await clickMode(screen, 'centrally-managed')

        // Then switch to consumers
        await clickMode(screen, 'consumers')

        await expect.poll(() => calledWithMatch(onChangeSpy, (val: any) => {
          return Array.isArray(val.config?.identity_realms) && val.config.identity_realms.length === 1
            && val.config.identity_realms[0]?.scope === 'cp'
        })).toBe(true)
      })

      it('clears identity_realms when switching from centrally-managed to kong-identity', async () => {
        const { screen, onChangeSpy } = await mountContent(schemaWithRealms, { isKonnect: true }, {
          config: { principals: null, identity_realms: null },
        })

        // Switch to centrally-managed first
        await clickMode(screen, 'centrally-managed')

        // Then switch to kong-identity
        await clickMode(screen, 'kong-identity')

        await expect.poll(() => calledWithMatch(onChangeSpy, (val: any) => {
          return Array.isArray(val.config?.identity_realms) && val.config.identity_realms.length === 0
            && val.config?.principals?.enabled === true
        })).toBe(true)
      })
    })

    describe('Field visibility', () => {
      it('hides identity_realms field in consumers mode', async () => {
        const { screen } = await mountContent(schemaWithRealms, { isKonnect: true }, {
          config: { principals: null, identity_realms: null },
        })

        await expect.element(screen.getByTestId('ff-array-config.identity_realms')).not.toBeInTheDocument()
      })

      it('hides identity_realms field in kong-identity mode', async () => {
        const { screen } = await mountContent(schemaWithRealms, { isKonnect: true }, {
          config: { principals: null, identity_realms: null },
        })

        await clickMode(screen, 'kong-identity')

        await expect.element(screen.getByTestId('ff-array-config.identity_realms')).not.toBeInTheDocument()
      })

      it('shows identity_realms field inline (not in advanced) in centrally-managed mode', async () => {
        const { screen } = await mountContent(schemaWithRealms, { isKonnect: true }, {
          config: { principals: null, identity_realms: null },
        })

        await clickMode(screen, 'centrally-managed')

        await expect.element(screen.getByTestId('ff-identity-realms-field')).toBeInTheDocument()
        await expect.element(screen.getByTestId('ff-advanced-fields-container')).toBeInTheDocument()
        await expect.element(screen.getByTestId('ff-advanced-fields-container').getByTestId('ff-array-config.identity_realms')).not.toBeInTheDocument()
      })

      it('hides inline identity_realms field in consumers mode', async () => {
        const { screen } = await mountContent(schemaWithRealms, { isKonnect: true }, {
          config: { principals: null, identity_realms: null },
        })

        await expect.element(screen.getByTestId('ff-identity-realms-field')).not.toBeInTheDocument()
      })

      it('hides inline identity_realms field in kong-identity mode', async () => {
        const { screen } = await mountContent(schemaWithRealms, { isKonnect: true }, {
          config: { principals: null, identity_realms: null },
        })

        await clickMode(screen, 'kong-identity')

        await expect.element(screen.getByTestId('ff-identity-realms-field')).not.toBeInTheDocument()
      })

      it('shows identity_realms normally when schema has no principals (old schema)', async () => {
        const { screen } = await mountContent(schemaWithRealmsNoPrincipals, { isKonnect: true })

        await expect.element(screen.getByTestId('ff-kong-identity-field')).not.toBeInTheDocument()
        await expect.element(screen.getByTestId('ff-advanced-fields-container')).toBeInTheDocument()
        await expect.element(screen.getByTestId('ff-advanced-fields-container').getByTestId('ff-array-config.identity_realms')).toBeInTheDocument()
      })

      it('hides realm field in kong-identity mode (not required)', async () => {
        const { screen } = await mountContent(schemaWithRealms, { isKonnect: true }, {
          config: { principals: null, identity_realms: null },
        })

        await clickMode(screen, 'kong-identity')

        await expect.element(screen.getByTestId('ff-config.realm')).not.toBeInTheDocument()
      })

      it('shows realm field in advanced section in consumers mode (not required)', async () => {
        const { screen } = await mountContent(schemaWithRealms, { isKonnect: true }, {
          config: { principals: null, identity_realms: null },
        })

        await expect.element(screen.getByTestId('ff-advanced-fields-container')).toBeInTheDocument()

        await expect.element(screen.getByTestId('ff-advanced-fields-container').getByTestId('ff-config.realm')).toBeInTheDocument()
      })
    })

    describe('error_on_miss', () => {
      it('shows error_on_miss group when kong-identity is selected and schema has error_on_miss', async () => {
        const { screen } = await mountContent(schemaWithRealms, { isKonnect: true }, {
          config: { principals: { enabled: true, directory: 'default', error_on_miss: true }, identity_realms: null },
        })

        await expect.element(screen.getByTestId('ff-principals-error-on-miss-label')).toBeInTheDocument()
        await expect.element(screen.getByTestId('principals-error-on-miss-true')).toBeInTheDocument()
        await expect.element(screen.getByTestId('principals-error-on-miss-false')).toBeInTheDocument()
      })

      it('keeps error_on_miss enabled regardless of the "Add principals" guide state (host-owned now)', async () => {
        const { screen } = await mountContent(schemaWithRealms, { isKonnect: true, principalsCreationGuideVisible: true }, {
          config: { principals: { enabled: true, directory: 'default', error_on_miss: true }, identity_realms: null },
        })

        await expect.element(screen.getByTestId('kong-identity-principals-panel')).toBeVisible()
        await expect.element(screen.getByTestId('principals-error-on-miss-true')).toBeEnabled()
        await expect.element(screen.getByTestId('principals-error-on-miss-false')).toBeEnabled()
      })

      it('keeps error_on_miss enabled when the guide is not shown (principals already exist)', async () => {
        const { screen } = await mountContent(schemaWithRealms, { isKonnect: true, principalsCreationGuideVisible: false }, {
          config: { principals: { enabled: true, directory: 'default', error_on_miss: true }, identity_realms: null },
        })

        await expect.element(screen.getByTestId('kong-identity-principals-panel')).not.toBeInTheDocument()
        await expect.element(screen.getByTestId('principals-error-on-miss-true')).toBeEnabled()
        await expect.element(screen.getByTestId('principals-error-on-miss-false')).toBeEnabled()
      })

      it('hides error_on_miss group when consumers mode is active', async () => {
        const { screen } = await mountContent(schemaWithRealms, { isKonnect: true }, {
          config: { principals: null, identity_realms: null },
        })

        await expect.element(screen.getByTestId('ff-principals-error-on-miss-label')).not.toBeInTheDocument()
      })

      it('hides error_on_miss group when centrally-managed mode is active', async () => {
        const { screen } = await mountContent(schemaWithRealms, { isKonnect: true }, {
          config: { principals: null, identity_realms: null },
        })

        await clickMode(screen, 'centrally-managed')

        await expect.element(screen.getByTestId('ff-principals-error-on-miss-label')).not.toBeInTheDocument()
      })

      it('does not show error_on_miss group when schema lacks principals.error_on_miss', async () => {
        const { screen } = await mountContent(schemaWithoutRealms, { isKonnect: true }, {
          config: { principals: { enabled: true, directory: 'default' } },
        })

        await clickMode(screen, 'kong-identity')

        await expect.element(screen.getByTestId('ff-principals-error-on-miss-label')).not.toBeInTheDocument()
      })

      it('clicking reject radio sets error_on_miss to true', async () => {
        const { screen, onChangeSpy } = await mountContent(schemaWithRealms, { isKonnect: true }, {
          config: { principals: { enabled: true, directory: 'default', error_on_miss: false }, identity_realms: null },
        })

        // The radio input is visually hidden, so click it directly like Cypress' `force: true`
        await expect.element(screen.getByTestId('principals-error-on-miss-true')).toBeInTheDocument()
        const radio = screen.getByTestId('principals-error-on-miss-true').element() as HTMLElement
        radio.click()

        await expect.poll(() => calledWithMatch(onChangeSpy, (val: any) => {
          return val.config?.principals?.error_on_miss === true
        })).toBe(true)
      })

      it('clicking continue radio sets error_on_miss to false', async () => {
        const { screen, onChangeSpy } = await mountContent(schemaWithRealms, { isKonnect: true }, {
          config: { principals: { enabled: true, directory: 'default', error_on_miss: true }, identity_realms: null },
        })

        // The radio input is visually hidden, so click it directly like Cypress' `force: true`
        await expect.element(screen.getByTestId('principals-error-on-miss-false')).toBeInTheDocument()
        const radio = screen.getByTestId('principals-error-on-miss-false').element() as HTMLElement
        radio.click()

        await expect.poll(() => calledWithMatch(onChangeSpy, (val: any) => {
          return val.config?.principals?.error_on_miss === false
        })).toBe(true)
      })
    })

    describe('Required principals behavior', () => {
      it('uses schema default (not null) for principals when required and switching to consumers', async () => {
        const { screen, onChangeSpy } = await mountContent(schemaWithRequiredPrincipals, { isKonnect: true }, {
          config: { principals: { enabled: true, directory: 'default', error_on_miss: true } },
        })

        await clickMode(screen, 'consumers')

        await expect.poll(() => calledWithMatch(onChangeSpy, (val: any) => {
          return val.config?.principals !== null
        })).toBe(true)
      })
    })

    describe('KRN permission flags', () => {
      it('shows the Kong Identity section without any permission flags set', async () => {
        const { screen } = await mountContent(schemaWithRealms, { isKonnect: true })

        await expect.element(screen.getByTestId('ff-kong-identity-field')).toBeInTheDocument()
        // Creation guide NOT shown — host has not set principalsCreationGuideVisible to true.
        await expect.element(screen.getByTestId('kong-identity-principals-panel')).not.toBeInTheDocument()
      })

      it('preserves saved principals config (edit)', async () => {
        const { screen, onChangeSpy } = await mountContent(schemaWithRealms, { isKonnect: true }, {
          config: {
            principals: { enabled: true, directory: 'my-custom-dir', error_on_miss: false },
            identity_realms: null,
          },
        })

        await expect.element(screen.getByTestId('ff-kong-identity-field')).toBeInTheDocument()
        await expect.poll(() => calledWithMatch(onChangeSpy, (val: any) => {
          return val.config?.principals?.enabled === true
            && val.config?.principals?.directory === 'my-custom-dir'
            && val.config?.principals?.error_on_miss === false
        })).toBe(true)
      })

      it('does not overwrite a saved principals.directory with the host-resolved principalsDirectoryName when editing', async () => {
        const { onChangeSpy } = await mountContent(schemaWithRealms, {
          isKonnect: true,
          isEditing: true,
          principalsDirectoryName: 'host-resolved-dir',
        }, {
          config: {
            principals: { enabled: true, directory: 'my-saved-dir', error_on_miss: false },
            identity_realms: null,
          },
        })

        await expect.poll(() => calledWithMatch(onChangeSpy, (val: any) => {
          return val.config?.principals?.directory === 'my-saved-dir'
        })).toBe(true)
      })
    })
  })

  describe('Kong Manager', () => {
    it('does not show Kong Identity selector even with principals in schema', async () => {
      const { screen } = await mountContent(schemaWithRealms, { isKonnect: false })

      await expect.element(screen.getByTestId('ff-kong-identity-field')).not.toBeInTheDocument()
    })

    it('hides principals and identity_realms fields while keeping defaults in data', async () => {
      const { screen, onChangeSpy } = await mountContent(schemaWithRealms, { isKonnect: false }, {
        config: {
          principals: { enabled: false, directory: 'default' },
          identity_realms: null,
        },
      })

      await expect.element(screen.getByTestId('ff-kong-identity-field')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-object-config.principals')).not.toBeInTheDocument()
      await expect.element(screen.getByTestId('ff-array-config.identity_realms')).not.toBeInTheDocument()
      await expect.poll(() => calledWithMatch(onChangeSpy, (val: any) => {
        return val.config?.principals?.enabled === false
          && val.config?.principals?.directory === 'default'
          && val.config?.identity_realms === null
      })).toBe(true)
    })

    it('does not show Kong Identity selector without principals in schema', async () => {
      const { screen } = await mountContent(schemaWithoutPrincipals, { isKonnect: false })

      await expect.element(screen.getByTestId('ff-kong-identity-field')).not.toBeInTheDocument()
    })
  })

  describe('Konnect', () => {
    describe('Realm validation', () => {
      it('does not show validation error immediately when switching to centrally-managed', async () => {
        const { screen } = await mountContent(schemaWithRealms, { isKonnect: true }, {
          config: { principals: null, identity_realms: null },
        })

        await clickMode(screen, 'centrally-managed')

        await expect.element(screen.getByTestId('identity-realms-validation-error')).not.toBeInTheDocument()
      })

      it('shows validation error after clicking the realm section with no realm selected', async () => {
        const { screen } = await mountContent(schemaWithRealms, { isKonnect: true }, {
          config: { principals: null, identity_realms: null },
        })

        await clickMode(screen, 'centrally-managed')
        await screen.getByTestId('identity-realms-section').click()

        await expect.element(screen.getByTestId('identity-realms-validation-error')).toBeInTheDocument()
      })

      it('does not show validation error when a valid realm is already selected', async () => {
        const { screen } = await mountContent(schemaWithRealms, { isKonnect: true }, {
          config: { principals: null, identity_realms: [{ scope: 'konnect', id: 'realm-1' }] },
        })

        await screen.getByTestId('identity-realms-section').click()

        await expect.element(screen.getByTestId('identity-realms-validation-error')).not.toBeInTheDocument()
      })

      it('shows validation error after a blocked submit attempt with no realm selected', async () => {
        const { screen, triggerSave } = await mountContent(schemaWithRealms, { isKonnect: true }, {
          config: { principals: null, identity_realms: null },
        })

        await clickMode(screen, 'centrally-managed')
        await expect.element(screen.getByTestId('identity-realms-validation-error')).not.toBeInTheDocument()

        triggerSave()

        await expect.element(screen.getByTestId('identity-realms-validation-error')).toBeInTheDocument()
      })
    })
    describe('Kong Identity principals panel', () => {
    // Switch to Kong Identity mode, which is what reveals the principals panel
      const selectKongIdentity = (screen: Screen) => clickMode(screen, 'kong-identity')

      it('shows the empty-state panel when the host says principalsCreationGuideVisible is true', async () => {
        const { screen } = await mountContent(schemaWithoutRealms, { isKonnect: true, principalsCreationGuideVisible: true }, { config: { principals: { enabled: false } } })

        await selectKongIdentity(screen)

        await expect.element(screen.getByTestId('kong-identity-principals-panel')).toBeVisible()
        await expect.element(screen.getByTestId('kong-identity-create-principal')).toBeInTheDocument()
      })

      it('hides the panel when the host says principalsCreationGuideVisible is false', async () => {
        const { screen } = await mountContent(schemaWithoutRealms, { isKonnect: true, principalsCreationGuideVisible: false }, { config: { principals: { enabled: false } } })

        await selectKongIdentity(screen)

        await expect.element(screen.getByTestId('kong-identity-principals-panel')).not.toBeInTheDocument()
      })

      it('shows a loading skeleton while principalsCreationGuideVisible is unresolved (undefined)', async () => {
        const { screen } = await mountContent(schemaWithoutRealms, { isKonnect: true }, { config: { principals: { enabled: false } } })

        await selectKongIdentity(screen)

        await expect.element(screen.getByTestId('kong-identity-principals-loading')).toBeVisible()
        await expect.element(screen.getByTestId('kong-identity-principals-panel')).not.toBeInTheDocument()
      })

      it('does not show the panel unless Kong Identity mode is selected', async () => {
        const { screen } = await mountContent(schemaWithoutRealms, { isKonnect: true, principalsCreationGuideVisible: true })

        await expect.element(screen.getByTestId('ff-kong-identity-field')).toBeInTheDocument()
        await expect.element(screen.getByTestId('kong-identity-principals-panel')).not.toBeInTheDocument()
      })

      it('emits "click:create-entity" only after confirming the leave-page prompt', async () => {
        const { screen, onCreatePrincipalSpy } = await mountContent(schemaWithoutRealms, { isKonnect: true, principalsCreationGuideVisible: true }, { config: { principals: { enabled: false } } })

        await selectKongIdentity(screen)

        // Clicking opens the leave-page confirmation; the event must not fire yet
        await expect.element(screen.getByTestId('kong-identity-create-principal')).not.toBeDisabled()
        await screen.getByTestId('kong-identity-create-principal').click()
        await expect.element(screen.getByTestId('modal-action-button')).toBeVisible()
        expect(onCreatePrincipalSpy).not.toHaveBeenCalled()

        // Proceeding through the prompt emits the event
        await screen.getByTestId('modal-action-button').click()
        await expect.poll(() => onCreatePrincipalSpy).toHaveBeenCalledOnce()
      })

      it('does not emit "click:create-entity" when the leave-page prompt is cancelled', async () => {
        const { screen, onCreatePrincipalSpy } = await mountContent(schemaWithoutRealms, { isKonnect: true, principalsCreationGuideVisible: true }, { config: { principals: { enabled: false } } })

        await selectKongIdentity(screen)

        await screen.getByTestId('kong-identity-create-principal').click()
        await screen.getByTestId('modal-cancel-button').click()
        expect(onCreatePrincipalSpy).not.toHaveBeenCalled()
      })

      it('emits "click:learn-more" to open the Learning Hub when "Learn more" is clicked', async () => {
        const { screen, onLearnMoreSpy } = await mountContent(schemaWithoutRealms, { isKonnect: true, principalsCreationGuideVisible: true }, { config: { principals: { enabled: false } } })

        await selectKongIdentity(screen)

        await screen.getByTestId('kong-identity-principals-learn-more').click()
        await expect.poll(() => onLearnMoreSpy).toHaveBeenCalledExactlyOnceWith('kong-identity')
      })
    })

    describe('Data plane version compatibility alert', () => {
      const selectKongIdentity = (screen: Screen) => clickMode(screen, 'kong-identity')

      it('does not show the alert when no data plane versions are provided', async () => {
        const { screen } = await mountContent(schemaWithoutRealms, { isKonnect: true, principalsCreationGuideVisible: false }, { config: { principals: { enabled: false } } })

        await selectKongIdentity(screen)

        await expect.element(screen.getByTestId('kong-identity-dp-version-alert')).not.toBeInTheDocument()
      })

      it('does not show the alert when all data plane versions meet the minimum', async () => {
        const { screen } = await mountContent(schemaWithoutRealms, { isKonnect: true, principalsCreationGuideVisible: false, dataPlaneVersions: ['3.15.0.0', '3.16.1.2'] }, { config: { principals: { enabled: false } } })

        await selectKongIdentity(screen)

        await expect.element(screen.getByTestId('kong-identity-dp-version-alert')).not.toBeInTheDocument()
      })

      it('prioritizes the empty-state guide over the alert when no principals are configured yet', async () => {
        const { screen } = await mountContent(schemaWithoutRealms, { isKonnect: true, principalsCreationGuideVisible: true, dataPlaneVersions: ['3.10.0.0'] }, { config: { principals: { enabled: false } } })

        await selectKongIdentity(screen)

        await expect.element(screen.getByTestId('kong-identity-principals-panel')).toBeVisible()
        await expect.element(screen.getByTestId('kong-identity-dp-version-alert')).not.toBeInTheDocument()
      })

      it('shows the alert once principals are configured but a connected node is below 3.15', async () => {
        const { screen } = await mountContent(schemaWithoutRealms, { isKonnect: true, principalsCreationGuideVisible: false, dataPlaneVersions: ['3.10.0.0'] }, { config: { principals: { enabled: false } } })

        await selectKongIdentity(screen)

        await expect.element(screen.getByTestId('kong-identity-principals-panel')).not.toBeInTheDocument()
        await expect.element(screen.getByTestId('kong-identity-dp-version-alert')).toBeVisible()
      })
    })
  })
})

// The whole plugin form, which shows the errors of a failed save on the fields and
// lists them in an error summary
async function mountFormWithErrors(model: Record<string, any>, fieldErrors: FieldError[]) {
  await mockRequest({ method: 'get', url: '**/v1/realms*', body: { data: [{ id: 'realm-1', name: 'My Realm' }], meta: { next: null } } })

  return renderComponent(ConfigFormWithIdentity as any, {
    props: {
      schema: schemaWithRealms,
      model,
      isEditing: true,
      pluginName: 'key-auth',
      onFormChange: vi.fn(),
    },
    global: {
      provide: {
        [FORMS_CONFIG]: { app: 'konnect', apiBaseUrl: 'https://us.api.konghq.com', principalsCreationGuideVisible: false },
        [FEATURE_FLAGS.KHCP_20393_IDENTITY_PRINCIPALS_UI]: true,
        [PLUGIN_FORM_FIELD_ERRORS as symbol]: { enabled: ref(true), errors: ref(fieldErrors), schema: shallowRef() },
      },
    },
  })
}

describe('ConfigFormContent field errors', () => {
  const kongIdentityModel = {
    config: { principals: { enabled: true, directory: 'missing', error_on_miss: true }, identity_realms: null },
  }

  it('shows the principals errors on the mode cards and links to them', async () => {
    const screen = await mountFormWithErrors(kongIdentityModel, [{ path: 'config.principals.directory', message: 'directory not found' }])

    await expect.element(screen.getByTestId('ff-field-errors-config.principals')).toHaveTextContent('directory not found')
    // The directory has no control of its own, so the reveal lands on the cards
    // around it without focusing one
    await screen.getByTestId('ff-error-summary-item-config.principals.directory').getByCss('.ff-error-summary-link').click()
    const errors = screen.getByTestId('ff-field-errors-config.principals')
    await expect.element(errors).toBeInTheDocument()
    await expect.element(page.elementLocator(errors.element().parentElement!)).toHaveClass('ff-reveal-highlight')
  })

  it('shows the error_on_miss errors on its radios only and links to them', async () => {
    const screen = await mountFormWithErrors(kongIdentityModel, [{ path: 'config.principals.error_on_miss', message: 'expected a boolean' }])

    // The advanced fields open to show it
    await screen.getByTestId('ff-error-summary-item-config.principals.error_on_miss').getByCss('.ff-error-summary-link').click()
    await expect.element(screen.getByTestId('ff-field-errors-config.principals.error_on_miss')).toBeVisible()
    await expect.element(screen.getByTestId('ff-field-errors-config.principals.error_on_miss')).toHaveTextContent('expected a boolean')
    await expect.element(screen.getByTestId('principals-error-on-miss-true')).toHaveFocus()
    await expect.element(screen.getByTestId('ff-field-errors-config.principals')).not.toBeInTheDocument()
  })

  it('shows the identity_realms errors on the realms select and links to it', async () => {
    const screen = await mountFormWithErrors(
      { config: { principals: null, identity_realms: [{ scope: 'realm', id: 'realm-1', region: 'us' }] } },
      [{ path: 'config.identity_realms', message: 'realm not found' }],
    )

    await expect.element(screen.getByTestId('ff-identity-realms-field')).toHaveTextContent('realm not found')
    await screen.getByTestId('ff-error-summary-item-config.identity_realms').getByCss('.ff-error-summary-link').click()
    await expect.element(screen.getByTestId('ff-identity-realms-field')).toHaveClass('ff-reveal-highlight')
  })
})
