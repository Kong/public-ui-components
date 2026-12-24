/* eslint-disable vue/one-component-per-file -- small harness components wrap the form */
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { defineComponent, h, nextTick, onMounted, ref } from 'vue'
import { renderComponent } from '@test-utils/browser'
import Form from './Form.vue'
import Field from './fields/Field.vue'
import ObjectField from './fields/ObjectField.vue'
import { useField, useRevealContainer } from '../composables'
import type { FormSchema } from '../form-schema'
import type { FieldError, RenderRules } from '../types'
import type { RevealResult } from '../composables'

const schema: FormSchema = {
  type: 'record',
  fields: [
    {
      first: {
        type: 'record',
        required: true,
        fields: [
          { host: { type: 'string' } },
          { timeout: { type: 'integer' } },
          { extra: { type: 'string' } },
          { late: { type: 'string' } },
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
    {
      second: {
        type: 'record',
        required: true,
        fields: [
          { host: { type: 'string' } },
          { proxy: { type: 'string' } },
          { opaque: { type: 'string' } },
          { level: { type: 'string', one_of: ['info', 'debug'] } },
          { debug_body: { type: 'boolean' } },
        ],
      },
    },
  ],
}

const renderRules: RenderRules = {
  dependencies: {
    'first.redis': ['first.strategy', 'redis'],
    'second.debug_body': ['second.level', 'debug'],
  },
}

/** Renders only the slot its `v-model` names, as a tab set does */
const Tabs = defineComponent({
  props: { modelValue: { type: String, required: true } },
  emits: ['update:modelValue'],
  setup(props, { slots, emit }) {
    const root = ref<Element>()
    useRevealContainer({
      el: root,
      slots: () => ({ ...slots }),
      active: () => props.modelValue,
      open: (slotName) => {
        if (slotName) emit('update:modelValue', slotName)
      },
    })
    return () => h('div', { ref: root }, slots[props.modelValue]?.())
  },
})

/** Renders its default slot only while not collapsed; its title always shows */
const Collapse = defineComponent({
  props: { modelValue: { type: Boolean, required: true } },
  emits: ['update:modelValue'],
  setup(props, { slots, emit }) {
    useRevealContainer({
      slots: () => ({ default: slots.default }),
      open: () => emit('update:modelValue', false),
    })
    return () => h('section', [slots.title?.(), props.modelValue ? null : slots.default?.()])
  },
})

/** Hides its content while collapsed but keeps it mounted, as `KCollapse` does */
const ShowCollapse = defineComponent({
  props: { modelValue: { type: Boolean, required: true } },
  emits: ['update:modelValue'],
  setup(props, { slots, emit }) {
    const root = ref<Element>()
    useRevealContainer({
      el: root,
      open: () => emit('update:modelValue', false),
    })
    return () => h('section', { ref: root }, [h('div', { style: props.modelValue ? 'display: none' : undefined }, slots.default?.())])
  },
})

/** Renders a field in its own template, which the scan can't see */
const Opaque = defineComponent({
  setup() {
    return () => h('div', [h(Field, { name: 'second.opaque' })])
  },
})

/** Is the field `first.late`, but renders its control only once it has mounted, as one that loads its options does */
const LateControl = defineComponent({
  setup() {
    useField('first.late')
    const ready = ref(false)
    onMounted(() => {
      ready.value = true
    })
    return () => ready.value ? h('input', { 'data-testid': 'late-control' }) : null
  },
})

/** Renders a field in its own template, as `Opaque` does */
const OwnTemplate = defineComponent({
  setup() {
    return () => h('div', [h(Field, { name: 'second.proxy' })])
  },
})

/** Renders `secret` of the record around it in its own template */
const OwnTemplateSecret = defineComponent({
  setup() {
    return () => h('div', [h(Field, { name: 'secret' })])
  },
})

/** What the test needs from the harness and the form's exposed API */
type Harness = {
  tab: string
  collapsed: boolean
  showExtra: boolean
  strategy: string
  form: {
    reveal: (path: string) => Promise<RevealResult | null>
    unmatchedErrors: FieldError[]
  }
}

const TabsHarness = defineComponent({
  props: { errors: { type: Array<FieldError>, required: true } },
  setup(props, { expose }) {
    const tab = ref('first')
    const collapsed = ref(true)
    const showExtra = ref(false)
    const strategy = ref('redis')
    const form = ref<Harness['form']>()
    expose({ tab, collapsed, showExtra, strategy, form })

    return () => h(Form, {
      ref: form,
      schema,
      renderRules,
      errors: props.errors,
      data: {
        first: { host: 'a', timeout: 0, extra: 'b', strategy: strategy.value, redis: { host: '' } },
        second: { host: 'c', proxy: 'd', opaque: 'e', level: 'info', debug_body: true },
      },
    }, {
      default: () => [
        h(Field, { name: 'first.strategy' }),
        h(Tabs, { key: 'groups', modelValue: tab.value, 'onUpdate:modelValue': (value: string) => (tab.value = value) }, {
          first: () => [
            h(Field, { name: 'first.host' }),
            h(LateControl),
            h(Collapse, { key: 'advanced', modelValue: collapsed.value, 'onUpdate:modelValue': (value: boolean) => (collapsed.value = value) }, {
              title: () => h('span', 'Advanced'),
              default: () => [h(Field, { name: 'first.timeout' })],
            }),
            // View state behind a plain `v-if`: the form learns these fields once they have shown
            showExtra.value
              ? h('div', [h(Field, { name: 'first.extra' }), h(Field, { name: 'first.redis' })])
              : null,
          ],
          second: () => [
            h(Field, { name: 'second.host' }),
            h(OwnTemplate),
            h(Opaque),
            h(Field, { name: 'second.level' }),
            // Shown by a render rule only while the level is "debug"
            h(Field, { name: 'second.debug_body' }),
          ],
        }),
      ],
    })
  },
})

type Screen = Awaited<ReturnType<typeof renderComponent>>

/** Render the harness, and get its exposed state and the form's API */
async function renderHarness(errors: FieldError[]) {
  let harness: Harness | undefined
  const screen = await renderComponent(() => h(TabsHarness, {
    ref: (instance: unknown) => (harness = instance as Harness),
    errors,
  }))
  await expect.poll(() => harness).toBeDefined()
  return { screen, harness: harness! }
}

function set(harness: Harness, state: Partial<Pick<Harness, 'tab' | 'collapsed' | 'showExtra' | 'strategy'>>) {
  Object.assign(harness, state)
}

/** A spy on `console.warn` that still logs, as the Cypress spy did, restored after the test */
function spyOnWarn() {
  const warn = vi.spyOn(console, 'warn')
  onTestFinished(() => warn.mockRestore())
  return warn
}

/** Whether a call's first argument matches, like Sinon's `calledWithMatch(regexp)` */
const calledWithMatch = (spy: ReturnType<typeof spyOnWarn>, pattern: RegExp) =>
  spy.mock.calls.some(([message]) => typeof message === 'string' && pattern.test(message))

const testId = (screen: Screen, id: string) => screen.getByTestId(id)

describe('Reveal containers', () => {
  it('matches the errors of the fields in closed containers', async () => {
    const errors = [
      { path: 'first.timeout', message: 'too low' },
      { path: 'second.host', message: 'required field missing' },
      { path: 'second.opaque', message: 'invalid' },
      { path: 'third', message: 'not in the schema' },
    ]
    const { screen, harness } = await renderHarness(errors)

    await expect.element(testId(screen, 'ff-first.timeout')).not.toBeInTheDocument()
    await expect.element(testId(screen, 'ff-second.host')).not.toBeInTheDocument()
    // A component renders `second.opaque` in its own template: the form learns of it once it mounts
    await expect.poll(() => harness.form.unmatchedErrors).toStrictEqual([errors[2], errors[3]])
  })

  it('opens the containers on the way, outermost first, and focuses the field', async () => {
    const { screen, harness } = await renderHarness([])
    set(harness, { tab: 'second' })
    await expect.element(testId(screen, 'ff-first.host')).not.toBeInTheDocument()

    expect(await harness.form.reveal('first.timeout')).toStrictEqual({ path: 'first.timeout', exact: true })
    await expect.poll(() => harness.tab).toBe('first')
    await expect.poll(() => harness.collapsed).toBe(false)
    await expect.element(testId(screen, 'ff-first.timeout')).toHaveFocus()
  })

  it('finds a field a component renders in its own template once its slot has shown', async () => {
    const error = { path: 'second.opaque', message: 'invalid' }
    const warn = spyOnWarn()
    const { screen, harness } = await renderHarness([error])
    await expect.poll(() => harness.form.unmatchedErrors).toStrictEqual([error])

    // Not shown yet: nothing knows where it is
    expect(await harness.form.reveal('second.opaque')).toBe(null)
    await expect.poll(() => harness.tab).toBe('first')

    set(harness, { tab: 'second' })
    await expect.element(testId(screen, 'ff-second.opaque')).toBeVisible()
    await expect.poll(() => calledWithMatch(warn, /`second\.opaque` mounted in the "second" slot/)).toBe(true)
    await expect.poll(() => calledWithMatch(warn, /`second\.proxy` mounted in the "second" slot/)).toBe(true)
    expect(calledWithMatch(warn, /`second\.host`/)).toBe(false)
    // The containers call their slots outside of any setup or hook
    expect(calledWithMatch(warn, /invoked outside of the render function/)).toBe(false)

    set(harness, { tab: 'first' })
    await expect.element(testId(screen, 'ff-second.opaque')).not.toBeInTheDocument()
    await expect.poll(() => harness.form.unmatchedErrors).toStrictEqual([])

    // The tabs saw it show in "second"
    expect(await harness.form.reveal('second.opaque')).toStrictEqual({ path: 'second.opaque', exact: true })
    await expect.poll(() => harness.tab).toBe('second')
    await expect.element(testId(screen, 'ff-second.opaque')).toHaveFocus()
    // Once per field, though the tab mounted it again
    await expect.poll(() => warn.mock.calls.filter(([message]) => /mounted in the "second" slot/.test(String(message))).length).toBe(2)
  })

  it('opens no container for a field render rules hide', async () => {
    const error = { path: 'second.debug_body', message: 'must be off' }
    const { harness } = await renderHarness([error])
    await expect.poll(() => harness.form.unmatchedErrors).toStrictEqual([error])

    expect(await harness.form.reveal('second.debug_body')).toBe(null)
    await expect.poll(() => harness.tab).toBe('first')
  })

  it('lets a later reveal take over', async () => {
    const { screen, harness } = await renderHarness([])
    set(harness, { tab: 'second' })
    await expect.element(testId(screen, 'ff-second.opaque')).toBeVisible()
    expect(await Promise.all([harness.form.reveal('second.opaque'), harness.form.reveal('first.timeout')]))
      .toStrictEqual([null, { path: 'first.timeout', exact: true }])
    await expect.poll(() => harness.tab).toBe('first')
    await expect.poll(() => harness.collapsed).toBe(false)
  })
})

describe('Reveal memory', () => {
  it('remembers a field a `v-if` took out and reveals where it was', async () => {
    const error = { path: 'first.extra', message: 'invalid' }
    const { screen, harness } = await renderHarness([error])

    // Not shown yet: the form doesn't know it renders the field
    await expect.poll(() => harness.form.unmatchedErrors).toStrictEqual([error])

    set(harness, { showExtra: true })
    await expect.element(testId(screen, 'ff-first.extra')).toBeVisible()
    await expect.poll(() => harness.form.unmatchedErrors).toStrictEqual([])

    set(harness, { showExtra: false })
    await expect.element(testId(screen, 'ff-first.extra')).not.toBeInTheDocument()
    await expect.poll(() => harness.form.unmatchedErrors).toStrictEqual([])

    // From another tab, the reveal opens the tab it showed in and lands where the field was
    set(harness, { tab: 'second' })
    await expect.element(testId(screen, 'ff-first.host')).not.toBeInTheDocument()
    expect(await harness.form.reveal('first.extra')).toStrictEqual({ path: 'first.extra', exact: false })
    await expect.poll(() => harness.tab).toBe('first')
    await expect.element(testId(screen, 'ff-first.host')).toBeVisible()
  })

  it('remembers a field a component renders in its own template once it has shown', async () => {
    const error = { path: 'second.proxy', message: 'must be a URL' }
    const { screen, harness } = await renderHarness([error])

    // The scan can't see into the component's own template
    await expect.poll(() => harness.form.unmatchedErrors).toStrictEqual([error])

    set(harness, { tab: 'second' })
    await expect.element(testId(screen, 'ff-second.proxy')).toBeVisible()
    await expect.poll(() => harness.form.unmatchedErrors).toStrictEqual([])

    set(harness, { tab: 'first' })
    await expect.element(testId(screen, 'ff-second.proxy')).not.toBeInTheDocument()
    await expect.poll(() => harness.form.unmatchedErrors).toStrictEqual([])

    // Opening the tab it showed in mounts the field again, so the reveal lands on it
    expect(await harness.form.reveal('second.proxy')).toStrictEqual({ path: 'second.proxy', exact: true })
    await expect.poll(() => harness.tab).toBe('second')
    await expect.element(testId(screen, 'ff-second.proxy')).toHaveFocus()
  })

  it('remembers the tab of a field whose control shows only after it mounts', async () => {
    const { screen, harness } = await renderHarness([])
    await expect.element(testId(screen, 'late-control')).toBeVisible()

    set(harness, { tab: 'second' })
    await expect.element(testId(screen, 'late-control')).not.toBeInTheDocument()

    expect(await harness.form.reveal('first.late')).toStrictEqual({ path: 'first.late', exact: true })
    await expect.poll(() => harness.tab).toBe('first')
    await expect.element(testId(screen, 'late-control')).toHaveFocus()
  })

  it('forgets a field once it mounts again', async () => {
    const { screen, harness } = await renderHarness([])
    set(harness, { showExtra: true })
    await expect.element(testId(screen, 'ff-first.redis.host')).toBeVisible()
    set(harness, { showExtra: false })
    await expect.element(testId(screen, 'ff-first.redis.host')).not.toBeInTheDocument()
    set(harness, { showExtra: true })
    await expect.element(testId(screen, 'ff-first.redis.host')).toBeVisible()

    // Nothing shows a child that isn't in the schema: the reveal lands on the
    // mounted record, not where the record was once remembered
    expect(await harness.form.reveal('first.redis.nope')).toStrictEqual({ path: 'first.redis', exact: false })
    const landing = screen.getByCss('.ff-reveal-highlight')
    await expect.poll(() => landing.elements()).toHaveLength(1)
    expect(landing.element().querySelectorAll('[data-testid="ff-first.redis.host"]')).toHaveLength(1)
    expect(landing.element().querySelectorAll('[data-testid="ff-first.extra"]')).toHaveLength(0)
  })

  it('leaves a remembered field alone once render rules hide it', async () => {
    const error = { path: 'first.redis.host', message: 'required field missing' }
    const { screen, harness } = await renderHarness([error])

    set(harness, { showExtra: true })
    await expect.element(testId(screen, 'ff-first.extra')).toBeVisible()
    set(harness, { showExtra: false })
    await expect.element(testId(screen, 'ff-first.extra')).not.toBeInTheDocument()
    await expect.poll(() => harness.form.unmatchedErrors).toStrictEqual([])

    // For the current data the field isn't there at all
    set(harness, { strategy: 'local' })
    await expect.poll(() => harness.form.unmatchedErrors).toStrictEqual([error])
    set(harness, { tab: 'second' })
    expect(await harness.form.reveal('first.redis.host')).toBe(null)
    await expect.poll(() => harness.tab).toBe('second')
  })
})

describe('Reveal containers, edge cases', () => {
  const configSchema: FormSchema = {
    type: 'record',
    fields: [{
      config: {
        type: 'record',
        required: true,
        fields: [
          { host: { type: 'string' } },
          { secret: { type: 'string' } },
          { mode: { type: 'string' } },
          { other: { type: 'string' } },
          { extra: { type: 'string' } },
          {
            tls: {
              type: 'record',
              fields: [{ verify: { type: 'boolean' } }, { ca: { type: 'string' } }],
            },
          },
        ],
      },
    }],
  }
  const configData = { config: { host: 'a', secret: 'b', mode: 'basic', other: 'c', extra: 'd', tls: { verify: true, ca: 'pem' } } }
  const secretError = { path: 'config.secret', message: 'invalid' }

  type FormApi = Harness['form'] & { revealTree: unknown }

  it('scans again when the parent passes new slots', async () => {
    const name = ref('config.host')
    let form!: FormApi
    await renderComponent(() => h(defineComponent(() => () => {
      // Picked before the slot, so the slot itself reads nothing reactive
      const fieldName = name.value
      return h(Form, { ref: (instance: unknown) => (form = instance as FormApi), schema: configSchema, data: configData, errors: [secretError] }, {
        default: () => [h(Collapse, { modelValue: true }, { default: () => [h(Field, { name: fieldName })] })],
      })
    })))

    await expect.poll(() => form.unmatchedErrors).toStrictEqual([secretError])
    name.value = 'config.secret'
    await nextTick()
    await expect.poll(() => form.unmatchedErrors).toStrictEqual([])
  })

  it('reads the render rules of a record in a closed container', async () => {
    const tab = ref('first')
    let form!: FormApi
    await renderComponent(() => h(defineComponent(() => () => h(Form, { ref: (instance: unknown) => (form = instance as FormApi), schema: configSchema, data: configData, errors: [secretError] }, {
      default: () => [
        h(Tabs, { modelValue: tab.value, 'onUpdate:modelValue': (value: string) => (tab.value = value) }, {
          first: () => [h('p', 'nothing here')],
          // `secret` shows only in the "token" mode, and the mode is "basic"
          second: () => [h(ObjectField, { name: 'config', renderRules: { dependencies: { secret: ['mode', 'token'] } } })],
        }),
      ],
    }))))

    // Hidden before the record mounts, as once it has
    await expect.poll(() => form.unmatchedErrors).toStrictEqual([secretError])
    expect(await form.reveal('config.secret')).toBe(null)
    await expect.poll(() => tab.value).toBe('first')
  })

  it('treats a field as hidden when its dependency is hidden by the rules of a closed container', async () => {
    const tab = ref('first')
    let form!: FormApi
    await renderComponent(() => h(defineComponent(() => () => h(Form, { ref: (instance: unknown) => (form = instance as FormApi), schema: configSchema, data: configData, errors: [secretError] }, {
      default: () => [
        h(Tabs, { modelValue: tab.value, 'onUpdate:modelValue': (value: string) => (tab.value = value) }, {
          first: () => [h('p', 'nothing here')],
          // `other` shows only in the "token" mode, and the mode is "basic"; the
          // stale value of `other` ('c') would satisfy the rule of `secret`
          second: () => [h(ObjectField, { name: 'config', renderRules: { dependencies: { secret: ['other', 'c'], other: ['mode', 'token'] } } })],
        }),
      ],
    }))))

    await expect.poll(() => form.unmatchedErrors).toStrictEqual([secretError])
    expect(await form.reveal('config.secret')).toBe(null)
    await expect.poll(() => tab.value).toBe('first')
  })

  it('opens the tab a field showed in, inside a record around the tabs', async () => {
    const tab = ref('second')
    let form!: FormApi
    const screen = await renderComponent(() => h(defineComponent(() => () => h(Form, { ref: (instance: unknown) => (form = instance as FormApi), schema: configSchema, data: configData }, {
      default: () => [
        // Covers `config.secret` too, less closely than what the tabs saw
        h(ObjectField, { name: 'config', omit: ['host', 'mode', 'other', 'extra', 'tls'] }, {
          default: () => [
            // Field names in the slots are relative to the record
            h(Tabs, { modelValue: tab.value, 'onUpdate:modelValue': (value: string) => (tab.value = value) }, {
              first: () => [h('div', [h(Field, { name: 'other' })])],
              second: () => [h('section', [h(Field, { name: 'host' }), h(OwnTemplateSecret)])],
            }),
          ],
        }),
      ],
    }))))
    await expect.element(testId(screen, 'ff-config.secret')).toBeVisible()
    tab.value = 'first'
    await expect.element(testId(screen, 'ff-config.secret')).not.toBeInTheDocument()

    expect(await form.reveal('config.secret')).toStrictEqual({ path: 'config.secret', exact: true })
    await expect.poll(() => tab.value).toBe('second')

    // A field written in a slot is found from the slot, relative to the record
    expect(await form.reveal('config.other')).toStrictEqual({ path: 'config.other', exact: true })
    await expect.poll(() => tab.value).toBe('first')
  })

  it('opens the tab whose slot renders the field, not the section of a field next to it', async () => {
    const tab = ref('second')
    let form!: FormApi
    const screen = await renderComponent(() => h(defineComponent(() => () => h(Form, { ref: (instance: unknown) => (form = instance as FormApi), schema: configSchema, data: configData, errors: [secretError] }, {
      default: () => [
        h(Collapse, { key: 'section', modelValue: false }, { default: () => [h(Field, { name: 'config.other' })] }),
        h(Tabs, { modelValue: tab.value, 'onUpdate:modelValue': (value: string) => (tab.value = value) }, {
          first: () => [h('div', [h(Field, { name: 'config.extra' })])],
          second: () => [h('section', [h(Field, { name: 'config.secret' })])],
        }),
      ],
    }))))
    await expect.element(testId(screen, 'ff-config.secret')).toBeVisible()
    tab.value = 'first'
    await expect.element(testId(screen, 'ff-config.secret')).not.toBeInTheDocument()
    await expect.poll(() => form.unmatchedErrors).toStrictEqual([])

    expect(await form.reveal('config.secret')).toStrictEqual({ path: 'config.secret', exact: true })
    await expect.poll(() => tab.value).toBe('second')
  })

  it('relays through nested containers: tabs, a section that keeps its content mounted, then a record', async () => {
    const tab = ref('first')
    const inner = ref('plain')
    const collapsed = ref(true)
    let form!: FormApi
    const screen = await renderComponent(() => h(defineComponent(() => () => h(Form, { ref: (instance: unknown) => (form = instance as FormApi), schema: configSchema, data: configData }, {
      default: () => [
        h(Tabs, { modelValue: tab.value, 'onUpdate:modelValue': (value: string) => (tab.value = value) }, {
          first: () => [h(Field, { name: 'config.host' })],
          second: () => [
            h(ShowCollapse, { modelValue: collapsed.value, 'onUpdate:modelValue': (value: boolean) => (collapsed.value = value) }, {
              default: () => [
                h(Tabs, { modelValue: inner.value, 'onUpdate:modelValue': (value: string) => (inner.value = value) }, {
                  plain: () => [h(Field, { name: 'config.mode' })],
                  secure: () => [h(ObjectField, { name: 'config.tls' })],
                }),
              ],
            }),
          ],
        }),
      ],
    }))))
    await expect.element(testId(screen, 'ff-config.host')).toBeVisible()

    expect(await form.reveal('config.tls.ca')).toStrictEqual({ path: 'config.tls.ca', exact: true })
    await expect.poll(() => [tab.value, collapsed.value, inner.value]).toStrictEqual(['second', false, 'secure'])
    await expect.element(testId(screen, 'ff-config.tls.ca')).toBeVisible()
    await expect.element(testId(screen, 'ff-config.tls.ca')).toHaveFocus()
  })
})
