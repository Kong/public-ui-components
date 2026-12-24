import { describe, it, expect } from 'vitest'
import { Comment, Fragment, defineComponent, h, Text } from 'vue'
import { coversFieldPath, findDeepest, isFieldComponent, markFieldComponent, scanRevealTree } from './reveal-tree'
import ObjectField from '../components/fields/ObjectField.vue'
import '../reveal-fields'
import * as freeform from '../index'

import type { FieldCover } from './reveal-tree'

const Stub = (name: string) => defineComponent({ name, setup: () => () => null })

/** A field component: renders the field its `name` names */
const TestField = Stub('TestField')
markFieldComponent(TestField, (props: { name?: string, omit?: string[] }) => props.name ? { path: props.name, exclude: props.omit } : undefined)

/** Renders a slot at a time, as tabs do */
const Tabs = Stub('Tabs')

/** Renders fields in its own template, which the scan can't see */
const Opaque = Stub('Opaque')

/** Each field as a short string, e.g. `tls -client_cert` */
function describeFields(covers: FieldCover[]): string[] {
  return covers.map(cover => cover.exclude ? `${cover.path} -${cover.exclude.join(',')}` : cover.path)
}

const scan = (vnodes: Parameters<typeof scanRevealTree>[0], base?: string) => describeFields(scanRevealTree(vnodes, base))

describe('scanRevealTree', () => {
  it('finds field components and leaves text and comments out', () => {
    expect(scan([
      h(TestField, { name: 'a' }),
      h(Text, 'text'),
      h(Comment, 'comment'),
      h(TestField, {}),
    ])).toEqual(['a'])
  })

  it('looks into elements and fragments', () => {
    expect(scan(h('div', [h(Fragment, [h(TestField, { name: 'a' })]), h('span', [h(TestField, { name: 'b' })])])))
      .toEqual(['a', 'b'])
  })

  it('resolves the names in a field\'s default slot against it, unless absolute', () => {
    expect(scan(h(TestField, { name: 'config' }, {
      default: () => [h(TestField, { name: 'redis' }), h(TestField, { name: '$.name' })],
      other: () => [h(TestField, { name: 'ignored' })],
    }))).toEqual(['config', 'config.redis', 'name'])
  })

  it('resolves names against a base path', () => {
    expect(scan([h(TestField, { name: 'redis' }), h(TestField, { name: '$.name' })], 'config')).toEqual(['config.redis', 'name'])
  })

  it('keeps what a field leaves out', () => {
    expect(scan(h(TestField, { name: 'tls', omit: ['client_cert'] }))).toEqual(['tls -client_cert'])
  })

  it('reads the built-in field components', () => {
    expect(scan(h(ObjectField, { name: 'tls', omit: ['verify'] }))).toEqual(['tls -verify'])
  })

  it('finds the fields in every slot of any other component, shown or not', () => {
    expect(scan(h(Tabs, null, {
      title: () => [h(TestField, { name: 'always' })],
      first: () => [h(TestField, { name: 'a' })],
      second: () => [h(Tabs, null, { inner: () => [h(TestField, { name: 'b' })] })],
    }))).toEqual(['always', 'a', 'b'])
  })

  it('doesn\'t see the fields a component renders in its own template', () => {
    expect(scan(h(TestField, { name: 'config' }, { default: () => [h(Opaque)] }))).toEqual(['config'])
  })

  it('skips a slot that throws without its slot props', () => {
    expect(scan(h(Tabs, null, {
      default: (props: { item: { name: string } }) => [h(TestField, { name: props.item.name })],
      footer: () => [h(TestField, { name: 'b' })],
    }))).toEqual(['b'])
  })
})

describe('coversFieldPath', () => {
  it('covers the field itself and everything below it', () => {
    expect(coversFieldPath({ path: 'tls' }, 'tls')).toBe(true)
    expect(coversFieldPath({ path: 'tls' }, 'tls.client_cert')).toBe(true)
    expect(coversFieldPath({ path: 'tls' }, 'tls_verify')).toBe(false)
    expect(coversFieldPath({ path: 'tls' }, 'config')).toBe(false)
  })

  it('leaves out the children it excludes', () => {
    const cover = { path: 'tls', exclude: ['client_cert'] }
    expect(coversFieldPath(cover, 'tls.client_cert')).toBe(false)
    expect(coversFieldPath(cover, 'tls.client_cert.pem')).toBe(false)
    expect(coversFieldPath(cover, 'tls.verify')).toBe(true)
  })
})

describe('findDeepest', () => {
  it('finds the deepest cover of a path', () => {
    const covers = [{ path: 'config' }, { path: 'config.redis', id: 1 }, { path: 'config.redis', id: 2 }, { path: 'other' }]
    expect(findDeepest(covers, 'config.redis.host')).toEqual({ path: 'config.redis', id: 1 })
    expect(findDeepest(covers, 'config.ttl')).toEqual({ path: 'config' })
    expect(findDeepest(covers, 'name')).toBeNull()
  })

  it('skips a cover that leaves the path out', () => {
    expect(findDeepest([{ path: 'config' }, { path: 'config.redis', exclude: ['host'] }], 'config.redis.host'))
      .toEqual({ path: 'config' })
  })
})

describe('the built-in field components', () => {
  // A field component the scan doesn't know is not found before it mounts, e.g. in an inactive tab
  const fieldComponents = Object.entries(freeform).filter(([name, value]) => name.endsWith('Field') && typeof value === 'object')

  it('finds them all', () => {
    expect(fieldComponents.length).toBeGreaterThanOrEqual(13)
  })

  it.each(fieldComponents)('marks %s as a field component', (_, component) => {
    expect(isFieldComponent(component)).toBe(true)
  })
})
