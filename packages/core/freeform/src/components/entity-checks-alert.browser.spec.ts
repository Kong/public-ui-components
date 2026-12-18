import { describe, expect, it } from 'vitest'
import { renderComponent } from '@test-utils/browser'
import Form from './Form.vue'
import type { FormSchema } from '../form-schema'

const schema: FormSchema = {
  type: 'record',
  fields: [
    {
      limits: {
        type: 'record',
        required: true,
        entity_checks: [
          { at_least_one_of: ['second', 'redis.host'] },
        ],
        fields: [
          { second: { type: 'integer' } },
          {
            redis: {
              type: 'record',
              fields: [{ host: { type: 'string' } }],
            },
          },
        ],
      },
    },
  ],
}

const data = { limits: { second: null, redis: { host: 'localhost' } } }

describe('EntityChecksAlert links', () => {
  it('reveals the field a check names', async () => {
    const screen = await renderComponent(Form, { props: { schema, data } })

    await screen.getByTestId('ff-entity-check-field-second').click()
    await expect.element(screen.getByTestId('ff-limits.second')).toHaveFocus()
  })

  it('reveals a nested field, expanding its collapsed record on the way', async () => {
    const screen = await renderComponent(Form, { props: { schema, data } })
    await screen.getByTestId('ff-object-toggle-btn-limits.redis').click()
    await expect.element(screen.getByTestId('ff-limits.redis.host')).not.toBeInTheDocument()

    const link = screen.getByTestId('ff-entity-check-field-redis.host')
    await expect.element(link).toHaveTextContent(/^Redis › Host$/)
    await link.click()
    await expect.element(screen.getByTestId('ff-limits.redis.host')).toBeVisible()
    await expect.element(screen.getByTestId('ff-limits.redis.host')).toHaveFocus()
  })
})

describe('EntityChecksAlert links inside a map entry', () => {
  const mapSchema: FormSchema = {
    type: 'record',
    fields: [{
      providers: {
        type: 'map',
        keys: { type: 'string' },
        values: {
          type: 'record',
          entity_checks: [{ at_least_one_of: ['model', 'options.temperature'] }],
          fields: [
            { model: { type: 'string' } },
            { options: { type: 'record', fields: [{ temperature: { type: 'number' } }] } },
          ],
        },
      },
    }],
  }

  it('reveals a field of the entry, whose key has a dot in it', async () => {
    // The record's path holds a key ID, which the link turns back into `"azure.openai"`
    const screen = await renderComponent(Form, { props: { schema: mapSchema, data: { providers: { 'azure.openai': { model: 'gpt-4o', options: { temperature: 0.7 } } } } } })

    await screen.getByTestId('ff-entity-check-field-options.temperature').click()
    await expect.poll(() => (document.activeElement as HTMLInputElement | null)?.value).toBe('0.7')
  })
})
