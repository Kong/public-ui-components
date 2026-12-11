import { describe, expect, it, vi } from 'vitest'
import { renderComponent } from '@test-utils/browser'
import { ref, shallowRef } from 'vue'
import KongCircuitBreakerForm from './KongCircuitBreakerForm.vue'
import { FORMS_CONFIG } from '../../const'
import { PLUGIN_FORM_FIELD_ERRORS } from '../../field-errors/context'
import schema from '../../../../../fixtures/schemas/kong-circuit-breaker'
import type { FieldError, FormSchema } from '@kong-ui-public/freeform'

interface CircuitBreakerPayload {
  config: {
    policy_circuit: { enabled: boolean, open_when: string, max_failures: number | null, failure_percentage: number | null }
    latency_circuit: { enabled: boolean, open_when: string, max_upstream_ttfb_ms: number }
    half_open_calls: number
    identifier: string
  }
}

const mountSchema = async (formSchema: unknown, model: Record<string, unknown> = {}, isEditing = false, fieldErrors?: FieldError[]) => {
  const onFormChange = vi.fn()

  const screen = await renderComponent(KongCircuitBreakerForm, {
    props: {
      schema: formSchema as FormSchema,
      model,
      isEditing,
      pluginName: 'kong-circuit-breaker',
      onFormChange,
    },
    global: {
      provide: {
        [FORMS_CONFIG]: { app: 'konnect' as const, apiBaseUrl: '/us/kong-api', controlPlaneId: '123' },
        ...(fieldErrors
          ? { [PLUGIN_FORM_FIELD_ERRORS as symbol]: { enabled: ref(true), errors: ref(fieldErrors), schema: shallowRef() } }
          : {}),
      },
    },
  })

  /** The payload of the last `form-change` event */
  const lastFormChange = (): CircuitBreakerPayload | undefined => onFormChange.mock.lastCall?.[0]

  const openAdvanced = () => screen.getByTestId('view-advanced').getByTestId('collapse-trigger-content').click()

  const enableCircuit = (circuit: 'policy_circuit' | 'latency_circuit') =>
    screen.getByTestId(`ff-config.${circuit}.enabled`).getByCss('.switch-control').click()

  return { screen, lastFormChange, openAdvanced, enableCircuit }
}

const mountForm = (model: Record<string, unknown> = {}, isEditing = false, fieldErrors?: FieldError[]) =>
  mountSchema({ type: 'record', ...schema }, model, isEditing, fieldErrors)

describe('KongCircuitBreakerForm', () => {
  // Neither circuit is switched on for the user: turning one on fills its
  // schema defaults.
  it('starts a new plugin with both circuits off and fills defaults when one is turned on', async () => {
    const { screen, lastFormChange, enableCircuit } = await mountForm()

    await expect.element(screen.getByTestId('cb-circuits-hint')).toBeVisible()
    await expect.element(screen.getByTestId('ff-config.policy_circuit.max_failures')).not.toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-config.latency_circuit.max_upstream_ttfb_ms')).not.toBeInTheDocument()

    await enableCircuit('policy_circuit')

    await expect.element(screen.getByTestId('ff-config.policy_circuit.max_failures')).toHaveValue(20)
    await expect.element(screen.getByTestId('ff-config.policy_circuit.sampling_window_seconds')).toHaveValue(60)
    await expect.element(screen.getByTestId('ff-config.policy_circuit.recovery_period_ms')).toHaveValue(30000)
    await expect.element(screen.getByTestId('ff-config.policy_circuit.min_samples')).toBeEmptyDOMElement()

    await enableCircuit('latency_circuit')

    await expect.element(screen.getByTestId('ff-config.latency_circuit.max_upstream_ttfb_ms')).toHaveValue(3000)
    await expect.element(screen.getByTestId('ff-config.latency_circuit.max_failures')).toHaveValue(10)

    await expect.poll(() => lastFormChange()?.config.policy_circuit.enabled).toBe(true)
    await expect.poll(() => lastFormChange()?.config.latency_circuit.enabled).toBe(true)
  })

  it('leaves a saved plugin\'s circuits as they were', async () => {
    const { screen, lastFormChange } = await mountForm({
      config: {
        policy_circuit: { enabled: false },
        latency_circuit: { enabled: true, max_upstream_ttfb_ms: 1200 },
      },
    }, true)

    await expect.element(screen.getByTestId('ff-config.latency_circuit.max_upstream_ttfb_ms')).toHaveValue(1200)
    await expect.element(screen.getByTestId('ff-config.policy_circuit.max_failures')).not.toBeInTheDocument()

    await expect.poll(() => lastFormChange()?.config.policy_circuit.enabled).toBe(false)
  })

  it('emits latency and recovery edits', async () => {
    const { screen, lastFormChange, openAdvanced, enableCircuit } = await mountForm()

    await enableCircuit('latency_circuit')
    await screen.getByTestId('ff-config.latency_circuit.max_upstream_ttfb_ms').clear()
    await screen.getByTestId('ff-config.latency_circuit.max_upstream_ttfb_ms').fill('1500')

    await openAdvanced()
    await screen.getByTestId('ff-config.half_open_calls').clear()
    await screen.getByTestId('ff-config.half_open_calls').fill('3')

    await expect.poll(() => lastFormChange()?.config.latency_circuit.max_upstream_ttfb_ms).toBe(1500)
    await expect.poll(() => lastFormChange()?.config.half_open_calls).toBe(3)
  })

  it('keys circuits by route when the identifier is switched', async () => {
    const { screen, lastFormChange, openAdvanced } = await mountForm()

    await openAdvanced()
    await screen.getByTestId('ff-radio-config.identifier-route').click()

    await expect.poll(() => lastFormChange()?.config.identifier).toBe('route')
  })

  it('shows an error on the identifier radios and links to them', async () => {
    const { screen } = await mountForm({}, false, [{ path: 'config.identifier', message: 'expected one of: service, route' }])

    // The advanced settings open to show the field
    await screen.getByTestId('ff-error-summary-item-config.identifier').getByCss('.ff-error-summary-link').click()
    await expect.element(screen.getByTestId('ff-field-errors-config.identifier')).toBeVisible()
    await expect.element(screen.getByTestId('ff-field-errors-config.identifier')).toHaveTextContent('expected one of: service, route')
    await expect.element(screen.getByTestId('ff-radio-config.identifier-service')).toHaveFocus()
  })

  it('switches a circuit\'s threshold condition', async () => {
    const { screen, lastFormChange, enableCircuit } = await mountForm()

    await enableCircuit('policy_circuit')
    await screen.getByTestId('ff-radio-config.policy_circuit.open_when-both').click()

    await expect.poll(() => lastFormChange()?.config.policy_circuit.open_when).toBe('both')
  })

  // Toggling a circuit on while creating preselects "Count only"; with the
  // schema declaring no default, an unset `open_when` would show both
  // thresholds and select neither condition.
  it('defaults a circuit to the count-only threshold when it is turned on', async () => {
    const circuit = (maxFailures: number) => ({
      type: 'record',
      required: true,
      fields: [
        { enabled: { type: 'boolean', default: false } },
        { open_when: { type: 'string', required: true, one_of: ['max_failures', 'failure_percentage', 'both', 'either'] } },
        { max_failures: { type: 'integer', required: true, default: maxFailures } },
        { failure_percentage: { type: 'number', required: true, default: 10 } },
      ],
    })

    const { screen, lastFormChange, enableCircuit } = await mountSchema({
      type: 'record',
      fields: [{
        config: {
          type: 'record',
          required: true,
          fields: [
            { policy_circuit: circuit(20) },
            { latency_circuit: circuit(10) },
          ],
        },
      }],
    })

    await expect.element(screen.getByTestId('ff-radio-config.policy_circuit.open_when-max_failures')).not.toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-radio-config.latency_circuit.open_when-max_failures')).not.toBeInTheDocument()

    await enableCircuit('policy_circuit')

    await expect.element(screen.getByTestId('ff-radio-config.policy_circuit.open_when-max_failures')).toBeChecked()
    await expect.element(screen.getByTestId('ff-config.policy_circuit.max_failures')).toHaveValue(20)
    await expect.element(screen.getByTestId('ff-config.policy_circuit.failure_percentage')).not.toBeInTheDocument()

    await enableCircuit('latency_circuit')

    await expect.element(screen.getByTestId('ff-radio-config.latency_circuit.open_when-max_failures')).toBeChecked()
    await expect.element(screen.getByTestId('ff-config.latency_circuit.max_failures')).toHaveValue(10)
    await expect.element(screen.getByTestId('ff-config.latency_circuit.failure_percentage')).not.toBeInTheDocument()

    await expect.poll(() => lastFormChange()?.config.policy_circuit.open_when).toBe('max_failures')
    await expect.poll(() => lastFormChange()?.config.latency_circuit.open_when).toBe('max_failures')
  })

  // The preselect has to come from the schema: a value the Gateway dropped
  // from `one_of` leaves every radio unselected and fails its enum check.
  it('preselects a declared condition when the schema has no count-only option', async () => {
    const { screen, lastFormChange, enableCircuit } = await mountSchema({
      type: 'record',
      fields: [{
        config: {
          type: 'record',
          required: true,
          fields: [{
            policy_circuit: {
              type: 'record',
              required: true,
              fields: [
                { enabled: { type: 'boolean', default: false } },
                { open_when: { type: 'string', required: true, one_of: ['failure_percentage', 'both'] } },
                { max_failures: { type: 'integer', required: true, default: 20 } },
                { failure_percentage: { type: 'number', required: true, default: 10 } },
              ],
            },
          }],
        },
      }],
    })

    await enableCircuit('policy_circuit')

    await expect.element(screen.getByTestId('ff-radio-config.policy_circuit.open_when-failure_percentage')).toBeChecked()
    await expect.element(screen.getByTestId('ff-config.policy_circuit.failure_percentage')).toHaveValue(10)

    await expect.poll(() => lastFormChange()?.config.policy_circuit.open_when).toBe('failure_percentage')
    await expect.poll(() => lastFormChange()?.config.policy_circuit).not.toHaveProperty('max_failures')
  })

  // A circuit record is optional in the schema, so an empty draft carries no
  // record at all: the switch is what creates it, with its field defaults.
  it('fills an optional circuit record from the schema', async () => {
    const circuit = (maxFailures: number) => ({
      type: 'record',
      fields: [
        { enabled: { type: 'boolean', default: false } },
        { open_when: { type: 'string', required: true, one_of: ['max_failures', 'failure_percentage', 'both', 'either'], default: 'max_failures' } },
        { max_failures: { type: 'integer', required: true, default: maxFailures } },
        { failure_percentage: { type: 'number', required: true, default: 10 } },
        { sampling_window_seconds: { type: 'integer', required: true, default: 60 } },
        { recovery_period_ms: { type: 'integer', required: true, default: 30000 } },
      ],
    })

    const { screen, lastFormChange, enableCircuit } = await mountSchema({
      type: 'record',
      fields: [{
        config: {
          type: 'record',
          required: true,
          fields: [
            { policy_circuit: circuit(20) },
            { latency_circuit: circuit(10) },
          ],
        },
      }],
    })

    await expect.element(screen.getByTestId('ff-config.policy_circuit.max_failures')).not.toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-config.latency_circuit.max_failures')).not.toBeInTheDocument()

    await enableCircuit('policy_circuit')
    await enableCircuit('latency_circuit')

    await expect.element(screen.getByTestId('ff-config.policy_circuit.max_failures')).toHaveValue(20)
    await expect.element(screen.getByTestId('ff-config.policy_circuit.sampling_window_seconds')).toHaveValue(60)
    await expect.element(screen.getByTestId('ff-config.policy_circuit.recovery_period_ms')).toHaveValue(30000)

    await expect.element(screen.getByTestId('ff-config.latency_circuit.max_failures')).toHaveValue(10)
    await expect.element(screen.getByTestId('ff-config.latency_circuit.sampling_window_seconds')).toHaveValue(60)
    await expect.element(screen.getByTestId('ff-config.latency_circuit.recovery_period_ms')).toHaveValue(30000)

    await expect.poll(() => lastFormChange()?.config.policy_circuit.enabled).toBe(true)
    await expect.poll(() => lastFormChange()?.config.latency_circuit.enabled).toBe(true)
  })

  // A plugin saved while the record was optional comes back without it, and
  // the fill has to run while editing too.
  it('fills a circuit saved without a record when it is turned on while editing', async () => {
    const { screen, enableCircuit } = await mountForm({
      config: { policy_circuit: null, latency_circuit: null, half_open_calls: 5 },
    }, true)

    await enableCircuit('policy_circuit')

    await expect.element(screen.getByTestId('ff-config.policy_circuit.max_failures')).toHaveValue(20)
    await expect.element(screen.getByTestId('ff-config.policy_circuit.sampling_window_seconds')).toHaveValue(60)
  })

  // The fill restores every missing key, including the threshold the selected
  // condition does not use; that one has to be dropped again.
  it('keeps the unused threshold out of the payload across an off/on toggle', async () => {
    const { screen, lastFormChange, enableCircuit } = await mountForm()

    await enableCircuit('policy_circuit')
    await screen.getByTestId('ff-radio-config.policy_circuit.open_when-failure_percentage').click()
    await enableCircuit('policy_circuit')
    await enableCircuit('policy_circuit')

    await expect.element(screen.getByTestId('ff-config.policy_circuit.failure_percentage')).toHaveValue(10)
    await expect.poll(() => lastFormChange()?.config.policy_circuit).not.toHaveProperty('max_failures')
  })

  // The default is a create-time convenience: a saved threshold must survive a
  // circuit being switched off and back on.
  it('keeps a saved threshold when a circuit is turned back on while editing', async () => {
    const { screen, lastFormChange, enableCircuit } = await mountForm({
      config: {
        policy_circuit: { enabled: false },
        latency_circuit: { enabled: false, open_when: 'both', max_failures: 10, failure_percentage: 10 },
      },
    }, true)

    await enableCircuit('latency_circuit')

    await expect.element(screen.getByTestId('ff-radio-config.latency_circuit.open_when-both')).toBeChecked()
    await expect.poll(() => lastFormChange()?.config.latency_circuit.open_when).toBe('both')
  })

  // Both thresholds are `required`: the Gateway rejects a null ("required field
  // missing") but accepts an absent key, so the unused one is dropped.
  it('shows only the threshold its condition uses, and drops the other', async () => {
    const { screen, lastFormChange, enableCircuit } = await mountForm()

    await enableCircuit('policy_circuit')

    await expect.element(screen.getByTestId('ff-config.policy_circuit.max_failures')).toHaveValue(20)
    await expect.element(screen.getByTestId('ff-config.policy_circuit.failure_percentage')).not.toBeInTheDocument()

    await expect.poll(() => lastFormChange()?.config.policy_circuit.max_failures).toBe(20)
    await expect.poll(() => lastFormChange()?.config.policy_circuit).not.toHaveProperty('failure_percentage')

    await screen.getByTestId('ff-radio-config.policy_circuit.open_when-failure_percentage').click()
    await expect.element(screen.getByTestId('ff-config.policy_circuit.max_failures')).not.toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-config.policy_circuit.failure_percentage')).toHaveValue(10)

    await expect.poll(() => lastFormChange()?.config.policy_circuit).not.toHaveProperty('max_failures')
    await expect.poll(() => lastFormChange()?.config.policy_circuit.failure_percentage).toBe(10)

    // `both` and `either` need the pair, each back at its default.
    await screen.getByTestId('ff-radio-config.policy_circuit.open_when-both').click()
    await expect.element(screen.getByTestId('ff-config.policy_circuit.max_failures')).toHaveValue(20)
    await expect.element(screen.getByTestId('ff-config.policy_circuit.failure_percentage')).toHaveValue(10)
  })

  // Offering a value the schema dropped would fail the Gateway's enum check.
  it('offers only the enum options the schema declares', async () => {
    const { screen, openAdvanced, enableCircuit } = await mountSchema({
      type: 'record',
      fields: [{
        config: {
          type: 'record',
          required: true,
          fields: [
            { identifier: { type: 'string', one_of: ['service'], default: 'service' } },
            {
              policy_circuit: {
                type: 'record',
                required: true,
                fields: [
                  { enabled: { type: 'boolean', default: false } },
                  { open_when: { type: 'string', one_of: ['max_failures'], default: 'max_failures' } },
                  { max_failures: { type: 'integer', required: true, default: 20 } },
                ],
              },
            },
          ],
        },
      }],
    })

    await enableCircuit('policy_circuit')
    await openAdvanced()
    await expect.element(screen.getByTestId('ff-radio-config.identifier-service')).toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-radio-config.identifier-route')).not.toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-radio-config.policy_circuit.open_when-max_failures')).toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-radio-config.policy_circuit.open_when-both')).not.toBeInTheDocument()
  })

  // The Gateway's schema is still changing: an unknown field list used to throw
  // while a hand-placed field resolved its label, blanking the whole form.
  it('renders a schema that declares none of the fields it places', async () => {
    const { screen, openAdvanced } = await mountSchema({
      type: 'record',
      fields: [{
        config: {
          type: 'record',
          required: true,
          fields: [
            { trip_threshold: { type: 'integer', default: 7 } },
            { reset_timeout: { type: 'integer', default: 15 } },
          ],
        },
      }],
    })

    await expect.element(screen.getByTestId('cb-circuits-hint')).toBeVisible()
    await openAdvanced()
    await expect.element(screen.getByTestId('ff-config.trip_threshold')).toHaveValue(7)
    await expect.element(screen.getByTestId('ff-config.reset_timeout')).toHaveValue(15)
  })
})
