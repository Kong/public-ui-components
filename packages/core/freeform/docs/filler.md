# Filler (test utilities)

Auto-fill utilities for Playwright tests. A framework-agnostic core with a Playwright adapter — depends only on `form-schema.ts` and other generic primitives, no plugin/layout knowledge.

```
filler/
├── shared/       # field-walker (generator traversal), selectors (data-testid patterns), schema-utils
└── playwright/   # Playwright handlers for 11 field types
```

Supported field types: string, number, boolean, enum, array, record, map, tag, json, foreign.

Usage:

```typescript
import { createFiller } from '@kong-ui-public/freeform/filler/playwright'

const filler = createFiller(page, schema)
await filler.fill({ config: { host: 'localhost', port: 6379 } })
await filler.fillField('config.host', 'example.com')
```

## Adding a New Field Type

1. Create `components/fields/[Type]Field.vue` component
2. Add a case in `field-dispatch.ts`'s `resolveFieldComponent`
3. Add handler type in `filler/shared/field-walker.ts` (`HandlerType` enum)
4. Add Playwright handler in `filler/playwright/handlers/`
5. Add selector support in `filler/shared/selectors.ts`
6. Add or update filler tests in `filler/playwright/fill-form.pw.ts`
