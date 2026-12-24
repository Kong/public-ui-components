import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { KCollapse } from '@kong/kongponents'
import { renderComponent } from '@test-utils/browser'
import Form from '../Form.vue'
import ObjectField from './ObjectField.vue'
import { useRevealContainer } from '../../composables'
import type { FormSchema } from '../../form-schema'
import type { FieldError } from '../../types'
import type { RevealOptions, RevealResult } from '../../composables'

// `config` split the way entities-plugins' CommonForm does it: one record shows the
// default fields, another one in a collapsed section shows the advanced ones, each
// leaving out the other's fields with `omit`. `legacy_key` is left out by both.
const schema: FormSchema = {
  type: 'record',
  fields: [{
    config: {
      type: 'record',
      required: true,
      fields: [
        { host: { type: 'string' } },
        { timeout: { type: 'integer' } },
        { redis: { type: 'record', fields: [{ host: { type: 'string' } }] } },
        { legacy_key: { type: 'string' } },
      ],
    },
  }],
}

const data = { config: { host: 'a', timeout: 1, redis: { host: 'localhost' }, legacy_key: 'x' } }

/** A collapsed section that opens for a reveal, as `AdvancedFields` does */
const AdvancedSection = defineComponent({
  setup(_, { slots }) {
    const collapsed = ref(true)
    const root = ref<{ $el: Element } | null>(null)
    useRevealContainer({
      el: () => root.value?.$el,
      open: () => {
        collapsed.value = false
      },
    })
    return () => h(KCollapse, {
      ref: root,
      modelValue: collapsed.value,
      'onUpdate:modelValue': (value: boolean) => {
        collapsed.value = value
      },
      triggerLabel: 'Advanced',
      'data-testid': 'advanced-section',
    }, slots)
  },
})

type FormApi = {
  reveal: (path: string, options?: RevealOptions) => Promise<RevealResult | null>
  unmatchedErrors: FieldError[]
}

async function renderSplitForm(errors: FieldError[] = []) {
  let form: FormApi | undefined
  const screen = await renderComponent(() => h(Form, { schema, data, errors, ref: (instance: unknown) => {
    form = instance as FormApi
  } }, {
    default: () => [
      h(ObjectField, { name: 'config', asChild: true, omit: ['timeout', 'redis', 'legacy_key'] }),
      h(AdvancedSection, null, {
        default: () => h(ObjectField, { name: 'config', asChild: true, omit: ['host', 'legacy_key'] }),
      }),
    ],
  }))
  return { screen, form: () => form! }
}

describe('Fields split across records with omit', () => {
  it('matches an error only when a record renders its field', async () => {
    const errors = [
      { path: 'config.host', message: 'invalid hostname' },
      { path: 'config.timeout', message: 'must be positive' },
      { path: 'config.legacy_key', message: 'unknown field' },
    ]
    const { screen, form } = await renderSplitForm(errors)

    await expect.element(screen.getByTestId('ff-field-errors-config.host')).toHaveTextContent(/^invalid hostname$/)
    // Rendered in the collapsed section, so shown once it opens
    await expect.element(screen.getByTestId('ff-field-errors-config.timeout')).toBeInTheDocument()
    // Both records leave it out: no field shows it, so the host gets it
    await expect.poll(() => form().unmatchedErrors).toEqual([errors[2]])
  })

  it('shows an error on the split record where the fields it names are rendered', async () => {
    const advancedOnly = { path: 'config', message: 'advanced check', fields: ['config.timeout', 'config.redis.host'] }
    const both = { path: 'config', message: 'mixed check', fields: ['config.host', 'config.timeout'] }
    const unnamed = { path: 'config', message: 'record check' }
    const { screen } = await renderSplitForm([advancedOnly, both, unnamed])

    const advancedErrors = screen.getByTestId('advanced-section').getByCss('[data-testid="ff-field-errors-config"]')
    await expect.element(advancedErrors).toHaveTextContent('advanced check')
    await expect.element(advancedErrors).toHaveTextContent('mixed check')
    await expect.element(advancedErrors).toHaveTextContent('record check')
    // The default fields leave out every field the first check names
    const defaultErrors = screen.getByCss('[data-testid="ff-field-errors-config"]').first()
    await expect.element(defaultErrors).not.toHaveTextContent('advanced check')
    await expect.element(defaultErrors).toHaveTextContent('mixed check')
    // Naming no fields, an error is on the whole record, so each part shows it
    await expect.element(defaultErrors).toHaveTextContent('record check')
  })

  it('matches an error again once the field that renders it mounts', async () => {
    const error = { path: 'config.timeout', message: 'must be positive' }
    const showAdvanced = ref(false)
    let form: FormApi | undefined
    // A container that unmounts its content, like a tab with `v-if`
    const screen = await renderComponent(() => h(Form, { schema, data, errors: [error], ref: (instance: unknown) => {
      form = instance as FormApi
    } }, {
      default: () => [
        h(ObjectField, { name: 'config', asChild: true, omit: ['timeout', 'redis', 'legacy_key'] }),
        showAdvanced.value
          ? h(ObjectField, { name: 'config', asChild: true, omit: ['host', 'legacy_key'] })
          : null,
      ],
    }))

    await expect.poll(() => form!.unmatchedErrors).toEqual([error])
    showAdvanced.value = true
    await nextTick()
    await expect.element(screen.getByTestId('ff-field-errors-config.timeout')).toHaveTextContent(/^must be positive$/)
    await expect.poll(() => form!.unmatchedErrors).toEqual([])
  })

  it('opens the collapsed section to reveal a field inside it', async () => {
    const { screen, form } = await renderSplitForm()
    await expect.element(screen.getByTestId('ff-config.timeout')).not.toBeVisible()

    expect(await form().reveal('config.timeout', { duration: 0 })).toEqual({ path: 'config.timeout', exact: true })
    await expect.element(screen.getByTestId('ff-config.timeout')).toBeVisible()
    await expect.element(screen.getByTestId('ff-config.timeout')).toHaveFocus()
  })

  it('leaves the section collapsed for a field outside it', async () => {
    const { screen, form } = await renderSplitForm()

    expect(await form().reveal('config.host', { duration: 0 })).toEqual({ path: 'config.host', exact: true })
    await expect.element(screen.getByTestId('ff-config.timeout')).not.toBeVisible()
  })

  it('opens the section and then the record inside it', async () => {
    const { screen, form } = await renderSplitForm()
    // Collapse the record while the section stays collapsed
    const toggle = screen.getByTestId('ff-object-toggle-btn-config.redis')
    await expect.element(toggle).toBeInTheDocument()
    ;(toggle.element() as HTMLElement).click()
    await expect.element(screen.getByTestId('ff-config.redis.host')).not.toBeInTheDocument()

    expect(await form().reveal('config.redis.host', { duration: 0 })).toEqual({ path: 'config.redis.host', exact: true })
    await expect.element(screen.getByTestId('ff-config.redis.host')).toBeVisible()
    await expect.element(screen.getByTestId('ff-config.redis.host')).toHaveFocus()
  })
})
