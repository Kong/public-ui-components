import DatakitForm from './DatakitForm.vue'
import { definePluginConfig } from '../../define-plugin-config'

export default definePluginConfig({
  component: DatakitForm,
  // Datakit keeps one error message: its nodes are edited in the flow editor, not as fields
  fieldErrors: false,
  // The flow editor keeps the nodes in its own store, which `set_fields` can't reach
  agentTools: { disabled: true },
})
