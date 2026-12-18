import { describe, expect, it, vi } from 'vitest'
import { renderComponent } from '@test-utils/browser'
import AuthPluginOnboardingCard from './AuthPluginOnboardingCard.vue'

const createEntityTo = { name: 'create-consumer-credential-form' }
const addCredentialTo = { name: 'add-credential-to-consumer-form' }

describe('<AuthPluginOnboardingCard />', () => {
  it('shows only the "create a consumer" item when there are no consumers yet', async () => {
    const screen = await renderComponent(AuthPluginOnboardingCard, {
      props: { authMode: 'consumers', createEntityTo, hasExistingEntity: false, pluginType: 'key-auth' },
    })

    await expect.element(screen.getByTestId('onboarding-item-0')).toHaveTextContent('Create a consumer')
    await expect.element(screen.getByTestId('onboarding-item-1')).not.toBeInTheDocument()
  })

  it('shows both items once consumers already exist', async () => {
    const screen = await renderComponent(AuthPluginOnboardingCard, {
      props: { addCredentialTo, authMode: 'consumers', createEntityTo, hasExistingEntity: true, pluginType: 'key-auth' },
    })

    await expect.element(screen.getByTestId('onboarding-item-0')).toHaveTextContent('Create a consumer')
    await expect.element(screen.getByTestId('onboarding-item-1')).toHaveTextContent('Add a key authentication credential')
  })

  it('renders plugin-specific copy for jwt, matching the per-plugin-type Figma design', async () => {
    const screen = await renderComponent(AuthPluginOnboardingCard, {
      props: { addCredentialTo, authMode: 'consumers', createEntityTo, hasExistingEntity: true, pluginType: 'jwt' },
    })

    await expect.element(screen.getByTestId('onboarding-card-title')).toHaveTextContent('Next steps for JWT plugins')
    await expect.element(screen.getByTestId('onboarding-item-0')).toHaveTextContent('JWT credential')
    await expect.element(screen.getByTestId('onboarding-item-1')).toHaveTextContent('Add a JWT credential')
  })

  it('renders authorization copy (not authentication) for acl', async () => {
    const screen = await renderComponent(AuthPluginOnboardingCard, {
      props: { addCredentialTo, authMode: 'consumers', createEntityTo, hasExistingEntity: true, pluginType: 'acl' },
    })

    await expect.element(screen.getByTestId('onboarding-card-title')).toHaveTextContent('Next steps for ACL plugins')
    await expect.element(screen.getByTestId('onboarding-item-1')).toHaveTextContent('Add an ACL credential')
  })

  it('renders the same plugin-specific copy for centrally-managed as for consumers', async () => {
    const screen = await renderComponent(AuthPluginOnboardingCard, {
      props: { addCredentialTo, authMode: 'centrally-managed', createEntityTo, hasExistingEntity: true, pluginType: 'key-auth' },
    })

    await expect.element(screen.getByTestId('onboarding-item-0')).toHaveTextContent('Create a consumer')
    await expect.element(screen.getByTestId('onboarding-item-1')).toHaveTextContent('Add a key authentication credential')
  })

  it('renders generic principal copy, not plugin-specific consumer copy, for kong-identity', async () => {
    const screen = await renderComponent(AuthPluginOnboardingCard, {
      props: { addCredentialTo, authMode: 'kong-identity', createEntityTo, hasExistingEntity: true, pluginType: 'key-auth' },
    })

    await expect.element(screen.getByTestId('onboarding-item-0')).toHaveTextContent('Create a principal')
    await expect.element(screen.getByTestId('onboarding-item-1')).toHaveTextContent('Add authentication to a principal')
  })

  it('renders each item as a route-link, with no modal or click handler owned by the card', async () => {
    const screen = await renderComponent(AuthPluginOnboardingCard, {
      props: { addCredentialTo, authMode: 'consumers', createEntityTo, hasExistingEntity: true, pluginType: 'key-auth' },
    })

    // the shared `RouterLink` test stub doesn't replace the tag name, so assert the `button` branch was skipped instead
    await expect.element(screen.getByTestId('onboarding-item-0')).toBeInTheDocument()
    expect(screen.getByTestId('onboarding-item-0').element().matches('button')).toBe(false)
    await expect.element(screen.getByTestId('onboarding-item-1')).toBeInTheDocument()
    expect(screen.getByTestId('onboarding-item-1').element().matches('button')).toBe(false)
  })

  it('renders an item as a button and runs the handler when `onCreateEntityClick`/`onAddCredentialClick` is given instead of a route', async () => {
    const onCreateEntityClick = vi.fn()
    const onAddCredentialClick = vi.fn()

    const screen = await renderComponent(AuthPluginOnboardingCard, {
      props: {
        authMode: 'consumers',
        hasExistingEntity: true,
        onAddCredentialClick,
        onCreateEntityClick,
        pluginType: 'key-auth',
      },
    })

    await expect.element(screen.getByTestId('onboarding-item-0')).toBeInTheDocument()
    expect(screen.getByTestId('onboarding-item-0').element().matches('button')).toBe(true)
    await screen.getByTestId('onboarding-item-0').click()
    await expect.poll(() => onCreateEntityClick).toHaveBeenCalledOnce()

    await expect.element(screen.getByTestId('onboarding-item-1')).toBeInTheDocument()
    expect(screen.getByTestId('onboarding-item-1').element().matches('button')).toBe(true)
    await screen.getByTestId('onboarding-item-1').click()
    await expect.poll(() => onAddCredentialClick).toHaveBeenCalledOnce()
  })

  it('supports mixing a route for one item with a click handler for the other', async () => {
    const onAddCredentialClick = vi.fn()

    const screen = await renderComponent(AuthPluginOnboardingCard, {
      props: { authMode: 'consumers', createEntityTo, hasExistingEntity: true, onAddCredentialClick, pluginType: 'key-auth' },
    })

    await expect.element(screen.getByTestId('onboarding-item-0')).toBeInTheDocument()
    expect(screen.getByTestId('onboarding-item-0').element().matches('button')).toBe(false)
    await expect.element(screen.getByTestId('onboarding-item-1')).toBeInTheDocument()
    expect(screen.getByTestId('onboarding-item-1').element().matches('button')).toBe(true)
    await screen.getByTestId('onboarding-item-1').click()
    await expect.poll(() => onAddCredentialClick).toHaveBeenCalledOnce()
  })

  it('omits the second item entirely when hasExistingEntity is true but neither addCredentialTo nor onAddCredentialClick is given', async () => {
    const screen = await renderComponent(AuthPluginOnboardingCard, {
      props: { authMode: 'consumers', createEntityTo, hasExistingEntity: true, pluginType: 'key-auth' },
    })

    await expect.element(screen.getByTestId('onboarding-item-0')).toBeInTheDocument()
    await expect.element(screen.getByTestId('onboarding-item-1')).not.toBeInTheDocument()
  })

  it('emits dismiss when the card is dismissed', async () => {
    const dismissSpy = vi.fn()

    const screen = await renderComponent(AuthPluginOnboardingCard, {
      props: {
        authMode: 'consumers',
        createEntityTo,
        hasExistingEntity: false,
        onDismiss: dismissSpy,
        pluginType: 'key-auth',
      },
    })

    await screen.getByTestId('onboarding-card-close').click()
    await expect.poll(() => dismissSpy).toHaveBeenCalled()
  })
})
