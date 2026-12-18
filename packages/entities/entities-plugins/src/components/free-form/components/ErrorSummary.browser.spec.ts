import { defineComponent, h, onMounted, ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { renderComponent } from '@test-utils/browser'
import ErrorSummary from './ErrorSummary.vue'

import type { FieldError, FormSchema } from '@kong-ui-public/freeform'

describe('<ErrorSummary />', () => {
  const schema: FormSchema = {
    type: 'record',
    fields: [{
      config: {
        type: 'record',
        fields: [
          { redis: { type: 'record', fields: [{ host: { type: 'string' } }] } },
          {
            servers: {
              type: 'array',
              elements: { type: 'record', fields: [{ port: { type: 'integer' } }] },
            },
          },
          { headers: { type: 'map', keys: { type: 'string' }, values: { type: 'string' } } },
        ],
      },
    }],
  }

  const entityError: FieldError = { path: '', message: 'at least one of these fields must be non-empty' }
  const hostError: FieldError = { path: 'config.redis.host', message: 'required field missing' }
  const portError: FieldError = { path: 'config.servers.1.port', message: 'value should be between 0 and 65535' }
  const headerError: FieldError = { path: 'config.headers["x.trace"]', message: 'header names must not contain a dot' }

  async function mountSummary(errors: FieldError[], unmatchedErrors: FieldError[] = []) {
    // Deeply reactive, as a host's `ref` is: its items are proxies of the raw errors
    const errorsRef = ref(errors)
    const onSelect = vi.fn()
    const onReveal = vi.fn()
    const screen = await renderComponent(() => h(ErrorSummary, {
      errors: errorsRef.value,
      unmatchedErrors,
      schema,
      onSelect,
      onReveal,
    }))
    return { screen, errorsRef, onSelect, onReveal }
  }

  it('renders nothing without errors', async () => {
    const { screen } = await mountSummary([])

    await expect.element(screen.getByTestId('ff-error-summary')).not.toBeInTheDocument()
  })

  it('lists the errors with readable field names, expanded by default', async () => {
    const { screen } = await mountSummary([entityError, hostError, portError, headerError], [entityError])

    await expect.element(screen.getByTestId('ff-error-summary')).toHaveTextContent('4 errors')
    await expect.element(screen.getByTestId('ff-error-summary-toggle')).toHaveAttribute('aria-expanded', 'true')
    await expect.element(screen.getByTestId('ff-error-summary-list')).toBeVisible()

    const hostItem = screen.getByTestId('ff-error-summary-item-config.redis.host')
    await expect.element(hostItem).toHaveTextContent('Redis › Host:')
    await expect.element(hostItem).toHaveTextContent('required field missing')
    await expect.element(screen.getByTestId('ff-error-summary-item-config.servers.1.port')).toHaveTextContent('Servers #2 › Port:')
    await expect.element(screen.getByTestId('ff-error-summary-item-config.headers["x.trace"]')).toHaveTextContent('Headers › "x.trace":')
    // An error on the whole entity
    await expect.element(screen.getByTestId('ff-error-summary-item-')).toHaveTextContent('Plugin:')
  })

  it('links only the errors a field shows', async () => {
    const { screen } = await mountSummary([entityError, hostError], [entityError])

    await expect.element(screen.getByTestId('ff-error-summary-item-config.redis.host').getByCss('button')).toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-error-summary-item-').getByCss('button')).not.toBeInTheDocument()
  })

  it('emits `select` with the error when its field name is clicked', async () => {
    const { screen, onSelect } = await mountSummary([entityError, hostError, portError], [entityError])

    await screen.getByTestId('ff-error-summary-item-config.servers.1.port').getByCss('button').click()
    await expect.poll(() => onSelect).toHaveBeenCalledWith(portError)
  })

  it('links the fields a message names by their labels, and emits `reveal` with their path', async () => {
    const checkError: FieldError = {
      path: '',
      message: "at least one of these fields must be non-empty: 'config.redis.host', 'config.unknown'",
    }
    const { screen, onSelect, onReveal } = await mountSummary([checkError], [checkError])

    // Only the name the schema has is a link, showing the field's label
    const buttons = screen.getByTestId('ff-error-summary-item-').getByCss('button')
    await expect.poll(() => buttons.elements()).toHaveLength(1)
    await expect.element(buttons).toHaveTextContent(/^Redis › Host$/)
    await expect.element(screen.getByTestId('ff-error-summary-item-'))
      .toHaveTextContent("at least one of these fields must be non-empty: Redis › Host, 'config.unknown'")

    await screen.getByTestId('ff-error-summary-field-link-config.redis.host').click()
    await expect.poll(() => onReveal).toHaveBeenCalledExactlyOnceWith('config.redis.host')
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('labels the fields a message names relative to the record the error is on', async () => {
    const recordError: FieldError = {
      path: 'config.redis',
      message: "all or none of these fields must be set: 'host', 'config.servers'",
    }
    const { screen } = await mountSummary([recordError])

    // `host` is in the record, so the record's label is not repeated; `config.servers` is not
    await expect.element(screen.getByTestId('ff-error-summary-item-config.redis'))
      .toHaveTextContent('Redis: all or none of these fields must be set: Host, Servers')
    await expect.element(screen.getByTestId('ff-error-summary-field-link-config.redis.host')).toHaveTextContent(/^Host$/)
    await expect.element(screen.getByTestId('ff-error-summary-field-link-config.servers')).toHaveTextContent(/^Servers$/)
  })

  it('shows only the message of an error on the whole config, and does not select it', async () => {
    const configError: FieldError = {
      path: 'config',
      message: "all or none of these fields must be set: 'config.redis.host', 'config.servers'",
    }
    const { screen, onSelect } = await mountSummary([configError, hostError])

    const configItem = screen.getByTestId('ff-error-summary-item-config')
    await expect.poll(() => configItem.element().textContent?.replace(/\s+/g, ' ').trim())
      .toBe('all or none of these fields must be set: Redis › Host, Servers')
    await expect.element(configItem.getByCss('.ff-error-summary-link, .ff-error-summary-label')).not.toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-error-summary-field-link-config.redis.host')).toHaveTextContent(/^Redis › Host$/)

    // The first error that can be selected is the field's
    await expect.poll(() => onSelect).toHaveBeenCalledExactlyOnceWith(hostError)
  })

  it('collapses to the count and expands again', async () => {
    const { screen } = await mountSummary([hostError])

    await screen.getByTestId('ff-error-summary-toggle').click()
    await expect.element(screen.getByTestId('ff-error-summary-toggle')).toHaveAttribute('aria-expanded', 'false')
    await expect.element(screen.getByCss('.ff-error-summary-body')).toHaveAttribute('inert')
    await expect.element(screen.getByTestId('ff-error-summary')).toHaveTextContent('1 error')

    await screen.getByTestId('ff-error-summary-toggle').click()
    await expect.element(screen.getByTestId('ff-error-summary-toggle')).toHaveAttribute('aria-expanded', 'true')
    await expect.element(screen.getByCss('.ff-error-summary-body')).not.toHaveAttribute('inert')
  })

  it('selects the first linked error when it mounts with errors', async () => {
    const { onSelect } = await mountSummary([entityError, hostError, portError], [entityError])

    await expect.poll(() => onSelect).toHaveBeenCalledExactlyOnceWith(hostError)
  })

  it('waits for `unmatchedErrors` that the host passes one render after mounting', async () => {
    const onSelect = vi.fn()
    // Like a host that reads `unmatchedErrors` from a template ref to the form
    const Host = defineComponent(() => {
      const unmatchedErrors = ref<FieldError[]>()
      onMounted(() => {
        unmatchedErrors.value = [entityError]
      })
      return () => h(ErrorSummary, {
        errors: [entityError, hostError],
        unmatchedErrors: unmatchedErrors.value,
        schema,
        onSelect,
      })
    })
    await renderComponent(() => h(Host))

    await expect.poll(() => onSelect).toHaveBeenCalledExactlyOnceWith(hostError)
  })

  it('announces the error count to screen readers', async () => {
    const { screen, errorsRef: errors } = await mountSummary([])
    const liveRegion = screen.getByCss('[aria-live="polite"]')
    await expect.poll(() => liveRegion.element().textContent).toBe('')

    errors.value = [hostError, portError]
    await expect.element(liveRegion).toHaveTextContent('2 errors')
  })

  it('selects the first linked error when errors show up, but not when they change', async () => {
    const { screen, errorsRef: errors, onSelect } = await mountSummary([])
    expect(onSelect).not.toHaveBeenCalled()

    errors.value = [hostError, portError]
    await expect.poll(() => onSelect).toHaveBeenCalledExactlyOnceWith(hostError)

    // e.g. an array item is removed through the form
    errors.value = [portError]
    await expect.element(screen.getByTestId('ff-error-summary')).toHaveTextContent('1 error')
    expect(onSelect).toHaveBeenCalledOnce()
  })
})
