import { Form, type FormSchema } from '@kong-ui-public/freeform'
import { renderComponent } from '@test-utils/browser'
import { expect, it } from 'vitest'
import { h } from 'vue'
import IdentityRealmsField from './IdentityRealmsField.vue'

it('renders the identity realms tooltip slot even when the description sanitizes to empty', async () => {
  const schema: FormSchema = { type: 'record', fields: [
    { realms: { type: 'array', elements: { type: 'record', fields: [] } } },
  ] }
  const screen = await renderComponent(() => h(Form, { schema, data: { realms: [] } }, {
    default: () => h(IdentityRealmsField, {
      name: 'realms', labelAttributes: { info: '<!-- empty -->' },
    }, { tooltip: () => 'Custom tooltip' }),
  }))

  await expect.element(screen.getByTestId('ff-label-realms')).toHaveTextContent('Custom tooltip')
})
