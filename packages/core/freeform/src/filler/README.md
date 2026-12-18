# Freeform Filler

Auto-fill FreeForm forms in Playwright tests based on schema definitions.

## Usage

```typescript
import { createFiller } from '@kong-ui-public/entities-plugins/filler/playwright'

const filler = createFiller(page, schema)

// Fill entire form
await filler.fill({
  name: 'my-plugin',
  enabled: true,
  timeout: 5000,
})

// Fill single field
await filler.fillField('name', 'my-plugin')
```

## Examples

**Nested records:**
```typescript
await filler.fill({
  config: {
    host: 'localhost',
    port: 6379,
  },
})
```

**Arrays:**
```typescript
await filler.fillField('hosts', ['host1.com', 'host2.com'])
await filler.fillField('servers', [
  { host: 'localhost', port: 8080 },
  { host: '127.0.0.1', port: 3000 },
])
```

**Enums and tags:**
```typescript
await filler.fillField('policy', 'redis')                     // Single-select
await filler.fillField('protocols', ['http', 'https'])        // Multi-select
await filler.fillField('tags', ['production', 'v1'])          // Tags
```

**Maps:**
```typescript
await filler.fillField('headers', {
  'Content-Type': 'application/json',
})
```

## API

**`createFiller(page, schema)`**
Creates a filler instance.

**`filler.fill(data)`**
Fills entire form. Skips `undefined` values.

**`filler.fillField(fieldKey, value)`**
Fills a single field. Use dot notation for nested fields: `'config.timeout'`, `'servers.0.host'`.

## Development

### Structure

```
filler/
├── shared/           # Framework-agnostic (types, selectors, utilities)
└── playwright/       # Playwright handlers
```

### Adding a Field Type

1. Add selector in `shared/selectors.ts`
2. Implement handler in `playwright/handlers/`
3. Update `getHandlerType()` in `shared/field-walker.ts`
4. Add case in `fillFieldByInfo()` in `playwright/create-filler.ts`
5. Add tests in `playwright/fill-form.pw.ts`
