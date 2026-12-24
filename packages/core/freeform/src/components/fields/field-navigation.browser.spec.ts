/* eslint-disable vue/one-component-per-file -- small harness components wrap the form */
import { describe, expect, it } from 'vitest'
import { renderComponent } from '@test-utils/browser'
import { defineComponent, h, type Component } from 'vue'
import Form from '../Form.vue'
import ArrayField from './ArrayField.vue'
import FieldRenderer from './FieldRenderer.vue'
import { FIELD_RENDERERS, useField } from '../../composables'
import type { FormSchema } from '../../form-schema'
import type { RenderRules } from '../../types'
import type { RevealOptions, RevealResult } from '../../composables'

const schema: FormSchema = {
  type: 'record',
  fields: [
    {
      connection: {
        type: 'record',
        required: true,
        fields: [
          {
            tls: {
              type: 'record',
              // The description puts a focusable tooltip trigger in the label, before the input
              fields: [{ client_cert: { type: 'string', description: 'A PEM certificate' } }],
            },
          },
        ],
      },
    },
    {
      upstreams: {
        type: 'array',
        elements: {
          type: 'record',
          fields: [{ host: { type: 'string' } }],
        },
      },
    },
    // Rendered by `RendersNothing`, see below
    { note: { type: 'string' } },
    {
      headers: {
        type: 'map',
        keys: { type: 'string' },
        values: { type: 'string' },
      },
    },
    {
      cache: {
        type: 'record',
        fields: [{ ttl: { type: 'integer' } }],
      },
    },
    // Rendered by `HiddenSearchPicker`, see below
    { picker: { type: 'string' } },
    {
      rate_limit: {
        type: 'record',
        required: true,
        fields: [
          { strategy: { type: 'string', one_of: ['local', 'redis'] } },
          {
            redis: {
              type: 'record',
              required: true,
              fields: [{ host: { type: 'string' } }],
            },
          },
        ],
      },
    },
  ],
}

const renderRules: RenderRules = {
  dependencies: {
    'rate_limit.redis': ['rate_limit.strategy', 'redis'],
  },
}

const data = {
  connection: { tls: { client_cert: 'cert' } },
  upstreams: [{ host: 'a' }, { host: 'b' }, { host: 'c' }],
  headers: { 'X-Request-Id': 'abc', 'x.y': 'dotted' },
  cache: null,
  rate_limit: { strategy: 'local', redis: { host: 'localhost' } },
}

/** A field component that registers its path but renders no element */
const RendersNothing = defineComponent({
  props: { name: { type: String, required: true } },
  setup(props) {
    useField(() => props.name)
    return () => null
  },
})

/**
 * A field component whose input doesn't render, as in a closed dropdown, and
 * whose trigger takes focus (e.g. `KMultiselect`)
 */
const HiddenSearchPicker = defineComponent({
  props: { name: { type: String, required: true } },
  setup(props) {
    useField(() => props.name)
    return () => h('div', [
      h('input', { 'data-testid': 'picker-search', style: { display: 'none' } }),
      h('div', { 'data-testid': 'picker-trigger', tabindex: 0 }, 'Pick'),
    ])
  },
})

/** What the test needs from the form's exposed API */
type RevealingForm = { reveal: (path: string, options?: RevealOptions) => Promise<RevealResult | null> }

async function renderForm() {
  let form: RevealingForm | undefined
  const screen = await renderComponent(() => h(Form, {
    schema,
    data,
    renderRules,
    ref: (instance: unknown) => {
      form = instance as RevealingForm
    },
  }, {
    [FIELD_RENDERERS]: () => [
      h(FieldRenderer, { match: ({ path }: { path: string }) => path === 'upstreams' }, {
        default: (props: Record<string, unknown>) => h(ArrayField as Component, { ...props, appearance: 'tabs' }),
      }),
      h(FieldRenderer, { match: ({ path }: { path: string }) => path === 'note' }, {
        default: (props: Record<string, unknown>) => h(RendersNothing, props as { name: string }),
      }),
      h(FieldRenderer, { match: ({ path }: { path: string }) => path === 'picker' }, {
        default: (props: Record<string, unknown>) => h(HiddenSearchPicker, props as { name: string }),
      }),
    ],
  }))
  if (!form) {
    throw new Error('The form did not render')
  }
  return { screen, form }
}

/** The value of the focused input */
const focusedValue = () => (document.activeElement as HTMLInputElement | null)?.value

/** The `.ff-reveal-highlight` ancestor of the focused element, excluding the element itself */
const focusedHighlight = () => document.activeElement?.parentElement?.closest('.ff-reveal-highlight') ?? null

describe('Field navigation', () => {
  it('expands collapsed records on the way and focuses the field', async () => {
    const { screen, form } = await renderForm()
    await screen.getByTestId('ff-object-toggle-btn-connection.tls').click()
    await expect.element(screen.getByTestId('ff-connection.tls.client_cert')).not.toBeInTheDocument()

    expect(await form.reveal('connection.tls.client_cert')).toStrictEqual({ path: 'connection.tls.client_cert', exact: true })
    await expect.element(screen.getByTestId('ff-connection.tls.client_cert')).toBeVisible()
    await expect.element(screen.getByTestId('ff-connection.tls.client_cert')).toHaveFocus()
  })

  it('switches to the tab of an array item', async () => {
    const { screen, form } = await renderForm()
    expect(await form.reveal('upstreams.2.host')).toStrictEqual({ path: 'upstreams.2.host', exact: true })
    await expect.element(screen.getByTestId('ff-upstreams.2.host')).toBeVisible()
    await expect.element(screen.getByTestId('ff-upstreams.2.host')).toHaveFocus()
    await expect.element(screen.getByTestId('ff-upstreams.2.host')).toHaveValue('c')
  })

  it('reveals map entries, including keys with a dot', async () => {
    const { form } = await renderForm()
    expect(await form.reveal('headers.X-Request-Id')).toStrictEqual({ path: 'headers.X-Request-Id', exact: true })
    await expect.poll(focusedValue).toBe('abc')

    expect(await form.reveal('headers["x.y"]')).toStrictEqual({ path: 'headers["x.y"]', exact: true })
    await expect.poll(focusedValue).toBe('dotted')
  })

  it('stops at a record that is switched off and does not switch it on', async () => {
    const { screen, form } = await renderForm()
    expect(await form.reveal('cache.ttl')).toStrictEqual({ path: 'cache', exact: false })
    await expect.element(screen.getByTestId('ff-object-switch-cache')).not.toBeChecked()
    await expect.element(screen.getByTestId('ff-cache.ttl')).not.toBeInTheDocument()
  })

  it('stops at the nearest visible ancestor of a field hidden by a render rule', async () => {
    const { form } = await renderForm()
    expect(await form.reveal('rate_limit.redis.host')).toStrictEqual({ path: 'rate_limit', exact: false })
  })

  it('returns null for a path that is not in the form', async () => {
    const { form } = await renderForm()
    expect(await form.reveal('no_such.field')).toBeNull()
  })

  it('lets a later reveal take over an unfinished one', async () => {
    const { screen, form } = await renderForm()
    await screen.getByTestId('ff-object-toggle-btn-connection.tls').click()

    // Not awaited: the second call starts while the first still waits for its records to expand
    const first = form.reveal('connection.tls.client_cert')
    const second = form.reveal('headers.X-Request-Id')
    expect(await Promise.all([first, second])).toStrictEqual([
      null,
      { path: 'headers.X-Request-Id', exact: true },
    ])
    await expect.poll(focusedValue).toBe('abc')
  })

  it('highlights the field it lands on, for twice the scroll duration', async () => {
    const { screen, form } = await renderForm()
    void form.reveal('headers.X-Request-Id', { duration: 200 })
    await expect.poll(focusedHighlight).not.toBeNull()
    expect(focusedHighlight()!.hasAttribute('style')).toBe(true)
    expect(focusedHighlight()!.getAttribute('style')).toContain('--kong-ui-freeform-reveal-highlight-duration: 400ms')
    // Removed once the highlight ends
    await expect.element(screen.getByCss('.ff-reveal-highlight')).not.toBeInTheDocument()
  })

  it('highlights for the default time when the jump is not animated', async () => {
    const { form } = await renderForm()
    expect(await form.reveal('headers.X-Request-Id', { duration: 0 })).toStrictEqual({ path: 'headers.X-Request-Id', exact: true })
    await expect.poll(focusedHighlight).not.toBeNull()
    expect(focusedHighlight()!.hasAttribute('style')).toBe(true)
    expect(focusedHighlight()!.getAttribute('style')).toContain('--kong-ui-freeform-reveal-highlight-duration: 600ms')
  })

  it('does not highlight when the highlight is turned off', async () => {
    const { screen, form } = await renderForm()
    expect(await form.reveal('headers.X-Request-Id', { highlight: false })).toStrictEqual({ path: 'headers.X-Request-Id', exact: true })
    await expect.poll(focusedValue).toBe('abc')
    await expect.element(screen.getByCss('.ff-reveal-highlight')).not.toBeInTheDocument()
  })

  it('stops scrolling when a later reveal takes over', async () => {
    const { form } = await renderForm()
    const slow = form.reveal('rate_limit.strategy', { duration: 2000 })
    // Starts while the first one is still scrolling
    const fast = new Promise(resolve => setTimeout(resolve, 300))
      .then(() => form.reveal('connection.tls.client_cert', { duration: 0 }))
    expect(await Promise.all([slow, fast])).toStrictEqual([
      null,
      { path: 'connection.tls.client_cert', exact: true },
    ])
    await expect.poll(focusedValue).toBe('cert')
  })

  it('scrolls every container on the way, not only the innermost', async () => {
    let form: RevealingForm | undefined
    // A scrollable panel that is itself below the fold of the page
    const screen = await renderComponent(defineComponent({
      setup: () => () => h('div', [
        h('div', { style: 'height: 1500px' }),
        h('div', { style: 'height: 200px; overflow: auto' }, [
          h(Form, { schema, data, renderRules, ref: (instance: unknown) => {
            form = instance as RevealingForm
          } }),
        ]),
      ]),
    }))

    await form!.reveal('rate_limit.strategy', { duration: 200 })
    const strategy = screen.getByCss('[data-testid="ff-rate_limit.strategy"]')
    await expect.element(strategy).toBeInTheDocument()
    await expect.poll(() => strategy.element().getBoundingClientRect().top, { message: 'top in the viewport' }).toBeGreaterThanOrEqual(0)
    await expect.poll(() => strategy.element().getBoundingClientRect().bottom, { message: 'bottom in the viewport' }).toBeLessThanOrEqual(window.innerHeight)
  })

  it('returns null for a malformed path', async () => {
    const { form } = await renderForm()
    expect(await form.reveal('headers["x.y"')).toBeNull()
  })

  it('focuses a control that renders, not a hidden one before it', async () => {
    const { screen, form } = await renderForm()
    expect(await form.reveal('picker')).toStrictEqual({ path: 'picker', exact: true })
    await expect.element(screen.getByTestId('picker-trigger')).toHaveFocus()
  })

  it('does not land on the next field when a field renders no element', async () => {
    const { form } = await renderForm()
    expect(await form.reveal('note')).toBeNull()
    // Nothing is focused while the body has the focus
    await expect.poll(() => document.activeElement === null || document.activeElement === document.body).toBe(true)
  })
})
