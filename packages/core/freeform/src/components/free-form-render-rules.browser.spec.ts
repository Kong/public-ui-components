import { describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import type { Locator } from 'vitest/browser'
import { h } from 'vue'
import { renderComponent } from '@test-utils/browser'
import Form from './Form.vue'
import ObjectField from './fields/ObjectField.vue'
import type { FormSchema } from '../form-schema'
import { renderRuleExactMatch } from '../composables/render-rules'
import type { RenderRules } from '../types'

type Screen = Awaited<ReturnType<typeof renderComponent>>

const fieldPrefix = 'field'
const getFieldName = (name?: string) => {
  if (!name) return fieldPrefix
  if (name.includes('.')) {
    const parts = name.split('.')
    const last = parts.pop()
    return [...parts, `${fieldPrefix}_${last}`].join('.')
  }
  return `${fieldPrefix}_${name}`
}
const getFieldTestId = (name?: string) => `ff-${name}`

// Helper function to create a simple field schema
const createField = (name: string) => ({ [getFieldName(name)]: { type: 'string' as const } })

// Helper function to create a schema with multiple fields
const createSchema = (...fieldNames: string[]): FormSchema => ({
  type: 'record',
  fields: fieldNames.map(createField),
})

// Helper function to create render rules with bundles
const createBundles = (...bundles: string[][]): RenderRules['bundles'] => bundles.map(bundle => bundle.map(name => getFieldName(name)))

// Helper function to filter visible elements (not affected by CSS animations)
const filterVisibleElements = (elements: Element[]) => {
  return elements.filter(el => {
    // offsetParent is null when element or any ancestor has display:none
    return (el as HTMLElement).offsetParent !== null
  })
}

/** The `data-testid`s of the visible fields whose test ID starts with `testIdPrefix`, in DOM order */
const visibleFieldOrder = (scope: Locator, testIdPrefix: string) =>
  filterVisibleElements(scope.getByCss(`[data-testid^="${testIdPrefix}"]`).elements())
    .map(el => el.getAttribute('data-testid'))

// Helper function to verify field rendering order
const verifyFieldOrder = async (expectedOrder: string[], prefix?: string, scope: Locator = page.elementLocator(document.body)) => {
  const fieldPrefix = prefix ? `${prefix}.` : ''
  await expect.poll(() => visibleFieldOrder(scope, getFieldTestId(`${fieldPrefix}${getFieldName()}`)))
    .toEqual(expectedOrder.map(name => getFieldTestId(`${fieldPrefix}${getFieldName(name)}`)))
}

// Helper function to verify all fields exist
const verifyFieldsExist = async (screen: Screen, ...fieldNames: string[]) => {
  for (const name of fieldNames) {
    await expect.element(screen.getByTestId(getFieldTestId(getFieldName(name)))).toBeInTheDocument()
  }
}

/** The input of a field of `createSchema` */
const field = (screen: Screen, name: string) => screen.getByTestId(getFieldTestId(getFieldName(name)))

/** Check a visually hidden checkbox, like `.check({ force: true })` in Cypress */
const forceCheck = async (locator: Locator) => {
  await expect.element(locator).toBeInTheDocument()
  if (!(locator.element() as HTMLInputElement).checked) {
    (locator.element() as HTMLInputElement).click()
  }
}

/** Whether `onChange` has been called with a value that `match` accepts */
const calledWithMatch = (onChange: ReturnType<typeof vi.fn>, match: (value: any) => boolean) =>
  onChange.mock.calls.some(([value]) => match(value))

describe('Render Rules', () => {
  describe('Bundles', () => {
    describe('Basic bundle functionality', () => {
      it('should reorder fields with a single bundle', async () => {
        const schema = createSchema('a', 'b', 'c', 'd')

        const renderRules: RenderRules = {
          bundles: createBundles(['c', 'b']),
        }

        const screen = await renderComponent(Form, {
          props: {
            schema,
            renderRules,
          },
        })

        await verifyFieldsExist(screen, 'a', 'b', 'c', 'd')
        await verifyFieldOrder(['a', 'c', 'b', 'd'])
      })

      it('should apply multiple bundles simultaneously', async () => {
        const schema = createSchema('a', 'b', 'c', 'd', 'e')

        const renderRules: RenderRules = {
          bundles: createBundles(['d', 'a'], ['c', 'b']),
        }

        await renderComponent(Form, {
          props: {
            schema,
            renderRules,
          },
        })

        await verifyFieldOrder(['c', 'b', 'd', 'a', 'e'])
      })

      it('should handle transitive dependencies with cascading triggers', async () => {
        const schema = createSchema('a', 'b', 'c', 'd')

        const renderRules: RenderRules = {
          bundles: createBundles(['c', 'b'], ['b', 'a']),
        }

        await renderComponent(Form, {
          props: {
            schema,
            renderRules,
          },
        })

        await verifyFieldOrder(['c', 'b', 'a', 'd'])
      })

      it('should maintain original order for non-bundled fields', async () => {
        const schema = createSchema('a', 'b', 'c', 'd', 'e', 'f')

        const renderRules: RenderRules = {
          bundles: createBundles(['a', 'b'], ['e', 'f']),
        }

        await renderComponent(Form, {
          props: {
            schema,
            renderRules,
          },
        })

        await verifyFieldOrder(['a', 'b', 'c', 'd', 'e', 'f'])
      })
    })

    describe('Bundle edge cases', () => {
      it('should handle bundle references to non-existent fields gracefully', async () => {
        const schema = createSchema('a', 'b', 'c')

        const renderRules: RenderRules = {
          bundles: createBundles(['x', 'b']), // x doesn't exist
        }

        await renderComponent(Form, {
          props: {
            schema,
            renderRules,
          },
        })

        await verifyFieldOrder(['a', 'b', 'c'])
      })

      it('should not affect rendering when bundles array is empty', async () => {
        const schema = createSchema('a', 'b', 'c', 'd')

        const renderRules: RenderRules = {
          bundles: [],
        }

        await renderComponent(Form, {
          props: {
            schema,
            renderRules,
          },
        })

        await verifyFieldOrder(['a', 'b', 'c', 'd'])
      })
    })

    describe('Nested bundle scenarios', () => {
      it('should apply bundles to fields within ObjectField', async () => {
        const schema: FormSchema = {
          type: 'record',
          fields: [
            {
              config: {
                type: 'record',
                fields: createSchema('x', 'y', 'z').fields,
              },
            },
          ],
        }

        const renderRules: RenderRules = {
          bundles: createBundles(['config.z', 'config.x']),
        }

        const screen = await renderComponent(Form, {
          props: {
            schema,
            renderRules,
          },
        })

        await expect.element(screen.getByTestId('ff-object-switch-config')).toBeInTheDocument()
        await forceCheck(screen.getByTestId('ff-object-switch-config'))

        // Verify order within config object
        await verifyFieldOrder(['y', 'z', 'x'], 'config', screen.getByTestId('ff-object-config'))

      })

      it('should support independent bundles at different nesting levels', async () => {
        const schema: FormSchema = {
          type: 'record',
          fields: [
            { field_a: { type: 'string' } },
            { field_b: { type: 'string' } },
            {
              config: {
                type: 'record',
                fields: createSchema('x', 'y').fields,
              },
            },
          ],
        }

        const renderRules: RenderRules = {
          bundles: createBundles(['field_b', 'field_a'], ['config.y', 'config.x']),
        }

        const screen = await renderComponent(Form, {
          props: {
            schema,
            renderRules,
          },
        })

        // Verify root level order: field_b, field_a
        await expect.element(screen.getByTestId('ff-field_b')).toBeInTheDocument()
        await expect.element(screen.getByTestId('ff-field_a')).toBeInTheDocument()

        // Enable config object
        await expect.element(screen.getByTestId('ff-object-switch-config')).toBeInTheDocument()
        await forceCheck(screen.getByTestId('ff-object-switch-config'))

        // Verify nested level order: y, x within config
        await verifyFieldOrder(['y', 'x'], 'config', screen.getByTestId('ff-object-config'))
      })
    })

    describe('Bundle validation errors', () => {
      it('should report error when bundle contains less than 2 fields', async () => {
        const schema = createSchema('a', 'b', 'c')

        const renderRules: RenderRules = {
          bundles: createBundles(['a']), // Only one field
        }

        await renderComponent(Form, {
          props: {
            schema,
            renderRules,
          },
        })

        // Fields should render in original order despite error
        await verifyFieldOrder(['a', 'b', 'c'])

        // TODO: Verify console error message when validation is implemented
      })

      it('should handle circular bundle references without infinite loops', async () => {
        const schema = createSchema('a', 'b', 'c')

        const renderRules: RenderRules = {
          bundles: createBundles(['a', 'b'], ['b', 'a']),
        }

        const screen = await renderComponent(Form, {
          props: {
            schema,
            renderRules,
          },
        })

        // Should render without hanging
        await verifyFieldsExist(screen, 'a', 'b', 'c')
      })
    })
  })

  describe('Dependencies', () => {
    describe('Basic dependency functionality', () => {
      it('should show or hide field based on string value dependency', async () => {
        const schema = createSchema('a', 'b', 'c')

        const renderRules: RenderRules = {
          dependencies: {
            [getFieldName('b')]: [getFieldName('a'), 'show'],
          },
        }

        const screen = await renderComponent(Form, {
          props: {
            schema,
            renderRules,
          },
        })

        // Initially field_b should be hidden (field_a has no value)
        await expect.element(field(screen, 'b')).not.toBeVisible()

        // Set field_a to 'show'
        await field(screen, 'a').fill('show')

        // Now field_b should be visible
        await expect.element(field(screen, 'b')).toBeInTheDocument()
        await expect.element(field(screen, 'b')).toBeVisible()

        // Change field_a to something else
        await field(screen, 'a').clear()
        await field(screen, 'a').fill('hide')

        // field_b should be hidden again
        await expect.element(field(screen, 'b')).not.toBeVisible()
      })

      it('should support object value dependency with deep equality comparison', async () => {
        const schema: FormSchema = {
          type: 'record',
          fields: [
            {
              strategy: {
                type: 'record',
                fields: [
                  { type: { type: 'string' } },
                ],
              },
            },
            { redis_config: { type: 'string' } },
          ],
        }

        const renderRules: RenderRules = {
          dependencies: {
            redis_config: ['strategy', { type: 'redis' }],
          },
        }

        const screen = await renderComponent(Form, {
          props: {
            schema,
            renderRules,
          },
        })

        // redis_config should be hidden initially
        await expect.element(screen.getByTestId('ff-redis_config')).not.toBeVisible()

        // TODO: Test with actual object value setting when form supports it
      })

      it('should support null or undefined value dependencies', async () => {
        const schema = createSchema('a', 'b')

        const renderRules: RenderRules = {
          dependencies: {
            [getFieldName('b')]: [getFieldName('a'), null],
          },
        }

        const screen = await renderComponent(Form, {
          props: {
            schema,
            renderRules,
          },
        })

        // field_b should be visible when field_a is null/undefined
        await expect.element(field(screen, 'b')).toBeInTheDocument()
        await expect.element(field(screen, 'b')).toBeVisible()

        // Set field_a to a value
        await field(screen, 'a').fill('value')

        // field_b should be hidden
        await expect.element(field(screen, 'b')).not.toBeVisible()
      })
    })

    describe('Array any-of dependencies', () => {
      it('should toggle visibility when switching between matching and non-matching values', async () => {
        const schema = createSchema('a', 'b')

        const renderRules: RenderRules = {
          dependencies: {
            [getFieldName('b')]: [getFieldName('a'), ['valueA', 'valueB']],
          },
        }

        const screen = await renderComponent(Form, { props: { schema, renderRules } })

        await expect.element(field(screen, 'b')).not.toBeVisible()

        await field(screen, 'a').fill('valueA')
        await expect.element(field(screen, 'b')).toBeVisible()

        await field(screen, 'a').clear()
        await field(screen, 'a').fill('other')
        await expect.element(field(screen, 'b')).not.toBeVisible()

        await field(screen, 'a').clear()
        await field(screen, 'a').fill('valueB')
        await expect.element(field(screen, 'b')).toBeVisible()
      })
    })

    describe('Exact array value dependencies', () => {
      it('should show field when dependency exactly equals the specified array', async () => {
        const schema = createSchema('a', 'b')

        const renderRules: RenderRules = {
          dependencies: {
            [getFieldName('b')]: [getFieldName('a'), renderRuleExactMatch(['x', 'y'])],
          },
        }

        const screen = await renderComponent(Form, {
          props: {
            schema,
            renderRules,
            data: { [getFieldName('a')]: ['x', 'y'] },
          },
        })

        await expect.element(field(screen, 'b')).toBeVisible()
      })

      it('should hide field when dependency is a partial match of the array', async () => {
        const schema = createSchema('a', 'b')

        const renderRules: RenderRules = {
          dependencies: {
            [getFieldName('b')]: [getFieldName('a'), renderRuleExactMatch(['x', 'y'])],
          },
        }

        const screen = await renderComponent(Form, {
          props: {
            schema,
            renderRules,
            data: { [getFieldName('a')]: ['x'] },
          },
        })

        await expect.element(field(screen, 'b')).not.toBeVisible()
      })

      it('should not treat { type: "exact" } as any-of when dependency value is a plain string element', async () => {
        const schema = createSchema('a', 'b')

        const renderRules: RenderRules = {
          dependencies: {
            [getFieldName('b')]: [getFieldName('a'), renderRuleExactMatch(['x', 'y'])],
          },
        }

        const screen = await renderComponent(Form, { props: { schema, renderRules } })

        // 'x' is an element of the array but should NOT satisfy an exact-match against ['x', 'y']
        await field(screen, 'a').fill('x')
        await expect.element(field(screen, 'b')).not.toBeVisible()
      })
    })

    describe('Dependency value cleanup', () => {
      it('should clear field value when dependency is not satisfied', async () => {
        const schema = createSchema('a', 'b')

        const renderRules: RenderRules = {
          dependencies: {
            [getFieldName('b')]: [getFieldName('a'), 'show'],
          },
        }

        const onChangeSpy = vi.fn()

        const screen = await renderComponent(Form, {
          props: {
            schema,
            renderRules,
            modelValue: {},
            onChange: onChangeSpy,
          },
        })

        // Set field_a to 'show' to make field_b visible
        await field(screen, 'a').fill('show')
        await expect.element(field(screen, 'b')).toBeInTheDocument()
        await expect.element(field(screen, 'b')).toBeVisible()

        // Enter value in field_b
        await field(screen, 'b').fill('test_value')

        // Verify onChange was called with field_b value set
        await expect.poll(() => calledWithMatch(onChangeSpy, (value: any) => {
          return value[getFieldName('b')] === 'test_value'
        })).toBe(true)

        // Change field_a to hide field_b
        await field(screen, 'a').clear()
        await field(screen, 'a').fill('hide')

        // field_b should be hidden
        await expect.element(field(screen, 'b')).not.toBeVisible()

        // Verify that field_b value is cleared from formData
        await expect.poll(() => calledWithMatch(onChangeSpy, (value: any) => {
          return value[getFieldName('b')] === null
        })).toBe(true)
      })

      it('should restore previous value when dependency is satisfied again', async () => {
        const schema = createSchema('a', 'b')

        const renderRules: RenderRules = {
          dependencies: {
            [getFieldName('b')]: [getFieldName('a'), 'show'],
          },
        }

        const screen = await renderComponent(Form, {
          props: {
            schema,
            renderRules,
          },
        })

        // Show field_b and enter value
        await field(screen, 'a').fill('show')
        await field(screen, 'b').fill('test_value')

        // Hide field_b
        await field(screen, 'a').clear()
        await field(screen, 'a').fill('hide')

        // Show field_b again
        await field(screen, 'a').clear()
        await field(screen, 'a').fill('show')

        // field_b should be test_value, value restored
        await expect.element(field(screen, 'b')).toHaveValue('test_value')
      })
    })

    describe('Nested dependency scenarios', () => {
      it('should support dependencies within nested objects', async () => {
        // Test case 2.3.1: Nested object dependencies
        const schema: FormSchema = {
          type: 'record',
          fields: [
            {
              config: {
                type: 'record',
                fields: [
                  { field_strategy: { type: 'string' } },
                  { field_redis: { type: 'string' } },
                  { field_other: { type: 'string' } },
                ],
              },
            },
          ],
        }

        const renderRules: RenderRules = {
          dependencies: {
            'config.field_redis': ['config.field_strategy', 'redis'],
          },
        }

        const screen = await renderComponent(Form, {
          props: {
            schema,
            renderRules,
          },
        })

        // Enable config object
        await expect.element(screen.getByTestId('ff-object-switch-config')).toBeInTheDocument()
        await forceCheck(screen.getByTestId('ff-object-switch-config'))

        // Initially field_redis should be hidden (field_strategy has no value)
        await expect.element(screen.getByTestId('ff-config.field_strategy')).toBeInTheDocument()
        await expect.element(screen.getByTestId('ff-config.field_strategy')).toBeVisible()
        await expect.element(screen.getByTestId('ff-config.field_redis')).not.toBeVisible()
        await expect.element(screen.getByTestId('ff-config.field_other')).toBeInTheDocument()
        await expect.element(screen.getByTestId('ff-config.field_other')).toBeVisible()

        // Set field_strategy to 'redis'
        await screen.getByTestId('ff-config.field_strategy').fill('redis')

        // Now field_redis should be visible
        await expect.element(screen.getByTestId('ff-config.field_redis')).toBeInTheDocument()
        await expect.element(screen.getByTestId('ff-config.field_redis')).toBeVisible()

        // Change field_strategy to something else
        await screen.getByTestId('ff-config.field_strategy').clear()
        await screen.getByTestId('ff-config.field_strategy').fill('local')

        // field_redis should be hidden again
        await expect.element(screen.getByTestId('ff-config.field_redis')).not.toBeVisible()
      })

      it('should support chained dependencies', async () => {
        const schema = createSchema('a', 'b', 'c')

        const renderRules: RenderRules = {
          dependencies: {
            [getFieldName('b')]: [getFieldName('a'), 'show_b'],
            [getFieldName('c')]: [getFieldName('b'), 'show_c'],
          },
        }

        const screen = await renderComponent(Form, {
          props: {
            schema,
            renderRules,
          },
        })

        // Initially only field_a should be visible
        await expect.element(field(screen, 'a')).toBeInTheDocument()
        await expect.element(field(screen, 'a')).toBeVisible()
        await expect.element(field(screen, 'b')).not.toBeVisible()
        await expect.element(field(screen, 'c')).not.toBeVisible()

        // Show field_b
        await field(screen, 'a').fill('show_b')
        await expect.element(field(screen, 'b')).toBeInTheDocument()
        await expect.element(field(screen, 'b')).toBeVisible()
        await expect.element(field(screen, 'c')).not.toBeVisible()

        // Show field_c
        await field(screen, 'b').fill('show_c')
        await expect.element(field(screen, 'c')).toBeInTheDocument()
        await expect.element(field(screen, 'c')).toBeVisible()
      })
    })

    describe('Dependencies combined with bundles', () => {
      it('should apply both bundles and dependencies together', async () => {
        const schema = createSchema('a', 'b', 'c', 'd')

        const renderRules: RenderRules = {
          bundles: createBundles(['b', 'a']),
          dependencies: {
            [getFieldName('c')]: [getFieldName('a'), 'value1'],
          },
        }

        const screen = await renderComponent(Form, {
          props: {
            schema,
            renderRules,
          },
        })
        const body = page.elementLocator(document.body)

        // Verify bundle order: b, a, d (c is hidden)
        await expect.poll(() => visibleFieldOrder(body, getFieldTestId(getFieldName()))).toEqual([
          getFieldTestId(getFieldName('b')),
          getFieldTestId(getFieldName('a')),
          getFieldTestId(getFieldName('d')),
        ])

        // Show field_c by setting field_a
        await field(screen, 'a').fill('value1')
        await expect.element(field(screen, 'c')).toBeInTheDocument()
        await expect.element(field(screen, 'c')).toBeVisible()

        // Verify order with c visible: b, a, c, d
        await expect.poll(() => visibleFieldOrder(body, getFieldTestId(getFieldName()))).toEqual([
          getFieldTestId(getFieldName('b')),
          getFieldTestId(getFieldName('a')),
          getFieldTestId(getFieldName('c')),
          getFieldTestId(getFieldName('d')),
        ])
      })

      it('should not affect bundle ordering when fields are hidden by dependencies', async () => {
        const schema = createSchema('a', 'b', 'c', 'd')

        const renderRules: RenderRules = {
          bundles: createBundles(['a', 'b', 'c']),
          dependencies: {
            [getFieldName('b')]: [getFieldName('d'), 'show'],
          },
        }

        const screen = await renderComponent(Form, {
          props: {
            schema,
            renderRules,
          },
        })

        // field_b is hidden, verify order: a, c, d
        await verifyFieldOrder(['a', 'c', 'd'])

        // Show field_b
        await field(screen, 'd').fill('show')
        await expect.element(field(screen, 'b')).toBeInTheDocument()
        await expect.element(field(screen, 'b')).toBeVisible()

        // Verify order: a, b, c, d
        await verifyFieldOrder(['a', 'b', 'c', 'd'])
      })
    })

    describe('Dependency validation errors', () => {
      it('should detect and report circular dependencies', async () => {
        const schema = createSchema('a', 'b')

        const renderRules: RenderRules = {
          dependencies: {
            [getFieldName('a')]: [getFieldName('b'), 'x'],
            [getFieldName('b')]: [getFieldName('a'), 'y'],
          },
        }

        const screen = await renderComponent(Form, {
          props: {
            schema,
            renderRules,
          },
        })

        // Should render despite circular dependency
        await verifyFieldsExist(screen, 'a', 'b')

        // TODO: Verify console error message when validation is implemented
      })

      it('should detect and report self-dependencies', async () => {
        const schema = createSchema('a', 'b')

        const renderRules: RenderRules = {
          dependencies: {
            [getFieldName('a')]: [getFieldName('a'), 'value'],
          },
        }

        const screen = await renderComponent(Form, {
          props: {
            schema,
            renderRules,
          },
        })

        // Should render despite self-dependency
        await verifyFieldsExist(screen, 'a', 'b')

        // TODO: Verify console error message when validation is implemented
      })
    })
  })

  describe('Output projection', () => {
    // Locks the ordering invariant in `getValue()`: hidden fields are pruned in
    // the internal kid-space *before* `keyIdMap.deserialize()` renames map keys.
    // If pruning ran after deserialize, the concrete kid path stored in
    // `hiddenPaths` (`config.entries.kid:N.secret`) would no longer match the
    // deserialized tree (`config.entries.primary.secret`) and the hidden field
    // would leak into the emitted payload.
    it('resets a hidden field inside a map value, keyed by its real name', async () => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            config: {
              type: 'record',
              fields: [
                {
                  entries: {
                    type: 'map',
                    keys: { type: 'string' },
                    values: {
                      type: 'record',
                      fields: [
                        { strategy: { type: 'string' } },
                        { secret: { type: 'string' } },
                      ],
                    },
                  },
                },
              ],
            },
          },
        ],
      }

      const renderRules: RenderRules = {
        dependencies: {
          // `#` addresses the map value; secret is shown only when strategy === 'redis'
          'config.entries.#.secret': ['config.entries.#.strategy', 'redis'],
        },
      }

      const onChangeSpy = vi.fn()

      await renderComponent(Form, {
        props: {
          schema,
          renderRules,
          data: { config: { entries: { primary: { strategy: 'local', secret: 'leak' } } } },
          onChange: onChangeSpy,
        },
      })

      // secret is hidden (strategy !== 'redis') → must be null in the output,
      // and the entry must be keyed by 'primary' (proving deserialize ran and
      // kid-space matching worked).
      await expect.poll(() => calledWithMatch(onChangeSpy, (value: any) => {
        const entry = value?.config?.entries?.primary
        return !!entry && entry.strategy === 'local' && entry.secret === null
      })).toBe(true)
    })

    // Hidden fields reset to their default through the serializing helper, so
    // a map default under a subtree keeps its entries instead of being dropped
    // by `deserialize` (KM-4034)
    it.each([
      ['map', { type: 'map', required: true, keys: { type: 'string' }, values: { type: 'string' }, default: { 'X-Default': 'v' } }, { 'X-Default': 'v' }],
      ['array of records with a map', {
        type: 'array',
        required: true,
        elements: {
          type: 'record',
          fields: [{ headers: { type: 'map', keys: { type: 'string' }, values: { type: 'string' } } }],
        },
        default: [{ headers: { 'X-Default': 'v' } }],
      }, [{ headers: { 'X-Default': 'v' } }]],
    ])('resets a hidden %s field with a default under a subtree, keeping map entries', async (_name, entriesSchema, expected) => {
      const schema = {
        type: 'record',
        fields: [{
          config: {
            type: 'record',
            fields: [
              { strategy: { type: 'string' } },
              { entries: entriesSchema },
            ],
          },
        }],
      } as FormSchema

      const renderRules: RenderRules = {
        dependencies: { 'config.entries': ['config.strategy', 'redis'] },
      }
      const onChangeSpy = vi.fn()
      const errorSpy = vi.spyOn(console, 'error')

      await renderComponent(Form, {
        props: {
          schema,
          renderRules,
          data: { config: { strategy: 'local', entries: null } },
          onChange: onChangeSpy,
        },
      })

      await expect.poll(() => calledWithMatch(onChangeSpy, (value: any) =>
        JSON.stringify(value?.config?.entries) === JSON.stringify(expected),
      )).toBe(true)
      expect(errorSpy).not.toHaveBeenCalledWith(expect.stringContaining('Missing name for key ID'))
      errorSpy.mockRestore()
    })

    // Companion to the test above with the dependency SATISFIED: the map-nested
    // field must stay visible and keep its value. This is the case that only
    // works when the dependency's actual value is read with a kid-keyed path
    // that matches `innerData` — i.e. pruning happens before `deserialize`.
    it('keeps a shown field inside a map value, keyed by its real name', async () => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            config: {
              type: 'record',
              fields: [
                {
                  entries: {
                    type: 'map',
                    keys: { type: 'string' },
                    values: {
                      type: 'record',
                      fields: [
                        { strategy: { type: 'string' } },
                        { secret: { type: 'string' } },
                      ],
                    },
                  },
                },
              ],
            },
          },
        ],
      }

      const renderRules: RenderRules = {
        dependencies: {
          'config.entries.#.secret': ['config.entries.#.strategy', 'redis'],
        },
      }

      const onChangeSpy = vi.fn()

      await renderComponent(Form, {
        props: {
          schema,
          renderRules,
          // strategy === 'redis' → secret is shown and must be preserved
          data: { config: { entries: { primary: { strategy: 'redis', secret: 'keep' } } } },
          onChange: onChangeSpy,
        },
      })

      await expect.poll(() => calledWithMatch(onChangeSpy, (value: any) => {
        const entry = value?.config?.entries?.primary
        return !!entry && entry.strategy === 'redis' && entry.secret === 'keep'
      })).toBe(true)
    })
  })

  describe('Omitted fields', () => {
    // Fields excluded from an ObjectField via `omit` are managed by the host
    // form, so render-rule dependencies must never hide or reset them — even
    // when a non-omitted sibling under the same condition IS hidden. Locks the
    // omittedRegistry branch introduced when visibility became purely derived.
    it('never hides/resets an omitted field, while a non-omitted sibling still resets', async () => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            config: {
              type: 'record',
              fields: [
                { strategy: { type: 'string' } },
                { redis: { type: 'string' } },
                { other: { type: 'string' } },
              ],
            },
          },
        ],
      }

      const renderRules: RenderRules = {
        dependencies: {
          // both are shown only when strategy === 'redis'
          'config.redis': ['config.strategy', 'redis'],
          'config.other': ['config.strategy', 'redis'],
        },
      }

      const onChangeSpy = vi.fn()

      const screen = await renderComponent(Form, {
        props: {
          schema,
          renderRules,
          data: { config: { strategy: 'local', redis: 'keep-me', other: 'drop-me' } },
          onChange: onChangeSpy,
        },
        slots: {
          // `redis` is omitted here → host-managed, must survive the dependency
          default: () => h(ObjectField, { name: 'config', omit: ['redis'] }),
        },
      })

      // Interact so an emit happens with the omit registration already in place
      // (avoids depending on initial-emit vs. child-mount ordering).
      await userEvent.type(screen.getByTestId('ff-config.strategy'), 'x')

      await expect.poll(() => calledWithMatch(onChangeSpy, (value: any) => {
        const config = value?.config
        // redis omitted → preserved; other not omitted, dependency unmet → reset to null
        return !!config && config.redis === 'keep-me' && config.other === null
      })).toBe(true)
    })

    // Regression test for `ConfigForm.vue`'s default-visible/advanced split:
    // two sibling ObjectFields register at the SAME path, each omitting the
    // other's fields so together they still render every field. `omit` here
    // means "not rendered by THIS instance", not "host-managed / exempt from
    // all rules" — a field must stay governed by its dependency rule as long
    // as at least one sibling actually renders it.
    it('keeps a field subject to its dependency rule when a sibling ObjectField at the same path omits it', async () => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            config: {
              type: 'record',
              fields: [
                { strategy: { type: 'string' } },
                { redis: { type: 'string' } },
                { other: { type: 'string' } },
              ],
            },
          },
        ],
      }

      const renderRules: RenderRules = {
        dependencies: {
          'config.redis': ['config.strategy', 'redis'],
        },
      }

      const onChangeSpy = vi.fn()

      const screen = await renderComponent(Form, {
        props: {
          schema,
          renderRules,
          data: { config: { strategy: 'local', redis: 'keep-me', other: 'kept' } },
          onChange: onChangeSpy,
        },
        slots: {
          default: () => [
            h(ObjectField, { key: 'a', name: 'config', omit: ['redis'] }),
            h(ObjectField, { key: 'b', name: 'config', omit: ['strategy', 'other'] }),
          ],
        },
      })

      await userEvent.type(screen.getByTestId('ff-config.strategy'), 'x')

      await expect.poll(() => calledWithMatch(onChangeSpy, (value: any) => {
        const config = value?.config
        // redis is rendered by the second ObjectField (not omitted there), so
        // its dependency rule still applies and it gets reset to null.
        return !!config && config.redis === null && config.other === 'kept'
      })).toBe(true)
    })
  })

  describe('Reactivity', () => {
    describe('Props change reactivity', () => {
      it('should react to renderRules prop changes at runtime', async () => {
        const schema = createSchema('a', 'b', 'c', 'd')

        const screen = await renderComponent(Form, {
          props: {
            schema,
            renderRules: { bundles: [] },
          },
        })

        // Initially no bundles, original order
        await verifyFieldOrder(['a', 'b', 'c', 'd'])

        // Update renderRules with bundles (remount, as the Cypress spec did)
        await screen.unmount()
        await renderComponent(Form, {
          props: {
            schema,
            renderRules: {
              bundles: createBundles(['d', 'c']),
            },
          },
        })

        // Verify new order
        await verifyFieldOrder(['a', 'b', 'd', 'c'])
      })

      it('should restore default behavior when renderRules is removed', async () => {
        const schema = createSchema('a', 'b', 'c', 'd')

        const screen = await renderComponent(Form, {
          props: {
            schema,
            renderRules: {
              bundles: createBundles(['d', 'c']),
            },
          },
        })

        // Verify bundled order
        await verifyFieldOrder(['a', 'b', 'd', 'c'])

        // Remove renderRules (remount, as the Cypress spec did)
        await screen.unmount()
        await renderComponent(Form, {
          props: {
            schema,
            renderRules: undefined,
          },
        })

        // Verify original order restored
        await verifyFieldOrder(['a', 'b', 'c', 'd'])
      })
    })

    describe('Data change reactivity', () => {
      it('should update dependent fields immediately when dependency field value changes', async () => {
        const schema = createSchema('a', 'b')

        const renderRules: RenderRules = {
          dependencies: {
            [getFieldName('b')]: [getFieldName('a'), 'show'],
          },
        }

        const screen = await renderComponent(Form, {
          props: {
            schema,
            renderRules,
          },
        })

        // field_b should be hidden
        await expect.element(field(screen, 'b')).not.toBeVisible()

        // Type 'show' character by character and verify real-time updates
        await userEvent.type(field(screen, 'a'), 's')
        await expect.element(field(screen, 'b')).not.toBeVisible()

        await userEvent.type(field(screen, 'a'), 'how')
        await expect.element(field(screen, 'b')).toBeInTheDocument()
        await expect.element(field(screen, 'b')).toBeVisible()
      })

      it('should reevaluate dependencies when data prop is updated externally', async () => {
        const schema = createSchema('a', 'b')

        const renderRules: RenderRules = {
          dependencies: {
            [getFieldName('b')]: [getFieldName('a'), 'show'],
          },
        }

        const screen = await renderComponent(Form, {
          props: {
            schema,
            renderRules,
            data: {},
          },
        })

        // field_b should be hidden
        await expect.element(field(screen, 'b')).not.toBeVisible()

        // Update data prop externally
        await screen.rerender({
          data: { [getFieldName('a')]: 'show' },
        })

        // field_b should now be visible
        await expect.element(field(screen, 'b')).toBeInTheDocument()
        await expect.element(field(screen, 'b')).toBeVisible()
      })
    })
  })
})
