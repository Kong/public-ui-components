import { describe, expect, it, vi } from 'vitest'
import { renderComponent } from '@test-utils/browser'
import ACLForm from './ACLForm.vue'
import aclSchema, { aclSchemaWithoutWhenModes } from '../../../../../fixtures/schemas/acl'
import type { FormSchema } from '@kong-ui-public/freeform'

interface RenderOptions {
  schema?: FormSchema
  model?: Record<string, any>
}

const renderForm = async (options: RenderOptions = {}) => {
  const { schema = aclSchema, model = { config: {} } } = options
  const onFormChange = vi.fn()

  const screen = await renderComponent(ACLForm as any, {
    props: {
      schema,
      model,
      isEditing: false,
      pluginName: 'acl',
      onFormChange,
    },
  })

  /** The payload of the last `form-change` event */
  const lastFormChange = () => onFormChange.mock.lastCall?.[0]

  return { screen, lastFormChange }
}

describe('<ACLForm /> - mode switching', () => {
  it('defaults to the allow mode with the allow field visible', async () => {
    const { screen } = await renderForm()

    await expect.element(screen.getByTestId('ff-acl-mode-allow')).toBeChecked()
    await expect.element(screen.getByTestId('ff-array-config.allow')).toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-array-config.deny')).not.toBeInTheDocument()
  })

  it('pre-selects the mode that already has data on load', async () => {
    const { screen } = await renderForm({ model: { config: { deny_when: ['request.method == "GET"'] } } })

    await expect.element(screen.getByTestId('ff-acl-mode-deny_when')).toBeChecked()
    await expect.element(screen.getByTestId('ff-array-config.deny_when')).toBeInTheDocument()
  })

  it('switches the checked radio and the rendered field when a new mode is picked', async () => {
    const { screen } = await renderForm()

    await screen.getByTestId('ff-acl-mode-deny').click()
    await expect.element(screen.getByTestId('ff-acl-mode-allow')).not.toBeChecked()
    await expect.element(screen.getByTestId('ff-acl-mode-deny')).toBeChecked()
    await expect.element(screen.getByTestId('ff-array-config.deny')).toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-array-config.allow')).not.toBeInTheDocument()

    await screen.getByTestId('ff-acl-mode-allow_when').click()
    await expect.element(screen.getByTestId('ff-acl-mode-deny')).not.toBeChecked()
    await expect.element(screen.getByTestId('ff-acl-mode-allow_when')).toBeChecked()
    await expect.element(screen.getByTestId('ff-array-config.allow_when')).toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-array-config.deny')).not.toBeInTheDocument()
  })

  it('shows the correct field label after switching modes (no stale label from a reused Field instance)', async () => {
    const { screen } = await renderForm()

    await expect.element(screen.getByTestId('ff-label-config.allow')).toHaveTextContent('Allowed list')
    await expect.element(screen.getByTestId('ff-label-config.allow').getByCss('code').first()).toHaveTextContent('config.allow')

    await screen.getByTestId('ff-acl-mode-deny').click()
    await expect.element(screen.getByTestId('ff-label-config.deny')).toHaveTextContent('Denied list')
    await expect.element(screen.getByTestId('ff-label-config.allow')).not.toBeInTheDocument()

    await screen.getByTestId('ff-acl-mode-allow_when').click()
    await expect.element(screen.getByTestId('ff-label-config.allow_when')).toHaveTextContent('Kong plug-in conditional expression')
    await expect.element(screen.getByTestId('ff-label-config.allow_when')).toHaveTextContent('determines whether the plugin runs')
    await expect.element(screen.getByTestId('ff-label-config.deny')).not.toBeInTheDocument()
  })

  it('labels the add-item button per mode', async () => {
    const { screen } = await renderForm()

    await expect.element(screen.getByTestId('ff-add-item-btn-config.allow')).toHaveTextContent('Add allow')

    await screen.getByTestId('ff-acl-mode-deny_when').click()
    await expect.element(screen.getByTestId('ff-add-item-btn-config.deny_when')).toHaveTextContent('Add expression')
  })

  it('renders group modes as inputs and expression modes as textareas with help', async () => {
    const { screen } = await renderForm()

    const allowInput = screen.getByTestId('ff-config.allow.0')
    await expect.poll(() => allowInput.query()?.tagName).toBe('INPUT')
    await expect.element(allowInput).toHaveAttribute('placeholder', 'Enter group names')
    await expect.element(screen.getByTestId('ff-array-item-config.allow.0').getByRole('link')).not.toBeInTheDocument()

    await screen.getByTestId('ff-acl-mode-allow_when').click()
    await expect.poll(() => screen.getByTestId('ff-config.allow_when.0').query()?.tagName).toBe('TEXTAREA')
    await expect.element(screen.getByTestId('ff-array-item-config.allow_when.0').getByRole('link')).toHaveTextContent('Learn more')
  })

  it('seeds an empty row by default so the input shows without clicking "Add"', async () => {
    const { screen } = await renderForm()

    await expect.element(screen.getByTestId('ff-array-item-config.allow.0')).toBeInTheDocument()

    await screen.getByTestId('ff-acl-mode-deny_when').click()
    await expect.element(screen.getByTestId('ff-array-item-config.deny_when.0')).toBeInTheDocument()
  })

  it('does not let the last remaining row be removed', async () => {
    const { screen } = await renderForm()

    await expect.element(screen.getByTestId('ff-array-remove-item-btn-config.allow.0')).not.toBeVisible()

    await screen.getByTestId('ff-add-item-btn-config.allow').click()
    await expect.element(screen.getByTestId('ff-array-remove-item-btn-config.allow.0')).toBeVisible()
    await expect.element(screen.getByTestId('ff-array-remove-item-btn-config.allow.1')).toBeVisible()

    await screen.getByTestId('ff-array-remove-item-btn-config.allow.1').click()
    await expect.element(screen.getByTestId('ff-array-remove-item-btn-config.allow.0')).not.toBeVisible()
  })

  it('clears the previous mode\'s data when switching', async () => {
    const { screen, lastFormChange } = await renderForm({ model: { config: { allow: ['group-a', 'group-b'] } } })

    await screen.getByTestId('ff-acl-mode-deny').click()
    await expect.poll(() => lastFormChange()?.config).toMatchObject({
      allow: null,
      allow_when: null,
      deny_when: null,
      // `deny` is the newly-active mode; it was never assigned a value in this
      // scenario, so switching to it seeds a single empty row instead of leaving
      // it blank.
      deny: [null],
    })
  })

  it('restores cached data when switching back to a previously-filled mode', async () => {
    const { screen } = await renderForm({ model: { config: { allow: ['group-a'] } } })

    await screen.getByTestId('ff-acl-mode-deny').click()
    await screen.getByTestId('ff-acl-mode-allow').click()

    await expect.element(screen.getByTestId('ff-array-item-config.allow.0')).toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-config.allow.0')).toHaveValue('group-a')
  })

  it('hides the allow_when/deny_when modes when the schema does not declare them', async () => {
    const { screen } = await renderForm({ schema: aclSchemaWithoutWhenModes })

    await expect.element(screen.getByTestId('ff-acl-mode-allow')).toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-acl-mode-deny')).toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-acl-mode-allow_when')).not.toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-acl-mode-deny_when')).not.toBeInTheDocument()
  })
})
