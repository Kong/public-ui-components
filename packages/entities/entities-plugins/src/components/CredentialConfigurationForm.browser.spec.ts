import { describe, expect, it, vi } from 'vitest'
import { mockRequest, renderComponent } from '@test-utils/browser'
import { userEvent } from 'vitest/browser'
import CredentialConfigurationForm from './CredentialConfigurationForm.vue'
import basicAuthCredentialSchema from '../definitions/schemas/credentials/mockedBasicAuthSchema.json'
import type { KonnectPluginFormConfig } from '../types'

const baseConfig: KonnectPluginFormConfig = {
  app: 'konnect',
  apiBaseUrl: '/us/kong-api',
  controlPlaneId: 'abc-123-i-love-cats',
}

describe('<CredentialConfigurationForm />', () => {
  it('prefills the form from the record and only emits schema fields', async () => {
    const onUpdate = vi.fn()

    const screen = await renderComponent(CredentialConfigurationForm, {
      props: {
        config: baseConfig,
        credentialType: 'basic-auth',
        editing: true,
        record: {
          id: 'cred-1',
          created_at: 1700516447,
          updated_at: 1700516447,
          consumer: { id: 'consumer-1' },
          username: 'kai',
          password: '',
        },
        'onUpdate:modelValue': onUpdate,
      },
    })

    await expect.element(screen.getByTestId('ff-username')).toHaveValue('kai')
    await expect.element(screen.getByTestId('ff-password')).toHaveValue('')

    await userEvent.type(screen.getByTestId('ff-username'), '-edited')
    await expect.poll(() => onUpdate.mock.lastCall?.[0]).toMatchObject({ username: 'kai-edited', password: '' })
    const model = onUpdate.mock.lastCall?.[0]
    for (const key of ['id', 'created_at', 'updated_at', 'consumer']) {
      expect(model).not.toHaveProperty(key)
    }
  })

  it('renders the secret masked with a rotate action when editing', async () => {
    const screen = await renderComponent(CredentialConfigurationForm, {
      props: {
        config: baseConfig,
        credentialType: 'key-auth',
        editing: true,
        record: { id: 'cred-1', key: 'existing-key' },
      },
    })

    const input = screen.getByTestId('ff-key').getByTestId('sensitive-input')
    await expect.element(input).toHaveValue('••••••••••••••')
    await expect.element(input).toHaveAttribute('readonly')
    await screen.getByTestId('sensitive-input-rotate').click()
    await expect.element(input).toHaveValue('existing-key')
    await expect.element(input).not.toHaveAttribute('readonly')
  })

  it('renders the secret as editable when creating', async () => {
    const screen = await renderComponent(CredentialConfigurationForm, {
      props: { config: baseConfig, credentialType: 'key-auth' },
    })

    await expect.element(screen.getByTestId('ff-key').getByTestId('sensitive-input')).toBeInTheDocument()
    await expect.element(screen.getByTestId('sensitive-input-rotate')).not.toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-key').getByTestId('sensitive-input')).not.toHaveAttribute('readonly')
  })

  it('uses the provided schema instead of fetching it', async () => {
    const schemaRequest = await mockRequest({ method: 'get', url: '**/schemas/**', passthrough: true })

    const screen = await renderComponent(CredentialConfigurationForm, {
      props: {
        config: { app: 'kongManager', workspace: 'default', apiBaseUrl: '/kong-manager' },
        credentialType: 'basic-auth',
        schema: basicAuthCredentialSchema,
      },
    })

    await expect.element(screen.getByTestId('ff-username')).toBeVisible()
    expect(schemaRequest).toHaveLength(0)
  })
})
