import { test, expect } from '@playwright/experimental-ct-vue'
import { createFiller } from './create-filler'
import type { FormSchema } from '../../form-schema'
import FormWrapper from './FormWrapper.vue'
import MultilineMapFormWrapper from './MultilineMapFormWrapper.vue'

test.describe('Filler - Playwright', () => {
  const basicSchema: FormSchema = {
    type: 'record',
    fields: [
      {
        name: {
          type: 'string',
          required: true,
        },
      },
      {
        enabled: {
          type: 'boolean',
          default: true,
        },
      },
      {
        port: {
          type: 'integer',
        },
      },
    ],
  }

  test('should fill string field', async ({ mount, page }) => {
    await mount(FormWrapper, { props: { schema: basicSchema } })

    const filler = createFiller(page, basicSchema)
    await filler.fillField('name', 'test-name')

    await expect(page.getByTestId('ff-name')).toHaveValue('test-name')
  })

  test('should fill boolean field', async ({ mount, page }) => {
    await mount(FormWrapper, { props: { schema: basicSchema } })

    const filler = createFiller(page, basicSchema)
    await filler.fillField('enabled', true)

    await expect(page.getByTestId('ff-enabled')).toBeChecked()
  })

  test('should fill number field', async ({ mount, page }) => {
    await mount(FormWrapper, { props: { schema: basicSchema } })

    const filler = createFiller(page, basicSchema)
    await filler.fillField('port', 8080)

    await expect(page.getByTestId('ff-port')).toHaveValue('8080')
  })

  test('should fill multiple fields using fill method', async ({ mount, page }) => {
    await mount(FormWrapper, { props: { schema: basicSchema } })

    const filler = createFiller(page, basicSchema)
    await filler.fill({
      name: 'my-service',
      enabled: true,
      port: 3000,
    })

    await expect(page.getByTestId('ff-name')).toHaveValue('my-service')
    await expect(page.getByTestId('ff-enabled')).toBeChecked()
    await expect(page.getByTestId('ff-port')).toHaveValue('3000')
  })

  test.describe('Complex fields', () => {
    test('should fill enum field (single select)', async ({ mount, page }) => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            policy: {
              type: 'string',
              one_of: ['redis', 'local', 'cluster'],
              default: 'local',
            },
          },
        ],
      }

      await mount(FormWrapper, { props: { schema } })

      const filler = createFiller(page, schema)
      await filler.fillField('policy', 'redis')

      await expect(page.getByTestId('ff-policy')).toHaveValue('redis')
    })

    test('should fill multi-enum field (set with one_of)', async ({ mount, page }) => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            protocols: {
              type: 'set',
              elements: {
                type: 'string',
                one_of: ['http', 'https', 'grpc', 'grpcs'],
              },
            },
          },
        ],
      }

      await mount(FormWrapper, { props: { schema } })

      const filler = createFiller(page, schema)
      await filler.fillField('protocols', ['http', 'grpc'])

      await expect(page.getByTestId('selection-badges-container')).toHaveText('httpgrpc')
    })

    test('should fill tag field (set without one_of)', async ({ mount, page }) => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            tags: {
              type: 'set',
              elements: {
                type: 'string',
              },
            },
          },
        ],
      }

      await mount(FormWrapper, { props: { schema } })

      const filler = createFiller(page, schema)
      await filler.fillField('tags', ['tag1', 'tag2'])

      await expect(page.getByTestId('ff-tags')).toHaveValue('tag1,tag2')
    })

    test('should fill array field with primitive elements', async ({ mount, page }) => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            hosts: {
              type: 'array',
              elements: {
                type: 'string',
              },
              default: ['a', 'b', 'c', 'd'],
            },
          },
        ],
      }

      await mount(FormWrapper, { props: { schema } })

      const filler = createFiller(page, schema)
      await filler.fillField('hosts', ['host1.com', 'host2.com'])

      await expect(page.getByTestId('ff-hosts.0')).toHaveValue('host1.com')
      await expect(page.getByTestId('ff-hosts.1')).toHaveValue('host2.com')
    })

    test('should fill record field (nested object)', async ({ mount, page }) => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            config: {
              type: 'record',
              fields: [
                {
                  host: {
                    type: 'string',
                  },
                },
                {
                  port: {
                    type: 'integer',
                  },
                },
              ],
            },
          },
        ],
      }

      await mount(FormWrapper, { props: { schema } })

      const filler = createFiller(page, schema)
      await filler.fillField('config', {
        host: 'localhost',
        port: 6379,
      })

      await expect(page.locator('[data-testid="ff-object-config"]')).toBeVisible()
      await expect(page.locator('[data-testid="ff-config.host"]')).toHaveValue('localhost')
      await expect(page.locator('[data-testid="ff-config.port"]')).toHaveValue('6379')
    })

    test('record: re-filling an already-enabled optional object does not collapse it', async ({ mount, page }) => {
      // Regression test: fillRecord used to unconditionally .click() the
      // switch-control, which toggles it off when the object was already
      // enabled (e.g. from a prior fill simulating create, then updating the
      // same form). That collapses the object's SlideTransition content via
      // v-if="expanded", detaching any child element the filler is about to
      // interact with - this is what broke KM's kafka-upstream edit-form test
      // (updating a nested `authentication` record that already had a value).
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            auth: {
              type: 'record',
              fields: [
                { username: { type: 'string' } },
                { password: { type: 'string' } },
              ],
            },
          },
        ],
      }

      await mount(FormWrapper, { props: { schema } })

      const filler = createFiller(page, schema)

      // First fill enables the switch from scratch (simulates create).
      await filler.fillField('auth', { username: 'alice', password: 'secret1' })
      await expect(page.locator('[data-testid="ff-object-switch-auth"]').locator('..').locator('[data-testid="switch-control"]')).toBeChecked()
      await expect(page.getByTestId('ff-auth.username')).toHaveValue('alice')

      // Second fill (simulates editing an existing record): the object is
      // already enabled and must stay that way, with children still reachable.
      await filler.fillField('auth', { username: 'bob', password: 'secret2' })
      await expect(page.locator('[data-testid="ff-object-switch-auth"]').locator('..').locator('[data-testid="switch-control"]')).toBeChecked()
      await expect(page.getByTestId('ff-auth.username')).toHaveValue('bob')
      await expect(page.getByTestId('ff-auth.password')).toHaveValue('secret2')
    })

    test('should fill map field (key-value pairs)', async ({ mount, page }) => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            headers: {
              type: 'map',
              keys: {
                type: 'string',
              },
              values: {
                type: 'string',
              },
            },
          },
        ],
      }

      await mount(FormWrapper, { props: { schema } })

      const filler = createFiller(page, schema)
      await filler.fillField('headers', {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer token',
      })

      await expect(page.locator('[data-testid="ff-map-key-headers.0"]')).toHaveValue('Content-Type')
      await expect(page.locator('[data-testid="ff-map-container-headers.0"] [data-testid^="ff-headers.kid:"]')).toHaveValue('application/json')
      await expect(page.locator('[data-testid="ff-map-key-headers.1"]')).toHaveValue('Authorization')
      await expect(page.locator('[data-testid="ff-map-container-headers.1"] [data-testid^="ff-headers.kid:"]')).toHaveValue('Bearer token')
    })

    test('should fill map field with enum keys', async ({ mount, page }) => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            selection: {
              type: 'map',
              keys: { type: 'string', one_of: ['user', 'assistant', 'system'] },
              values: { type: 'string' },
            },
          },
        ],
      }

      await mount(FormWrapper, { props: { schema } })

      const filler = createFiller(page, schema)
      await filler.fillField('selection', {
        system: 'foo',
        user: 'bar',
      })

      await expect(page.locator('[data-testid="ff-map-key-selection.0"]')).toHaveValue('system')
      await expect(page.locator('[data-testid="ff-map-container-selection.0"] [data-testid^="ff-selection.kid:"]')).toHaveValue('foo')
      await expect(page.locator('[data-testid="ff-map-key-selection.1"]')).toHaveValue('user')
      await expect(page.locator('[data-testid="ff-map-container-selection.1"] [data-testid^="ff-selection.kid:"]')).toHaveValue('bar')
    })

    test('should reject an enum map key that is not an option', async ({ mount, page }) => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            selection: {
              type: 'map',
              keys: { type: 'string', one_of: ['user', 'assistant', 'system'] },
              values: { type: 'string' },
            },
          },
        ],
      }

      await mount(FormWrapper, { props: { schema } })

      const filler = createFiller(page, schema)
      await expect(filler.fillField('selection', { legacy: 'c' }))
        .rejects.toThrow('Map key "legacy" is not an option of "selection"')
    })

    test('should clear existing map entries before refilling', async ({ mount, page }) => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            headers: {
              type: 'map',
              keys: { type: 'string' },
              values: { type: 'string' },
            },
          },
        ],
      }

      await mount(FormWrapper, { props: { schema } })

      const filler = createFiller(page, schema)
      await filler.fillField('headers', { 'X-Old': 'old-value' })

      // Refill should clear previous entries first
      await filler.fillField('headers', { 'X-New': 'new-value' })

      await expect(page.locator('[data-testid^="ff-map-container-headers"]')).toHaveCount(1)
      await expect(page.locator('[data-testid="ff-map-key-headers.0"]')).toHaveValue('X-New')
      await expect(page.locator('[data-testid="ff-map-container-headers.0"] [data-testid^="ff-headers.kid:"]')).toHaveValue('new-value')
    })

    test('should fill map field with record values', async ({ mount, page }) => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            plugins: {
              type: 'map',
              keys: { type: 'string' },
              values: {
                type: 'record',
                fields: [
                  {
                    name: {
                      type: 'string',
                    },
                  },
                  {
                    route: {
                      type: 'string',
                    },
                  },
                ],
              },
            },
          },
        ],
      }

      await mount(FormWrapper, { props: { schema } })

      const filler = createFiller(page, schema)
      await filler.fillField('plugins', {
        auth: {
          name: 'key-auth',
          route: '/auth',
        },
      })

      await expect(page.locator('[data-testid="ff-map-key-plugins.0"]')).toHaveValue('auth')
      await expect(page.locator('[data-testid="ff-map-container-plugins.0"] [data-testid^="ff-plugins.kid:"][data-testid$=".name"]')).toHaveValue('key-auth')
      await expect(page.locator('[data-testid="ff-map-container-plugins.0"] [data-testid^="ff-plugins.kid:"][data-testid$=".route"]')).toHaveValue('/auth')
    })

    test('should fill multiline map field with both single-line and multiline values', async ({ mount, page }) => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            functions: {
              type: 'map',
              keys: { type: 'string' },
              values: { type: 'string' },
            },
          },
        ],
      }

      await mount(MultilineMapFormWrapper, { props: { schema, fieldName: 'functions' } })

      const filler = createFiller(page, schema)
      await filler.fillField('functions', {
        'single-line-fn': 'return kong.request.get_path()',
        'multi-line-fn': 'line1\nline2\nline3',
      })

      await expect(page.locator('[data-testid="ff-map-key-functions.0"]')).toHaveValue('single-line-fn')
      await expect(page.locator('[data-testid="ff-map-container-functions.0"] [data-testid^="ff-functions.kid:"]')).toHaveValue('return kong.request.get_path()')
      await expect(page.locator('[data-testid="ff-map-key-functions.1"]')).toHaveValue('multi-line-fn')
      await expect(page.locator('[data-testid="ff-map-container-functions.1"] [data-testid^="ff-functions.kid:"]')).toHaveValue('line1\nline2\nline3')
    })

    test('enum: scoped selection ignores identically-named options from other enum fields', async ({ mount, page }) => {
      // Two enum fields each having 'openai' as a valid value — the old global
      // selector would match 2 elements and cause a strict-mode violation.
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            format: {
              type: 'string',
              one_of: ['openai', 'ollama'],
              default: 'openai',
            },
          },
          {
            provider: {
              type: 'string',
              one_of: ['openai', 'cohere'],
              default: 'openai',
            },
          },
        ],
      }

      await mount(FormWrapper, { props: { schema } })

      const filler = createFiller(page, schema)
      await filler.fillField('format', 'ollama')
      await filler.fillField('provider', 'cohere')

      await expect(page.getByTestId('ff-format')).toHaveValue('ollama')
      await expect(page.getByTestId('ff-provider')).toHaveValue('cohere')
    })

    test('array: add-item button click succeeds even when sticky tabs cover the button', async ({ mount, page }) => {
      // Playwright's own actionability scroll (unlike Cypress's default
      // scroll-to-top) scrolls the minimum distance needed and re-checks
      // that the click point isn't obstructed, so no explicit scroll/force
      // is needed here.
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            hosts: {
              type: 'array',
              elements: {
                type: 'string',
              },
            },
          },
        ],
      }

      await mount(FormWrapper, { props: { schema } })

      const filler = createFiller(page, schema)
      await filler.fillField('hosts', ['alpha.example.com', 'beta.example.com'])

      await expect(page.locator('[data-testid="ff-hosts.0"]')).toHaveValue('alpha.example.com')
      await expect(page.locator('[data-testid="ff-hosts.1"]')).toHaveValue('beta.example.com')
    })

    test('should fill json field', async ({ mount, page }) => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            metadata: {
              type: 'json',
              json_schema: {
                type: 'object',
                properties: {
                  key: { type: 'string' },
                  nested: {
                    type: 'object',
                    properties: {
                      prop: { type: 'number' },
                    },
                  },
                },
              },
            },
          },
        ],
      }

      await mount(FormWrapper, { props: { schema } })

      const filler = createFiller(page, schema)
      await filler.fillField('metadata', { key: 'value', nested: { prop: 123 } })

      await expect(page.locator('[data-testid="ff-json-metadata"]')).toBeVisible()
    })

    test('should fill foreign field with a raw id string', async ({ mount, page }) => {
      // ForeignField.vue is a plain text input - the id is typed directly,
      // there is no select-item popover to click (unlike EnumField).
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            vault: {
              type: 'foreign',
              reference: 'vaults',
            },
          },
        ],
      }

      await mount(FormWrapper, { props: { schema } })

      const filler = createFiller(page, schema)
      await filler.fillField('vault', 'a5b875e6-2db1-4cbc-9f34-c5d11604cdc5')

      await expect(page.getByTestId('ff-vault')).toHaveValue('a5b875e6-2db1-4cbc-9f34-c5d11604cdc5')
    })

    test('should fill foreign field from an { id } object value', async ({ mount, page }) => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            consumer: {
              type: 'foreign',
              reference: 'consumers',
            },
          },
        ],
      }

      await mount(FormWrapper, { props: { schema } })

      const filler = createFiller(page, schema)
      await filler.fillField('consumer', { id: 'b1c2d3e4-0000-0000-0000-000000000000' })

      await expect(page.getByTestId('ff-consumer')).toHaveValue('b1c2d3e4-0000-0000-0000-000000000000')
    })

    test('should fill entire form with nested data', async ({ mount, page }) => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            name: {
              type: 'string',
            },
          },
          {
            config: {
              type: 'record',
              fields: [
                {
                  timeout: {
                    type: 'integer',
                  },
                },
                {
                  retry: {
                    type: 'boolean',
                  },
                },
              ],
            },
          },
          {
            tags: {
              type: 'set',
              elements: {
                type: 'string',
              },
            },
          },
        ],
      }

      await mount(FormWrapper, { props: { schema } })

      const filler = createFiller(page, schema)
      await filler.fill({
        name: 'my-plugin',
        config: {
          timeout: 5000,
          retry: true,
        },
        tags: ['production', 'v1'],
      })

      await expect(page.locator('[data-testid="ff-name"]')).toHaveValue('my-plugin')
      await expect(page.locator('[data-testid="ff-config.timeout"]')).toHaveValue('5000')
      await expect(page.locator('[data-testid="ff-config.retry"]')).toBeChecked()
    })

    test('should fill array of records', async ({ mount, page }) => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            servers: {
              type: 'array',
              elements: {
                type: 'record',
                fields: [
                  {
                    host: {
                      type: 'string',
                    },
                  },
                  {
                    port: {
                      type: 'integer',
                    },
                  },
                ],
              },
              default: [{ host: '', port: 0 }, { host: '', port: 0 }],
            },
          },
        ],
      }

      await mount(FormWrapper, { props: { schema } })

      const filler = createFiller(page, schema)
      await filler.fillField('servers', [
        { host: 'localhost', port: 8080 },
        { host: '127.0.0.1', port: 3000 },
      ])

      await expect(page.locator('[data-testid="ff-servers.0.host"]')).toHaveValue('localhost')
      await expect(page.locator('[data-testid="ff-servers.0.port"]')).toHaveValue('8080')
      await expect(page.locator('[data-testid="ff-servers.1.host"]')).toHaveValue('127.0.0.1')
      await expect(page.locator('[data-testid="ff-servers.1.port"]')).toHaveValue('3000')
    })

    test('should fill deeply nested structures', async ({ mount, page }) => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            level1: {
              type: 'record',
              fields: [
                {
                  level2: {
                    type: 'record',
                    fields: [
                      {
                        level3: {
                          type: 'record',
                          fields: [
                            {
                              value: {
                                type: 'string',
                              },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      }

      await mount(FormWrapper, { props: { schema } })

      const filler = createFiller(page, schema)
      await filler.fill({
        level1: {
          level2: {
            level3: {
              value: 'deeply-nested-value',
            },
          },
        },
      })

      await expect(page.locator('[data-testid="ff-level1.level2.level3.value"]')).toHaveValue('deeply-nested-value')
    })
  })

  test.describe('Null and undefined values', () => {
    test('should skip undefined field values', async ({ mount, page }) => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            name: {
              type: 'string',
              default: 'default-name',
            },
          },
          {
            description: {
              type: 'string',
            },
          },
        ],
      }

      await mount(FormWrapper, { props: { schema } })

      const filler = createFiller(page, schema)
      await filler.fill({
        name: undefined,
        description: 'test-description',
      })

      // undefined should not overwrite default
      await expect(page.locator('[data-testid="ff-name"]')).toHaveValue('default-name')
      await expect(page.locator('[data-testid="ff-description"]')).toHaveValue('test-description')
    })

    test('should handle null string field', async ({ mount, page }) => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            name: {
              type: 'string',
              default: 'initial-value',
            },
          },
        ],
      }

      await mount(FormWrapper, { props: { schema } })

      const filler = createFiller(page, schema)
      await filler.fillField('name', null)

      // null should clear the field
      await expect(page.locator('[data-testid="ff-name"]')).toHaveValue('')
    })

    test('should handle null number field', async ({ mount, page }) => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            port: {
              type: 'integer',
              default: 8080,
            },
          },
        ],
      }

      await mount(FormWrapper, { props: { schema } })

      const filler = createFiller(page, schema)
      await filler.fillField('port', null)

      await expect(page.locator('[data-testid="ff-port"]')).toHaveValue('')
    })

    test('should handle null array field', async ({ mount, page }) => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            hosts: {
              type: 'array',
              elements: {
                type: 'string',
              },
              default: ['host1', 'host2'],
            },
          },
        ],
      }

      await mount(FormWrapper, { props: { schema } })

      const filler = createFiller(page, schema)
      await filler.fillField('hosts', null)

      // null array should result in empty array or no items
      await expect(page.locator('[data-testid="ff-hosts.0"]')).not.toBeVisible()
    })

    test('should handle null record field', async ({ mount, page }) => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            config: {
              type: 'record',
              fields: [
                {
                  host: {
                    type: 'string',
                  },
                },
              ],
              default: {
                host: 'default-host',
              },
            },
          },
        ],
      }

      await mount(FormWrapper, { props: { schema } })

      const filler = createFiller(page, schema)
      await filler.fillField('config', null)

      // null record should not fill children
      await expect(page.locator('[data-testid="ff-config.host"]')).not.toBeVisible()
    })

    test('should handle empty object for record field', async ({ mount, page }) => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            config: {
              type: 'record',
              fields: [
                {
                  host: {
                    type: 'string',
                    default: 'localhost',
                  },
                },
                {
                  port: {
                    type: 'integer',
                    default: 8080,
                  },
                },
              ],
            },
          },
        ],
      }

      await mount(FormWrapper, { props: { schema } })

      const filler = createFiller(page, schema)
      await filler.fillField('config', {})

      // empty object should not overwrite defaults
      await expect(page.locator('[data-testid="ff-config.host"]')).toHaveValue('localhost')
      await expect(page.locator('[data-testid="ff-config.port"]')).toHaveValue('8080')
    })

    test('should handle empty array', async ({ mount, page }) => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            hosts: {
              type: 'array',
              elements: {
                type: 'string',
              },
              default: ['host1', 'host2', 'host3'],
            },
          },
        ],
      }

      await mount(FormWrapper, { props: { schema } })

      const filler = createFiller(page, schema)
      await filler.fillField('hosts', [])

      // empty array should clear items
      await expect(page.locator('[data-testid="ff-hosts.0"]')).not.toBeVisible()
    })

    test('should handle partial data in fill method', async ({ mount, page }) => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            name: {
              type: 'string',
              default: 'default-name',
            },
          },
          {
            enabled: {
              type: 'boolean',
              default: false,
            },
          },
          {
            port: {
              type: 'integer',
              default: 3000,
            },
          },
        ],
      }

      await mount(FormWrapper, { props: { schema } })

      const filler = createFiller(page, schema)
      // Only fill 'name', leave others with defaults
      await filler.fill({
        name: 'my-service',
      })

      await expect(page.locator('[data-testid="ff-name"]')).toHaveValue('my-service')
      await expect(page.locator('[data-testid="ff-enabled"]')).not.toBeChecked()
      await expect(page.locator('[data-testid="ff-port"]')).toHaveValue('3000')
    })
  })

  test.describe('Edge cases', () => {
    test('should handle empty string', async ({ mount, page }) => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            name: {
              type: 'string',
              default: 'default-value',
            },
          },
        ],
      }

      await mount(FormWrapper, { props: { schema } })

      const filler = createFiller(page, schema)
      await filler.fillField('name', '')

      await expect(page.locator('[data-testid="ff-name"]')).toHaveValue('')
    })

    test('should handle zero value', async ({ mount, page }) => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            count: {
              type: 'integer',
              default: 10,
            },
          },
        ],
      }

      await mount(FormWrapper, { props: { schema } })

      const filler = createFiller(page, schema)
      await filler.fillField('count', 0)

      await expect(page.locator('[data-testid="ff-count"]')).toHaveValue('0')
    })

    test('should handle false boolean explicitly', async ({ mount, page }) => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            enabled: {
              type: 'boolean',
              default: true,
            },
          },
        ],
      }

      await mount(FormWrapper, { props: { schema } })

      const filler = createFiller(page, schema)
      await filler.fillField('enabled', false)

      await expect(page.locator('[data-testid="ff-enabled"]')).not.toBeChecked()
    })

    test('should handle negative numbers', async ({ mount, page }) => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            offset: {
              type: 'integer',
            },
          },
        ],
      }

      await mount(FormWrapper, { props: { schema } })

      const filler = createFiller(page, schema)
      await filler.fillField('offset', -100)

      await expect(page.locator('[data-testid="ff-offset"]')).toHaveValue('-100')
    })

    test('should handle decimal numbers', async ({ mount, page }) => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            ratio: {
              type: 'number',
            },
          },
        ],
      }

      await mount(FormWrapper, { props: { schema } })

      const filler = createFiller(page, schema)
      await filler.fillField('ratio', 3.14159)

      await expect(page.locator('[data-testid="ff-ratio"]')).toHaveValue('3.14159')
    })

    test('should handle array with single item', async ({ mount, page }) => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            items: {
              type: 'array',
              elements: {
                type: 'string',
              },
              default: ['placeholder'],
            },
          },
        ],
      }

      await mount(FormWrapper, { props: { schema } })

      const filler = createFiller(page, schema)
      await filler.fillField('items', ['only-one'])

      await expect(page.locator('[data-testid="ff-items.0"]')).toHaveValue('only-one')
      await expect(page.locator('[data-testid="ff-items.1"]')).not.toBeVisible()
    })

    test('should handle map with special key characters', async ({ mount, page }) => {
      const schema: FormSchema = {
        type: 'record',
        fields: [
          {
            headers: {
              type: 'map',
              keys: {
                type: 'string',
              },
              values: {
                type: 'string',
              },
            },
          },
        ],
      }

      await mount(FormWrapper, { props: { schema } })

      const filler = createFiller(page, schema)
      await filler.fillField('headers', {
        'X-Custom-Header': 'value1',
        'Content-Type': 'application/json',
      })

      await expect(page.locator('[data-testid="ff-map-headers"]')).toBeVisible()
    })
  })

  test.describe('Expression fields', () => {
    const expressibleSchema: FormSchema = {
      type: 'record',
      fields: [
        {
          config: {
            type: 'record',
            required: true,
            fields: [
              { limit: { type: 'array', expressible: true, elements: { type: 'number' } } },
            ],
          },
        },
        {
          expressions: {
            type: 'record',
            fields: [
              {
                limit: {
                  type: 'array',
                  elements: {
                    type: 'string',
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

    test('should fill array expressions per index, without adding rows', async ({ mount, page }) => {
      // The rows come from the source array, so they must already exist.
      await mount(FormWrapper, { props: { schema: expressibleSchema, data: { config: { limit: [10, 20] } } } })

      const filler = createFiller(page, expressibleSchema)
      await filler.fill({ expressions: { limit: ['', 'req.size'] } })

      await expect(page.locator('[data-testid="ff-expressions.limit.1"]')).toHaveValue('req.size')
      // Index 0 holds the empty-slot sentinel, so it is skipped and its editor
      // stays collapsed rather than being opened on an empty value.
      await expect(page.locator('[data-testid="ff-expressions.limit.0"]')).toHaveCount(0)
      await expect(page.locator('[data-testid="ff-expression-add-config.limit.0"]')).toBeVisible()
    })
  })
})
