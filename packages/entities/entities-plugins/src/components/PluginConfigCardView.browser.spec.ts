import { describe, expect, it } from 'vitest'
import { mockRequest, renderComponent } from '@test-utils/browser'
import { h, reactive } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { PluginConfigCardView } from '../index'

// Port of the shared Cypress `testConfigCardView` fixture (`entities-shared/fixtures/config-card.ts`)
const testConfigCardView = (name: string, view: any, props: { record: { id: string, [key: string]: unknown } } & Record<string, unknown>) => {
  it(`${name} renders one card with title and actions slots and local code formats without requests`, async () => {
    const requests = (await Promise.all((['get', 'post', 'put', 'patch', 'delete'] as const).map((method) => mockRequest({
      method,
      url: '**',
      passthrough: true,
    })))).flat()

    const screen = await renderComponent(view, { props, slots: {
      title: () => 'Host title',
      actions: () => h('a', { href: '/docs' }, 'Documentation'),
      id: () => h('span', 'field override'),
    } })
    await expect.poll(() => screen.getByCss('.kong-ui-entity-base-config-card').elements()).toHaveLength(1)
    await expect.element(screen.getByTestId('config-card-title')).toHaveTextContent('Host title')
    await expect.element(screen.getByCss('.config-card-actions a[href="/docs"]')).toHaveTextContent('Documentation')
    await expect.element(screen.getByTestId('id-property-value')).toHaveTextContent(props.record.id)
    await expect.element(screen.getByTestId('id-property-value')).not.toHaveTextContent('field override')
    await screen.getByTestId('select-config-format').click()
    await screen.getByTestId('select-item-json').click()
    await expect.element(screen.getByCss('#json-codeblock')).toHaveTextContent(props.record.id)
    expect(requests.map((request) => request.url.href)).toEqual([])
  })
}

// `vitest-browser-vue` doesn't expose the mounted wrapper, so find the Datakit canvas instance through the DOM it rendered
const findCanvas = (screen: { container: HTMLElement }): any => {
  let instance: any = (screen.container.querySelector('.dk-flow-node') as any)?.__vueParentComponent
  while (instance && (instance.type?.__name ?? instance.type?.name) !== 'DatakitConfigCardCanvas') {
    instance = instance.parent
  }
  return instance
}
const findCanvasSchema = (screen: { container: HTMLElement }) => findCanvas(screen)?.props.schema
const findCanvasUid = (screen: { container: HTMLElement }) => findCanvas(screen)?.uid as number

describe('<PluginConfigCardView />', () => {
  testConfigCardView('PluginConfigCardView', PluginConfigCardView, { record: { id: 'plugin', name: 'key-auth', config: { key_names: ['apikey'] } }, schema: { fields: [{ config: { type: 'record', fields: [{ key_names: { type: 'array', elements: { type: 'string' } } }] } }] } })

  it('renders placeholders for unassigned scopes and empty partials', async () => {
    const screen = await renderComponent(PluginConfigCardView, { props: {
      record: { id: 'plugin', name: 'key-auth', config: {}, service: null, route: null, consumer: null, consumer_group: null, partials: [] },
      schema: { fields: [{ config: { type: 'record', fields: [] } }] },
    } })

    for (const field of ['service', 'route', 'partials']) {
      await expect.element(screen.getByTestId(`${field}-property-value`)).toHaveTextContent(/^–$/)
    }
    await expect.element(screen.getByTestId('consumer-property-value')).not.toBeInTheDocument()
    await expect.element(screen.getByTestId('consumer_group-property-value')).not.toBeInTheDocument()
  })

  it('requires the Plugin schema and shows only matching association names', async () => {
    const record = { id: 'plugin', name: 'key-auth', service: { id: 'service' }, config: { token: 'secret-token' } }
    const schema = Object.freeze({ fields: [{ config: { type: 'record', fields: [{ token: { type: 'string', encrypted: true } }] } }] })
    const router = createRouter({ history: createMemoryHistory(), routes: [
      { path: '/', component: { template: '<div />' } },
      { path: '/services/:id', component: { template: '<div />' } },
    ] })
    const screen = await renderComponent(PluginConfigCardView, { router, props: { record, schema, showNameAsLink: true } })

    await expect.element(screen.getByTestId('service-property-value')).toHaveTextContent('service')
    await expect.element(screen.getByTestId('token-property-value')).not.toHaveTextContent('secret-token')
    await screen.rerender({ referenceEntities: { service: { id: 'service', name: 'resolved-name', to: '/services/service' } } })
    await expect.element(screen.getByTestId('service-property-value')).toHaveTextContent('resolved-name')
    await expect.element(screen.getByTestId('service-property-value').getByCss('a')).toHaveAttribute('href', '/services/service')
    await screen.rerender({ referenceEntities: { service: { id: 'other', name: 'stale-name' } } })
    await expect.element(screen.getByTestId('service-property-value')).not.toHaveTextContent('stale-name')
    await screen.rerender({ schema: {} })
    await expect.element(screen.getByTestId('plugin-config-card-schema-error')).toHaveTextContent('Error loading plugin schema')
    await expect.element(screen.getByCss('.kong-ui-entity-base-config-card')).not.toBeInTheDocument()
  })

  it('passes the resolved Plugin schema to the local Datakit canvas', async () => {
    const schema = { fields: [{ config: { type: 'record', fields: [{ nodes: {
      type: 'array', elements: { type: 'record', fields: [], subschema_definitions: {
        call: { type: 'record', fields: [{ url: { type: 'string' } }, { continue_on_error: { type: 'boolean' } }] },
      } },
    } }] } }] }
    const screen = await renderComponent(PluginConfigCardView, { props: {
      config: { app: 'konnect' }, schema,
      record: { id: 'datakit', name: 'datakit', config: { nodes: [{ name: 'CALL', type: 'call', url: 'https://example.com' }] } },
    } })

    await expect.element(screen.getByCss('.dk-flow-node .name').filter({ hasText: 'CALL' })).toBeInTheDocument()
    // `findComponent` is gone with `vitest-browser-vue`, so read the schema the canvas received from its props
    expect(findCanvasSchema(screen)).toEqual(schema)
    await screen.rerender({ record: {
      id: 'datakit', name: 'datakit', config: { nodes: [{ name: 'UPDATED', type: 'call', url: 'https://example.com' }] },
    } })
    await expect.element(screen.getByCss('.dk-flow-node .name').filter({ hasText: 'UPDATED' })).toBeInTheDocument()
    await expect.element(screen.getByCss('.dk-flow-node .name').filter({ hasText: 'CALL' })).not.toBeInTheDocument()
  })

  it('rebuilds the Datakit canvas only when schema capabilities change', async () => {
    const schema = reactive({ fields: [{ config: { type: 'record', fields: [{ nodes: {
      type: 'array', elements: { type: 'record', fields: [], subschema_definitions: { call: { type: 'record', fields: [{ url: { type: 'string' } }] as Array<Record<string, any>> } } },
    } }] } }] })
    const record = { id: 'datakit', name: 'datakit', config: { nodes: [{ name: 'CALL', type: 'call', url: 'https://example.com' }] } }
    const screen = await renderComponent(PluginConfigCardView, { props: { config: { app: 'konnect' }, schema, record } })

    // Compare stable instance IDs: component proxies are not reliable identities
    const canvas = () => findCanvasUid(screen)
    await expect.element(screen.getByCss('.dk-flow-node .name').filter({ hasText: 'CALL' })).toBeInTheDocument()
    let instance = canvas()
    // In-place capability change on the same schema object
    schema.fields[0].config.fields[0].nodes.elements.subschema_definitions.call.fields.push({ continue_on_error: { type: 'boolean' } })
    await expect.poll(() => canvas()).not.toBe(instance)
    instance = canvas()
    // Equivalent schema object
    await screen.rerender({ schema: JSON.parse(JSON.stringify(schema)) })
    await expect.element(screen.getByCss('.dk-flow-node .name').filter({ hasText: 'CALL' })).toBeInTheDocument()
    expect(canvas()).toBe(instance)
  })
})
