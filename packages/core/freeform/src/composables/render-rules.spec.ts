import { describe, it, expect } from 'vitest'
import { createApp, nextTick, reactive, ref } from 'vue'
import { createRenderRuleRegistry, meetsDependency, renderRuleExactMatch } from './render-rules'
import * as utils from '../utils'
import type { RenderRules } from '../types'

describe('meetsDependency', () => {
  describe('primitive / deep equality', () => {
    it('matches equal primitives', () => {
      expect(meetsDependency('a', 'a')).toBe(true)
      expect(meetsDependency(1, 1)).toBe(true)
      expect(meetsDependency(true, true)).toBe(true)
    })

    it('rejects unequal primitives', () => {
      expect(meetsDependency('a', 'b')).toBe(false)
      expect(meetsDependency(1, 2)).toBe(false)
    })

    it('treats null/undefined via deep equality', () => {
      expect(meetsDependency(null, null)).toBe(true)
      expect(meetsDependency(undefined, null)).toBe(false)
      expect(meetsDependency(null, 'x')).toBe(false)
    })

    it('deeply compares plain objects', () => {
      expect(meetsDependency({ type: 'redis' }, { type: 'redis' })).toBe(true)
      expect(meetsDependency({ type: 'redis' }, { type: 'local' })).toBe(false)
    })
  })

  describe('array = any-of', () => {
    it('matches when the value equals any element', () => {
      expect(meetsDependency('a', ['a', 'b'])).toBe(true)
      expect(meetsDependency('b', ['a', 'b'])).toBe(true)
    })

    it('rejects when the value matches no element', () => {
      expect(meetsDependency('c', ['a', 'b'])).toBe(false)
    })
  })

  describe('renderRuleExactMatch = exact deep equality', () => {
    it('matches when the array equals exactly', () => {
      expect(meetsDependency(['x', 'y'], renderRuleExactMatch(['x', 'y']))).toBe(true)
    })

    it('rejects a partial array match', () => {
      expect(meetsDependency(['x'], renderRuleExactMatch(['x', 'y']))).toBe(false)
    })

    it('does not treat a plain element as an any-of match', () => {
      // 'x' is an element of ['x','y'] but must NOT satisfy an exact-match wrapper
      expect(meetsDependency('x', renderRuleExactMatch(['x', 'y']))).toBe(false)
    })
  })
})

describe('createRenderRuleRegistry', () => {
  const mountRegistrant = (
    registry: ReturnType<typeof createRenderRuleRegistry>,
    options: Parameters<ReturnType<typeof createRenderRuleRegistry>['useCurrentRules']>[0],
  ) => {
    const app = createApp({
      setup() {
        registry.useCurrentRules(options)
        return () => null
      },
    })
    app.mount(document.createElement('div'))
    return app
  }

  describe('chained dependencies', () => {
    it('hides a field whose dependency is itself hidden, even if the stale dependency value satisfies the rule', () => {
      const data: Record<string, any> = reactive({ c: 'off', b: 'x', a: 'y' })
      const registry = createRenderRuleRegistry(() => ({}), () => data)
      const app = mountRegistrant(registry, {
        fieldPath: utils.rootSymbol,
        rules: {
          dependencies: {
            a: ['b', 'x'], // a visible when b === 'x'
            b: ['c', 'on'], // b visible when c === 'on'
          },
        },
      })

      // c is 'off' -> b hidden; b's stale value 'x' must not keep a visible
      expect(registry.isFieldHidden('b')).toBe(true)
      expect(registry.isFieldHidden('a')).toBe(true)

      data.c = 'on'
      expect(registry.isFieldHidden('b')).toBe(false)
      expect(registry.isFieldHidden('a')).toBe(false)

      data.b = 'z'
      expect(registry.isFieldHidden('a')).toBe(true)

      app.unmount()
    })
  })

  describe('registrants at the same path', () => {
    it('keeps rules registered by another instance when one unmounts', async () => {
      const registry = createRenderRuleRegistry(() => ({}), () => ({}))
      const rules1 = { dependencies: { b: ['a', 'x'] } } as RenderRules
      const rules2 = { dependencies: { d: ['c', 'y'] } } as RenderRules

      const app1 = mountRegistrant(registry, { fieldPath: utils.rootSymbol, rules: rules1 })
      const app2 = mountRegistrant(registry, { fieldPath: utils.rootSymbol, rules: rules2 })

      // both instances' rules are in effect (neither overwrote the other)
      expect(registry.isFieldHidden('b')).toBe(true)
      expect(registry.isFieldHidden('d')).toBe(true)

      app2.unmount()
      await nextTick()
      expect(registry.isFieldHidden('b')).toBe(true)
      expect(registry.isFieldHidden('d')).toBe(false)

      app1.unmount()
      await nextTick()
      expect(registry.isFieldHidden('b')).toBe(false)
    })

    it('does not delete the other instance rules when one instance drops its rules', async () => {
      const registry = createRenderRuleRegistry(() => ({}), () => ({}))
      const rules2 = ref<RenderRules | undefined>({ dependencies: { d: ['c', 'y'] } })

      const app1 = mountRegistrant(registry, { fieldPath: utils.rootSymbol, rules: { dependencies: { b: ['a', 'x'] } } })
      const app2 = mountRegistrant(registry, { fieldPath: utils.rootSymbol, rules: rules2 })

      rules2.value = undefined
      await nextTick()
      expect(registry.isFieldHidden('b')).toBe(true)
      expect(registry.isFieldHidden('d')).toBe(false)

      app1.unmount()
      app2.unmount()
    })
  })
})
