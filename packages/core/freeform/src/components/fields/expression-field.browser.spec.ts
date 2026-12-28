import { describe, expect, it, vi } from 'vitest'
import { renderComponent } from '@test-utils/browser'
import Form from '../Form.vue'
import type { FormSchema, RecordFieldSchema } from '../../form-schema'
import type { FormConfig } from '../../types'

/**
 * A schema shaped like rate-limiting's: expressible fields under `config`, with
 * their twins under a sibling root `expressions` record.
 */
function createExpressibleSchema(): FormSchema {
  return {
    type: 'record',
    fields: [
      {
        config: {
          type: 'record',
          required: true,
          fields: [
            {
              minute: {
                type: 'number',
                expressible: true,
                gt: 0,
              },
            },
            {
              plain: {
                type: 'number',
              },
            },
            {
              limit: {
                type: 'array',
                expressible: true,
                elements: { type: 'number' },
              },
            },
          ],
        },
      },
      {
        expressions: {
          type: 'record',
          required: false,
          fields: [
            {
              minute: {
                type: 'string',
                len_min: 0,
                len_max: 1024,
                expressible_kong_type: 'number',
                source_field: { type: 'number', gt: 0 },
              },
            },
            {
              limit: {
                type: 'array',
                elements: {
                  type: 'string',
                  len_min: 0,
                  len_max: 1024,
                  expressible_kong_type: 'number',
                  source_field: { type: 'number' },
                },
              },
            },
          ],
        },
      },
    ],
  } as FormSchema
}

async function renderForm(options: {
  schema?: FormSchema
  data?: Record<string, unknown>
  config?: FormConfig
} = {}) {
  const onChangeSpy = vi.fn()
  const screen = await renderComponent(Form, {
    props: {
      schema: options.schema ?? createExpressibleSchema(),
      data: options.data,
      config: options.config,
      onChange: onChangeSpy,
    },
  })
  return { screen, onChangeSpy }
}

async function assertLastExpressions(onChangeSpy: ReturnType<typeof vi.fn>, expected: unknown) {
  // `toStrictEqual`, like Chai's `deep.equal`: `{ minute: undefined }` is not `{}`
  await expect.poll(() => onChangeSpy.mock.lastCall?.[0]?.expressions).toStrictEqual(expected)
}

describe('expressible fields', () => {
  it('offers the trigger only for fields that have a twin', async () => {
    const { screen } = await renderForm()

    await expect.element(screen.getByTestId('ff-expression-add-config.minute')).toBeVisible()
    // `config.plain` is not expressible, and `config.limit` is expressible only
    // element-wise — neither gets a control of its own.
    await expect.element(screen.getByTestId('ff-expression-add-config.plain')).not.toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-expression-add-config.limit')).not.toBeInTheDocument()
  })

  it('renders nothing when the schema declares no expressions record', async () => {
    const { screen } = await renderForm({
      schema: {
        type: 'record',
        fields: [{
          config: {
            type: 'record',
            required: true,
            fields: [{ minute: { type: 'number', expressible: true } }],
          },
        }],
      },
    })

    await expect.element(screen.getByTestId('ff-config.minute')).toBeVisible()
    await expect.element(screen.getByTestId('ff-expression-config.minute')).not.toBeInTheDocument()
  })

  it('does not render the expressions record as a field of its own', async () => {
    const { screen } = await renderForm()

    await expect.element(screen.getByTestId('ff-object-expressions')).not.toBeInTheDocument()
    // The twin input only exists once the trigger is used.
    await expect.element(screen.getByTestId('ff-expressions.minute')).not.toBeInTheDocument()
  })

  it('writes the typed expression to the twin path', async () => {
    const { screen, onChangeSpy } = await renderForm()

    await screen.getByTestId('ff-expression-add-config.minute').click()
    await expect.element(screen.getByTestId('ff-expressions.minute')).toBeVisible()
    await screen.getByTestId('ff-expressions.minute').fill('req.size * 2')

    await assertLastExpressions(onChangeSpy, { minute: 'req.size * 2' })
  })

  it('labels the editor and states the type the expression must return', async () => {
    const { screen } = await renderForm()

    await screen.getByTestId('ff-expression-add-config.minute').click()
    const editor = screen.getByTestId('ff-expression-config.minute')
    await expect.element(editor).toHaveTextContent('Kong plug-in dynamic expression')
    // Derived from the twin's `expressible_kong_type`, not hardcoded copy.
    await expect.element(editor).toHaveTextContent('The expression must return a number')
    await expect.element(editor).toHaveTextContent('Learn more')
  })

  it('starts expanded when the incoming data already holds an expression', async () => {
    const { screen } = await renderForm({
      data: {
        config: { minute: null, plain: null, limit: [] },
        expressions: { minute: 'req.size' },
      },
    })

    await expect.element(screen.getByTestId('ff-expressions.minute')).toHaveValue('req.size')
    await expect.element(screen.getByTestId('ff-expression-add-config.minute')).not.toBeInTheDocument()
  })

  it('unsets the expression and collapses when removed', async () => {
    const { screen, onChangeSpy } = await renderForm({
      data: {
        config: { minute: null, plain: null, limit: [] },
        expressions: { minute: 'req.size' },
      },
    })

    await screen.getByTestId('ff-expression-remove-config.minute').click()

    await expect.element(screen.getByTestId('ff-expressions.minute')).not.toBeInTheDocument()
    await expect.element(screen.getByTestId('ff-expression-add-config.minute')).toBeVisible()
    await assertLastExpressions(onChangeSpy, { minute: null })
  })

  it('writes the configured empty sentinel when removed', async () => {
    const { screen, onChangeSpy } = await renderForm({
      config: { emptyFieldValue: 'undefined' },
      data: {
        config: { minute: undefined, plain: undefined, limit: [] },
        expressions: { minute: 'req.size' },
      },
    })

    await screen.getByTestId('ff-expression-remove-config.minute').click()

    await assertLastExpressions(onChangeSpy, { minute: undefined })
  })

  it('gives each array element its own expression', async () => {
    const { screen, onChangeSpy } = await renderForm()

    await screen.getByTestId('ff-add-item-btn-config.limit').click()
    await screen.getByTestId('ff-add-item-btn-config.limit').click()

    await screen.getByTestId('ff-expression-add-config.limit.1').click()
    await screen.getByTestId('ff-expressions.limit.1').fill('req.size')

    // The twin array is index-aligned with the source array, so the expression
    // lands at index 1 and index 0 holds `''` — the Gateway's "no expression"
    // sentinel, which keeps the slot rather than dropping it.
    await assertLastExpressions(onChangeSpy, { limit: ['', 'req.size'] })
  })

  it('keeps a hidden field\'s expression hidden', async () => {
    const screen = await renderComponent(Form, {
      props: {
        schema: createExpressibleSchema(),
        renderRules: {
          dependencies: {
            'config.minute': ['config.plain', 42],
          },
        },
        onChange: vi.fn(),
      },
    })

    await expect.element(screen.getByTestId('ff-expression-config.minute')).not.toBeVisible()

    await screen.getByTestId('ff-config.plain').fill('42')
    await expect.element(screen.getByTestId('ff-expression-config.minute')).toBeVisible()
  })
})

// ── Version compatibility ─────────────────────────────────────────────────────

/**
 * `createExpressibleSchema()` with `min_ai_gateway_version: '2.4'` on one field
 * of one root record — `('config', 'minute')` tags the source field, locking
 * the whole value/expression pair; `('expressions', 'minute')` tags the twin
 * alone, locking only the expression affordances.
 */
function createTaggedSchema(recordName: 'config' | 'expressions', fieldName: string): FormSchema {
  const schema = createExpressibleSchema()
  const record = schema.fields
    .map(entry => entry[recordName])
    .find((candidate): candidate is RecordFieldSchema => !!candidate && candidate.type === 'record')
  const target = record?.fields.find(entry => fieldName in entry)?.[fieldName]

  if (target) {
    target.min_ai_gateway_version = '2.4'
  }

  return schema
}

describe('expressible fields — version gating', () => {
  it('disables the trigger beside the locked value input when the source field is version-locked', async () => {
    const { screen } = await renderForm({ schema: createTaggedSchema('config', 'minute'), config: { minRuntimeVersion: '2.3' } })

    // The value input locks through its own useField versionInfo...
    await expect.element(screen.getByTestId('ff-config.minute')).toBeDisabled()
    // ...and the expression affordance locks with it: an expression overrides
    // the value on every request, so a runtime that can't support the value
    // can't support its expression either.
    await expect.element(screen.getByTestId('ff-expression-add-config.minute')).toBeDisabled()
  })

  it('keeps a saved expression visible but read-only, and its value in the payload, when locked', async () => {
    const { screen, onChangeSpy } = await renderForm({
      schema: createTaggedSchema('config', 'minute'),
      config: { minRuntimeVersion: '2.3' },
      data: { config: { minute: null, plain: null, limit: [] }, expressions: { minute: 'req.size' } },
    })

    // Read-only, same contract as every other version-locked field: the editor
    // renders with its saved value and neither the textarea nor the remove
    // button can change it.
    await expect.element(screen.getByTestId('ff-expressions.minute')).toHaveValue('req.size')
    await expect.element(screen.getByTestId('ff-expressions.minute')).toBeDisabled()
    await expect.element(screen.getByTestId('ff-expression-remove-config.minute')).toBeDisabled()
    const label = screen.getByTestId('ff-expression-label-config.minute')
    await expect.element(label).toHaveTextContent('minimum runtime version')
    await expect.element(label).toHaveTextContent('Supply this value as an expression')

    // Disabled, not hidden — and never pruned: the expression stays in the
    // emitted payload untouched.
    await assertLastExpressions(onChangeSpy, { minute: 'req.size' })
  })

  it('leaves the pair fully usable when the runtime satisfies the requirement', async () => {
    const { screen, onChangeSpy } = await renderForm({ schema: createTaggedSchema('config', 'minute'), config: { minRuntimeVersion: '2.4' } })

    await expect.element(screen.getByTestId('ff-config.minute')).toBeEnabled()
    await expect.element(screen.getByTestId('ff-expression-add-config.minute')).toBeEnabled()

    await screen.getByTestId('ff-expression-add-config.minute').click()
    await expect.element(screen.getByTestId('ff-expressions.minute')).toBeEnabled()
    await screen.getByTestId('ff-expressions.minute').fill('req.size * 2')
    await assertLastExpressions(onChangeSpy, { minute: 'req.size * 2' })
  })

  it('locks through the twin\'s own requirement when the source field is untagged', async () => {
    const { screen } = await renderForm({ schema: createTaggedSchema('expressions', 'minute'), config: { minRuntimeVersion: '2.3' } })

    // The value input is fine — the runtime supports the field — but the
    // expression feature arrived later, so its affordances lock.
    await expect.element(screen.getByTestId('ff-config.minute')).toBeEnabled()
    await expect.element(screen.getByTestId('ff-expression-add-config.minute')).toBeDisabled()
  })

  it('locks every expression affordance when the root expressions record is version-locked and no twin is tagged', async () => {
    // The shape the AI Gateway Plugin entity declares (kong-ee aigw-master):
    // the root `expressions` record itself carries the requirement — the
    // whole expression feature is version-gated — while neither the source
    // fields nor their twins are tagged individually. Every twin must
    // inherit the lock through the ancestor walk.
    const schema = createExpressibleSchema()
    const expressionsRecord = schema.fields
      .map(entry => entry.expressions)
      .find((candidate): candidate is RecordFieldSchema => !!candidate && candidate.type === 'record')
    if (expressionsRecord) {
      expressionsRecord.min_ai_gateway_version = '2.3'
    }

    const { screen } = await renderForm({ schema, config: { minRuntimeVersion: '2.2' } })

    // The value inputs are fine — the runtime supports the fields — but
    // expressions as a feature arrived later, so every affordance locks.
    await expect.element(screen.getByTestId('ff-config.minute')).toBeEnabled()
    await expect.element(screen.getByTestId('ff-expression-add-config.minute')).toBeDisabled()
  })

  it('fails open when no minRuntimeVersion is configured', async () => {
    const { screen } = await renderForm({ schema: createTaggedSchema('config', 'minute') })

    await expect.element(screen.getByTestId('ff-config.minute')).toBeEnabled()
    await expect.element(screen.getByTestId('ff-expression-add-config.minute')).toBeEnabled()
  })
})
