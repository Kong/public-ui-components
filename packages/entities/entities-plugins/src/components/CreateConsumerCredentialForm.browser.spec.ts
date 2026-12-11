import { describe, expect, it, vi } from 'vitest'
import { mockRequest, renderComponent } from '@test-utils/browser'
import CreateConsumerCredentialForm from './CreateConsumerCredentialForm.vue'
import type { KonnectPluginFormConfig } from '../types'

const baseConfig: KonnectPluginFormConfig = {
  app: 'konnect',
  apiBaseUrl: '/us/kong-api',
  controlPlaneId: 'abc-123-i-love-cats',
}

describe('<CreateConsumerCredentialForm />', () => {
  const mockCreateConsumer = (status = 200) => mockRequest({
    method: 'post',
    url: `${baseConfig.apiBaseUrl}/v2/control-planes/${baseConfig.controlPlaneId}/core-entities/consumers`,
    status,
    body: status === 200 ? { id: 'consumer-1', username: 'kai' } : { message: 'failed to create consumer' },
  })

  const mockCreateCredential = (status = 200) => mockRequest({
    method: 'post',
    url: `${baseConfig.apiBaseUrl}/v2/control-planes/${baseConfig.controlPlaneId}/core-entities/consumers/consumer-1/key-auth`,
    status,
    body: status === 200 ? { id: 'cred-1', key: 'kong-key' } : { message: 'failed to create credential' },
  })

  it('creates a consumer, then a credential, and emits success with both', async () => {
    const consumerRequests = await mockCreateConsumer()
    const credentialRequests = await mockCreateCredential()
    const onSuccess = vi.fn()

    const screen = await renderComponent(CreateConsumerCredentialForm, {
      props: {
        config: baseConfig,
        onSuccess,
        credentialType: 'key-auth',
      },
    })

    await screen.getByTestId('consumer-form-username').fill('kai')
    await screen.getByTestId('wizard-primary-action').click()
    await expect.poll(() => consumerRequests).toHaveLength(1)
    expect(consumerRequests[0].body).toMatchObject({ username: 'kai' })

    await expect.element(screen.getByTestId('wizard-stepper')).toHaveTextContent('Credential')
    await screen.getByTestId('ff-key').getByTestId('sensitive-input').fill('kong-key')
    await screen.getByTestId('wizard-primary-action').click()
    await expect.poll(() => credentialRequests).toHaveLength(1)
    expect(credentialRequests[0].body).toMatchObject({ key: 'kong-key' })

    await expect.poll(() => onSuccess).toHaveBeenCalledWith(expect.objectContaining({
      consumer: expect.objectContaining({ id: 'consumer-1' }),
      credential: expect.objectContaining({ id: 'cred-1' }),
    }))
  })

  it('stays on step 1 and shows an error when consumer creation fails', async () => {
    const consumerRequests = await mockCreateConsumer(500)

    const screen = await renderComponent(CreateConsumerCredentialForm, {
      props: { config: baseConfig, credentialType: 'key-auth' },
    })

    await screen.getByTestId('consumer-form-username').fill('kai')
    await screen.getByTestId('wizard-primary-action').click()
    await expect.poll(() => consumerRequests).toHaveLength(1)

    await expect.element(screen.getByTestId('wizard-error')).toBeVisible()
    await expect.element(screen.getByTestId('consumer-form-username')).toBeInTheDocument()
    await expect.element(screen.getByTestId('wizard-stepper')).toHaveTextContent('Consumer')
  })

  it('stays on step 2 and shows an error when credential creation fails', async () => {
    await mockCreateConsumer()
    const credentialRequests = await mockCreateCredential(500)

    const screen = await renderComponent(CreateConsumerCredentialForm, {
      props: { config: baseConfig, credentialType: 'key-auth' },
    })

    await screen.getByTestId('consumer-form-username').fill('kai')
    await screen.getByTestId('wizard-primary-action').click()

    await screen.getByTestId('ff-key').getByTestId('sensitive-input').fill('kong-key')
    await screen.getByTestId('wizard-primary-action').click()
    await expect.poll(() => credentialRequests).toHaveLength(1)

    await expect.element(screen.getByTestId('wizard-error')).toBeVisible()
    await expect.element(screen.getByTestId('ff-key')).toBeInTheDocument()
  })

  it('emits cancel when "Exit setup" is clicked on step 1', async () => {
    const onCancel = vi.fn()

    const screen = await renderComponent(CreateConsumerCredentialForm, {
      props: { config: baseConfig, onCancel, credentialType: 'key-auth' },
    })

    await expect.element(screen.getByTestId('wizard-secondary-action')).toHaveTextContent('Exit setup')
    await screen.getByTestId('wizard-secondary-action').click()
    await expect.poll(() => onCancel).toHaveBeenCalled()
  })

  it('treats "Skip" on step 2 as a partial success, keeping the created consumer', async () => {
    await mockCreateConsumer()
    const onSuccess = vi.fn()

    const screen = await renderComponent(CreateConsumerCredentialForm, {
      props: {
        config: baseConfig,
        onSuccess,
        credentialType: 'key-auth',
      },
    })

    await screen.getByTestId('consumer-form-username').fill('kai')
    await screen.getByTestId('wizard-primary-action').click()

    await expect.element(screen.getByTestId('wizard-secondary-action')).toHaveTextContent('Skip')
    await screen.getByTestId('wizard-secondary-action').click()

    await expect.poll(() => onSuccess).toHaveBeenCalledWith(expect.objectContaining({
      consumer: expect.objectContaining({ id: 'consumer-1' }),
      credential: null,
    }))
  })
})
