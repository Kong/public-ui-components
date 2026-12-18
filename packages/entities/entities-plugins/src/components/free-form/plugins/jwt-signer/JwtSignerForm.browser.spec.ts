import { describe, expect, it, vi } from 'vitest'
import { renderComponent } from '@test-utils/browser'
import JwtSignerForm from './JwtSignerForm.vue'
import { FORMS_CONFIG } from '../../const'
import type { FormSchema } from '@kong-ui-public/freeform'

const ERROR_MESSAGE_FRAGMENT = 'HTTP/HTTPS URL'

const createSchema = (): FormSchema => ({
  type: 'record',
  fields: [{
    config: {
      type: 'record',
      required: true,
      fields: [
        { access_token_keyset: { type: 'string', default: 'kong' } },
        { access_token_signing: { type: 'boolean', default: true } },
        { access_token_upstream_header: { type: 'string', default: 'Authorization:Bearer' } },
        { channel_token_keyset: { type: 'string', default: 'kong' } },
        { channel_token_signing: { type: 'boolean', default: true } },
        { channel_token_upstream_header: { type: 'string' } },
      ],
    },
  }],
})

interface MountOptions {
  isEditing?: boolean
  model?: Record<string, any>
  app?: 'konnect' | 'kongManager'
}

const mountForm = async (options: MountOptions = {}) => {
  const { isEditing = false, model, app = 'konnect' } = options

  const formsConfig = app === 'konnect'
    ? { app: 'konnect' as const, apiBaseUrl: '/us/kong-api', controlPlaneId: '123' }
    : { app: 'kongManager' as const, apiBaseUrl: '/kong-manager' }

  return renderComponent(JwtSignerForm as any, {
    props: {
      schema: createSchema(),
      model: model ?? {},
      isEditing,
      pluginName: 'jwt-signer',
      onFormChange: vi.fn(),
    },
    global: {
      provide: {
        [FORMS_CONFIG]: formsConfig,
      },
    },
  })
}

type Screen = Awaited<ReturnType<typeof mountForm>>

const keysetInput = (screen: Screen, scope: 'access' | 'channel') =>
  screen.getByTestId(`ff-config.${scope}_token_keyset`)

/** The `.k-input` wrapper of the keyset input, when it is in the error state */
const keysetErrorWrapper = (screen: Screen, scope: 'access' | 'channel') =>
  screen.getByCss(`.k-input.input-error:has([data-testid="ff-config.${scope}_token_keyset"])`)

const keysetWrapper = (screen: Screen, scope: 'access' | 'channel') =>
  screen.getByCss(`.k-input:has([data-testid="ff-config.${scope}_token_keyset"])`)

const expectKeysetError = async (screen: Screen, scope: 'access' | 'channel', textFragment = ERROR_MESSAGE_FRAGMENT) => {
  await expect.element(keysetErrorWrapper(screen, scope)).toBeInTheDocument()
  await expect.element(keysetWrapper(screen, scope).getByCss('.help-text')).toHaveTextContent(textFragment)
}

const expectNoKeysetError = async (screen: Screen, scope: 'access' | 'channel') => {
  await expect.element(keysetErrorWrapper(screen, scope)).not.toBeInTheDocument()
}

/** The test IDs of the given elements, in document order */
const idsInDocumentOrder = (screen: Screen, ids: string[]) =>
  screen.getByCss(ids.map(id => `[data-testid="${id}"]`).join(', '))
    .elements()
    .map(el => el.getAttribute('data-testid'))

describe('<JwtSignerForm /> - keyset URL validation', () => {
  describe('Konnect', () => {
    it('flags the default "kong" keyset as invalid when preconditions are met', async () => {
      const screen = await mountForm()
      await expectKeysetError(screen, 'access')
    })

    it('includes both precondition field labels in the error message', async () => {
      const screen = await mountForm()
      const helpText = keysetWrapper(screen, 'access').getByCss('.help-text')
      await expect.element(helpText).toHaveTextContent('Access token signing')
      await expect.element(helpText).toHaveTextContent('Access token upstream header')
    })

    it('clears the error when the user enters a valid http URL', async () => {
      const screen = await mountForm()
      await expectKeysetError(screen, 'access')
      await keysetInput(screen, 'access').fill('http://idp.example.com/.well-known/jwks.json')
      await expectNoKeysetError(screen, 'access')
    })

    it('clears the error when the user enters a valid https URL', async () => {
      const screen = await mountForm()
      await keysetInput(screen, 'access').fill('https://idp.example.com/jwks')
      await expectNoKeysetError(screen, 'access')
    })

    it('flags non-http schemes such as ftp://', async () => {
      const screen = await mountForm()
      await keysetInput(screen, 'access').fill('ftp://idp.example.com/jwks')
      await expectKeysetError(screen, 'access')
    })

    it('flags an empty keyset', async () => {
      const screen = await mountForm({
        isEditing: true,
        model: {
          config: {
            access_token_signing: true,
            access_token_upstream_header: 'Authorization:Bearer',
            access_token_keyset: '',
            channel_token_signing: false,
          },
        },
      })
      await expectKeysetError(screen, 'access')
    })

    it('flags a null keyset', async () => {
      const screen = await mountForm({
        isEditing: true,
        model: {
          config: {
            access_token_signing: true,
            access_token_upstream_header: 'Authorization:Bearer',
            access_token_keyset: null,
            channel_token_signing: false,
          },
        },
      })
      await expectKeysetError(screen, 'access')
    })

    it('does not flag the keyset when signing is disabled', async () => {
      const screen = await mountForm({
        isEditing: true,
        model: {
          config: {
            access_token_signing: false,
            access_token_upstream_header: 'Authorization:Bearer',
            access_token_keyset: 'kong',
            channel_token_signing: false,
          },
        },
      })
      await expectNoKeysetError(screen, 'access')
    })

    it('does not flag the keyset when the upstream header is empty', async () => {
      const screen = await mountForm({
        isEditing: true,
        model: {
          config: {
            access_token_signing: true,
            access_token_upstream_header: '',
            access_token_keyset: 'kong',
            channel_token_signing: false,
          },
        },
      })
      await expectNoKeysetError(screen, 'access')
    })

    it('flags the channel keyset when channel preconditions are met', async () => {
      const screen = await mountForm({
        isEditing: true,
        model: {
          config: {
            access_token_signing: false,
            channel_token_signing: true,
            channel_token_upstream_header: 'X-Channel-Token:Bearer',
            channel_token_keyset: 'kong',
          },
        },
      })
      await expectKeysetError(screen, 'channel')
      const helpText = keysetWrapper(screen, 'channel').getByCss('.help-text')
      await expect.element(helpText).toHaveTextContent('Channel token signing')
      await expect.element(helpText).toHaveTextContent('Channel token upstream header')
    })
  })

  describe('Field ordering via bundles', () => {
    it('hoists access signing + upstream_header above keyset', async () => {
      const screen = await mountForm()

      await expect.poll(() => idsInDocumentOrder(screen, [
        'ff-config.access_token_signing',
        'ff-config.access_token_upstream_header',
        'ff-config.access_token_keyset',
      ])).toEqual([
        'ff-config.access_token_signing',
        'ff-config.access_token_upstream_header',
        'ff-config.access_token_keyset',
      ])
    })

    it('hoists channel signing + upstream_header above keyset', async () => {
      const screen = await mountForm()

      await expect.poll(() => idsInDocumentOrder(screen, [
        'ff-config.channel_token_signing',
        'ff-config.channel_token_upstream_header',
        'ff-config.channel_token_keyset',
      ])).toEqual([
        'ff-config.channel_token_signing',
        'ff-config.channel_token_upstream_header',
        'ff-config.channel_token_keyset',
      ])
    })
  })

  describe('Kong Manager', () => {
    it('never flags the keyset even when Konnect preconditions would trigger', async () => {
      const screen = await mountForm({ app: 'kongManager' })
      await expectNoKeysetError(screen, 'access')
      await expectNoKeysetError(screen, 'channel')
    })

    it('does not flag a non-URL keyset on Kong Manager edit', async () => {
      const screen = await mountForm({
        app: 'kongManager',
        isEditing: true,
        model: {
          config: {
            access_token_signing: true,
            access_token_upstream_header: 'Authorization:Bearer',
            access_token_keyset: 'kong',
            channel_token_signing: false,
          },
        },
      })
      await expectNoKeysetError(screen, 'access')
    })
  })
})
