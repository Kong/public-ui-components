import { describe, expect, it, vi } from 'vitest'
import { mockRequest, renderComponent, waitForRequests } from '@test-utils/browser'
import AddCredentialToConsumerForm from './AddCredentialToConsumerForm.vue'
import type { KonnectPluginFormConfig } from '../types'

const baseConfig: KonnectPluginFormConfig = {
  app: 'konnect',
  apiBaseUrl: '/us/kong-api',
  controlPlaneId: 'abc-123-i-love-cats',
}

const consumer = { id: 'consumer-1', username: 'kai' }

describe('<AddCredentialToConsumerForm />', () => {
  const interceptConsumersList = (mockData: Array<Record<string, any>> = []) => mockRequest({
    method: 'get',
    url: `${baseConfig.apiBaseUrl}/v2/control-planes/${baseConfig.controlPlaneId}/core-entities/consumers*`,
    status: 200,
    body: { data: mockData, total: mockData.length },
  })

  it('disables the primary action until a consumer is selected', async () => {
    const listConsumers = await interceptConsumersList([consumer])

    const screen = await renderComponent(AddCredentialToConsumerForm, {
      props: { config: baseConfig, credentialType: 'key-auth' },
    })

    await waitForRequests(listConsumers)
    await expect.element(screen.getByTestId('other-create-form-submit')).toBeDisabled()

    await screen.getByTestId('choose-consumer-select').click()
    await screen.getByTestId(`select-item-${consumer.id}`).click()

    await expect.element(screen.getByTestId('ff-key')).toBeInTheDocument()
  })

  it('submits the credential for the selected consumer and emits success', async () => {
    const listConsumers = await interceptConsumersList([consumer])
    const createCredential = await mockRequest({
      method: 'post',
      url: `${baseConfig.apiBaseUrl}/v2/control-planes/${baseConfig.controlPlaneId}/core-entities/consumers/${consumer.id}/key-auth`,
      status: 200,
      body: { id: 'cred-1', key: 'kong-key' },
    })
    const successSpy = vi.fn()

    const screen = await renderComponent(AddCredentialToConsumerForm, {
      props: { config: baseConfig, onSuccess: successSpy, credentialType: 'key-auth' },
    })

    await waitForRequests(listConsumers)
    await screen.getByTestId('choose-consumer-select').click()
    await screen.getByTestId(`select-item-${consumer.id}`).click()

    await screen.getByTestId('ff-key').getByTestId('sensitive-input').fill('kong-key')
    await screen.getByTestId('other-create-form-submit').click()

    await waitForRequests(createCredential)
    await expect.poll(() => successSpy).toHaveBeenCalledWith(expect.objectContaining({ id: 'cred-1' }))
  })

  it('emits cancel when Cancel is clicked', async () => {
    const listConsumers = await interceptConsumersList([])
    const cancelSpy = vi.fn()

    const screen = await renderComponent(AddCredentialToConsumerForm, {
      props: { config: baseConfig, onCancel: cancelSpy, credentialType: 'key-auth' },
    })

    await waitForRequests(listConsumers)
    await screen.getByTestId('other-create-form-cancel').click()
    await expect.poll(() => cancelSpy).toHaveBeenCalled()
  })
})
