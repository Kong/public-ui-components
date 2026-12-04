/* eslint-disable vue/one-component-per-file -- small harness components wrap the form */
import { defineComponent, h, nextTick, onMounted, ref } from 'vue'
import Form from './Form.vue'
import Field from './Field.vue'
import ObjectField from './ObjectField.vue'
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

function mountHarness(errors: FieldError[]) {
  cy.mount(TabsHarness, { props: { errors } }).then(({ wrapper }) => {
    cy.wrap(wrapper.vm as unknown as Harness).as('harness')
  })
}

function set(state: Partial<Pick<Harness, 'tab' | 'collapsed' | 'showExtra' | 'strategy'>>) {
  cy.get<Harness>('@harness').then(harness => Object.assign(harness, state))
}

function reveal(path: string) {
  return cy.get<Harness>('@harness').then(harness => cy.wrap(harness.form.reveal(path)))
}

describe('Reveal containers', () => {
  it('matches the errors of the fields in closed containers', () => {
    const errors = [
      { path: 'first.timeout', message: 'too low' },
      { path: 'second.host', message: 'required field missing' },
      { path: 'second.opaque', message: 'invalid' },
      { path: 'third', message: 'not in the schema' },
    ]
    mountHarness(errors)

    cy.getTestId('ff-first.timeout').should('not.exist')
    cy.getTestId('ff-second.host').should('not.exist')
    // A component renders `second.opaque` in its own template: the form learns of it once it mounts
    cy.get('@harness').its('form.unmatchedErrors').should('deep.equal', [errors[2], errors[3]])
  })

  it('opens the containers on the way, outermost first, and focuses the field', () => {
    mountHarness([])
    set({ tab: 'second' })
    cy.getTestId('ff-first.host').should('not.exist')

    reveal('first.timeout').should('deep.equal', { path: 'first.timeout', exact: true })
    cy.get('@harness').its('tab').should('equal', 'first')
    cy.get('@harness').its('collapsed').should('equal', false)
    cy.getTestId('ff-first.timeout').should('have.focus')
  })

  it('finds a field a component renders in its own template once its slot has shown', () => {
    const error = { path: 'second.opaque', message: 'invalid' }
    cy.window().then(win => cy.spy(win.console, 'warn').as('warn'))
    mountHarness([error])
    cy.get('@harness').its('form.unmatchedErrors').should('deep.equal', [error])

    // Not shown yet: nothing knows where it is
    reveal('second.opaque').should('equal', null)
    cy.get('@harness').its('tab').should('equal', 'first')

    set({ tab: 'second' })
    cy.getTestId('ff-second.opaque').should('be.visible')
    cy.get('@warn').should('have.been.calledWithMatch', /`second\.opaque` mounted in the "second" slot/)
    cy.get('@warn').should('have.been.calledWithMatch', /`second\.proxy` mounted in the "second" slot/)
    cy.get('@warn').should('not.have.been.calledWithMatch', /`second\.host`/)
    // The containers call their slots outside of any setup or hook
    cy.get('@warn').should('not.have.been.calledWithMatch', /invoked outside of the render function/)

    set({ tab: 'first' })
    cy.getTestId('ff-second.opaque').should('not.exist')
    cy.get('@harness').its('form.unmatchedErrors').should('deep.equal', [])

    // The tabs saw it show in "second"
    reveal('second.opaque').should('deep.equal', { path: 'second.opaque', exact: true })
    cy.get('@harness').its('tab').should('equal', 'second')
    cy.getTestId('ff-second.opaque').should('have.focus')
    // Once per field, though the tab mounted it again
    cy.get<sinon.SinonSpy>('@warn')
      .then(warn => warn.getCalls().filter(call => /mounted in the "second" slot/.test(String(call.args[0]))).length)
      .should('equal', 2)
  })

  it('opens no container for a field render rules hide', () => {
    const error = { path: 'second.debug_body', message: 'must be off' }
    mountHarness([error])
    cy.get('@harness').its('form.unmatchedErrors').should('deep.equal', [error])

    reveal('second.debug_body').should('equal', null)
    cy.get('@harness').its('tab').should('equal', 'first')
  })

  it('lets a later reveal take over', () => {
    mountHarness([])
    set({ tab: 'second' })
    cy.getTestId('ff-second.opaque').should('be.visible')
    cy.get<Harness>('@harness')
      .then(harness => Promise.all([harness.form.reveal('second.opaque'), harness.form.reveal('first.timeout')]))
      .should('deep.equal', [null, { path: 'first.timeout', exact: true }])
    cy.get('@harness').its('tab').should('equal', 'first')
    cy.get('@harness').its('collapsed').should('equal', false)
  })
})

describe('Reveal memory', () => {
  it('remembers a field a `v-if` took out and reveals where it was', () => {
    const error = { path: 'first.extra', message: 'invalid' }
    mountHarness([error])

    // Not shown yet: the form doesn't know it renders the field
    cy.get('@harness').its('form.unmatchedErrors').should('deep.equal', [error])

    set({ showExtra: true })
    cy.getTestId('ff-first.extra').should('be.visible')
    cy.get('@harness').its('form.unmatchedErrors').should('deep.equal', [])

    set({ showExtra: false })
    cy.getTestId('ff-first.extra').should('not.exist')
    cy.get('@harness').its('form.unmatchedErrors').should('deep.equal', [])

    // From another tab, the reveal opens the tab it showed in and lands where the field was
    set({ tab: 'second' })
    cy.getTestId('ff-first.host').should('not.exist')
    reveal('first.extra').should('deep.equal', { path: 'first.extra', exact: false })
    cy.get('@harness').its('tab').should('equal', 'first')
    cy.getTestId('ff-first.host').should('be.visible')
  })

  it('remembers a field a component renders in its own template once it has shown', () => {
    const error = { path: 'second.proxy', message: 'must be a URL' }
    mountHarness([error])

    // The scan can't see into the component's own template
    cy.get('@harness').its('form.unmatchedErrors').should('deep.equal', [error])

    set({ tab: 'second' })
    cy.getTestId('ff-second.proxy').should('be.visible')
    cy.get('@harness').its('form.unmatchedErrors').should('deep.equal', [])

    set({ tab: 'first' })
    cy.getTestId('ff-second.proxy').should('not.exist')
    cy.get('@harness').its('form.unmatchedErrors').should('deep.equal', [])

    // Opening the tab it showed in mounts the field again, so the reveal lands on it
    reveal('second.proxy').should('deep.equal', { path: 'second.proxy', exact: true })
    cy.get('@harness').its('tab').should('equal', 'second')
    cy.getTestId('ff-second.proxy').should('have.focus')
  })

  it('remembers the tab of a field whose control shows only after it mounts', () => {
    mountHarness([])
    cy.getTestId('late-control').should('be.visible')

    set({ tab: 'second' })
    cy.getTestId('late-control').should('not.exist')

    reveal('first.late').should('deep.equal', { path: 'first.late', exact: true })
    cy.get('@harness').its('tab').should('equal', 'first')
    cy.getTestId('late-control').should('have.focus')
  })

  it('forgets a field once it mounts again', () => {
    mountHarness([])
    set({ showExtra: true })
    cy.getTestId('ff-first.redis.host').should('be.visible')
    set({ showExtra: false })
    cy.getTestId('ff-first.redis.host').should('not.exist')
    set({ showExtra: true })
    cy.getTestId('ff-first.redis.host').should('be.visible')

    // Nothing shows a child that isn't in the schema: the reveal lands on the
    // mounted record, not where the record was once remembered
    reveal('first.redis.nope').should('deep.equal', { path: 'first.redis', exact: false })
    cy.get('.ff-reveal-highlight').should('have.length', 1).then((landing) => {
      expect(landing.find('[data-testid="ff-first.redis.host"]')).to.have.length(1)
      expect(landing.find('[data-testid="ff-first.extra"]')).to.have.length(0)
    })
  })

  it('leaves a remembered field alone once render rules hide it', () => {
    const error = { path: 'first.redis.host', message: 'required field missing' }
    mountHarness([error])

    set({ showExtra: true })
    cy.getTestId('ff-first.extra').should('be.visible')
    set({ showExtra: false })
    cy.getTestId('ff-first.extra').should('not.exist')
    cy.get('@harness').its('form.unmatchedErrors').should('deep.equal', [])

    // For the current data the field isn't there at all
    set({ strategy: 'local' })
    cy.get('@harness').its('form.unmatchedErrors').should('deep.equal', [error])
    set({ tab: 'second' })
    reveal('first.redis.host').should('equal', null)
    cy.get('@harness').its('tab').should('equal', 'second')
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

  it('scans again when the parent passes new slots', () => {
    const name = ref('config.host')
    let form: FormApi
    cy.mount(() => h(defineComponent(() => () => {
      // Picked before the slot, so the slot itself reads nothing reactive
      const fieldName = name.value
      return h(Form, { ref: (instance: unknown) => (form = instance as FormApi), schema: configSchema, data: configData, errors: [secretError] }, {
        default: () => [h(Collapse, { modelValue: true }, { default: () => [h(Field, { name: fieldName })] })],
      })
    })))

    cy.then(() => form.unmatchedErrors).should('deep.equal', [secretError])
    cy.then(() => {
      name.value = 'config.secret'
      return nextTick()
    })
    cy.then(() => form.unmatchedErrors).should('deep.equal', [])
  })

  it('reads the render rules of a record in a closed container', () => {
    const tab = ref('first')
    let form: FormApi
    cy.mount(() => h(defineComponent(() => () => h(Form, { ref: (instance: unknown) => (form = instance as FormApi), schema: configSchema, data: configData, errors: [secretError] }, {
      default: () => [
        h(Tabs, { modelValue: tab.value, 'onUpdate:modelValue': (value: string) => (tab.value = value) }, {
          first: () => [h('p', 'nothing here')],
          // `secret` shows only in the "token" mode, and the mode is "basic"
          second: () => [h(ObjectField, { name: 'config', renderRules: { dependencies: { secret: ['mode', 'token'] } } })],
        }),
      ],
    }))))

    // Hidden before the record mounts, as once it has
    cy.then(() => form.unmatchedErrors).should('deep.equal', [secretError])
    cy.then(() => form.reveal('config.secret')).should('equal', null)
    cy.then(() => tab.value).should('equal', 'first')
  })

  it('opens the tab a field showed in, inside a record around the tabs', () => {
    const tab = ref('second')
    let form: FormApi
    cy.mount(() => h(defineComponent(() => () => h(Form, { ref: (instance: unknown) => (form = instance as FormApi), schema: configSchema, data: configData }, {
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
    cy.getTestId('ff-config.secret').should('be.visible')
    cy.then(() => {
      tab.value = 'first'
    })
    cy.getTestId('ff-config.secret').should('not.exist')

    cy.then(() => form.reveal('config.secret')).should('deep.equal', { path: 'config.secret', exact: true })
    cy.then(() => tab.value).should('equal', 'second')

    // A field written in a slot is found from the slot, relative to the record
    cy.then(() => form.reveal('config.other')).should('deep.equal', { path: 'config.other', exact: true })
    cy.then(() => tab.value).should('equal', 'first')
  })

  it('opens the tab whose slot renders the field, not the section of a field next to it', () => {
    const tab = ref('second')
    let form: FormApi
    cy.mount(() => h(defineComponent(() => () => h(Form, { ref: (instance: unknown) => (form = instance as FormApi), schema: configSchema, data: configData, errors: [secretError] }, {
      default: () => [
        h(Collapse, { key: 'section', modelValue: false }, { default: () => [h(Field, { name: 'config.other' })] }),
        h(Tabs, { modelValue: tab.value, 'onUpdate:modelValue': (value: string) => (tab.value = value) }, {
          first: () => [h('div', [h(Field, { name: 'config.extra' })])],
          second: () => [h('section', [h(Field, { name: 'config.secret' })])],
        }),
      ],
    }))))
    cy.getTestId('ff-config.secret').should('be.visible')
    cy.then(() => {
      tab.value = 'first'
    })
    cy.getTestId('ff-config.secret').should('not.exist')
    cy.then(() => form.unmatchedErrors).should('deep.equal', [])

    cy.then(() => form.reveal('config.secret')).should('deep.equal', { path: 'config.secret', exact: true })
    cy.then(() => tab.value).should('equal', 'second')
  })

  it('relays through nested containers: tabs, a section that keeps its content mounted, then a record', () => {
    const tab = ref('first')
    const inner = ref('plain')
    const collapsed = ref(true)
    let form: FormApi
    cy.mount(() => h(defineComponent(() => () => h(Form, { ref: (instance: unknown) => (form = instance as FormApi), schema: configSchema, data: configData }, {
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
    cy.getTestId('ff-config.host').should('be.visible')

    cy.then(() => form.reveal('config.tls.ca')).should('deep.equal', { path: 'config.tls.ca', exact: true })
    cy.then(() => [tab.value, collapsed.value, inner.value]).should('deep.equal', ['second', false, 'secure'])
    cy.getTestId('ff-config.tls.ca').should('be.visible').and('have.focus')
  })
})
