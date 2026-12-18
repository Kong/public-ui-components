import PluginConfigCardView from './components/PluginConfigCardView.vue'
import FlowCanvas from './components/free-form/plugins/datakit/flow-editor/FlowCanvas.vue'
import NodeBadge from './components/free-form/plugins/datakit/flow-editor/node/NodeBadge.vue'
import CustomPluginForm from './components/CustomPluginForm.vue'
import PluginForm from './components/PluginForm.vue'
import PluginList from './components/PluginList.vue'
import PluginSelect from './components/PluginSelect.vue'
import PluginCatalog from './components/PluginCatalog.vue'
import PluginSelectGrid from './components/select/PluginSelectGrid.vue'
import PluginSelectCard from './components/select/PluginSelectCard.vue'
import PluginConfigCard from './components/PluginConfigCard.vue'
import AuthPluginOnboardingCard from './components/AuthPluginOnboardingCard.vue'
import CreateConsumerCredentialForm from './components/CreateConsumerCredentialForm.vue'
import AddCredentialToConsumerForm from './components/AddCredentialToConsumerForm.vue'
import CommonForm from './components/free-form/components/CommonForm.vue'
import DynamicLayout from './components/free-form/layout/DynamicLayout.vue'
import PluginConfigurationForm from './components/free-form/components/PluginConfigurationForm.vue'
import composables from './composables'
import pluginEndpoints from './plugins-endpoints'

const { usePluginMetaData } = composables

export {
  FlowCanvas,
  NodeBadge,
  CustomPluginForm,
  PluginForm,
  PluginList,
  PluginSelect,
  PluginCatalog,
  PluginSelectGrid,
  PluginSelectCard,
  PluginConfigCard,
  AuthPluginOnboardingCard,
  CreateConsumerCredentialForm,
  AddCredentialToConsumerForm,
  CommonForm,
  DynamicLayout,
  PluginConfigurationForm,
  usePluginMetaData,
}

export {
  useProvideFreeFormPluginLayout,
} from './components/free-form/layout/provider'

export type {
  PluginConfigurationBaseProps,
  PluginFormLayoutComponent,
  PluginFormLayoutProps,
} from './components/free-form/layout/provider'

export {
  pluginConfigRegistry,
} from './components/free-form/plugin-registry'

// Errors of a failed save, shown on the fields of a plugin form (see `usePluginFormFieldErrors`)
export {
  toFieldErrors,
  usePluginFormFieldErrors,
} from './components/free-form/field-errors'

export type {
  FieldErrorContext,
  FieldErrorParser,
} from './components/free-form/field-errors'

export type {
  ResolvedPluginFormConfig,
} from './components/free-form/plugin-registry'

export {
  providePluginContext,
  usePluginContext,
} from './components/free-form/plugin-context'

// Plugin forms exposed to browser agents as WebMCP tools (see `useProvidePluginFormAgent`)
export {
  getDefaultPluginDocs,
  useProvidePluginFormAgent,
} from './components/free-form/agent'

export type {
  PluginFormAgentOptions,
  PluginFormDocs,
} from './components/free-form/agent'

export type {
  PluginContextRegistry,
  PluginName as PluginContextName,
} from './components/free-form/plugin-context'

export { provideEditorStore, useEditorStore } from './components/free-form/plugins/datakit/composables'

export type { DatakitPluginData, NodeInstance, NodePhase } from './components/free-form/plugins/datakit/types'

export type { AuthMode } from './components/fields/kong-identity/types'

export * from './types'

export { pluginEndpoints }

export * from './constants'

/**
 * @deprecated
 * Please import PluginIcon and getPluginIconURL from '@kong-ui-public/entities-plugins-icon' directly.
 */
export { getPluginIconURL, PluginIcon } from '@kong-ui-public/entities-plugins-icon'

export * from './freeform'

export { PluginConfigCardView }
