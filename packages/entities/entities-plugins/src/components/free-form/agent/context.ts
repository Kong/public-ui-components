import { provide } from 'vue'
import { PLUGIN_METADATA } from '../../../definitions/metadata'

import type { InjectionKey } from 'vue'
import type { PluginFormDocs, PluginFormValidate } from './types'

export interface PluginFormAgentOptions {
  /**
   * The docs of a plugin, linked in the descriptions of the tools.
   * Defaults to `developer.konghq.com/plugins/{name}` for a bundled plugin.
   * Return `undefined` for a plugin without docs.
   */
  docs?: (pluginName: string) => PluginFormDocs | undefined
}

/** Set by the host to expose its plugin forms to agents, see `useProvidePluginFormAgent` */
export const PLUGIN_FORM_AGENT: InjectionKey<PluginFormAgentOptions> = Symbol('plugin-form-agent')

/** Set by the component that saves the form (`PluginForm`), which knows how to validate it */
export const PLUGIN_FORM_AGENT_VALIDATE: InjectionKey<PluginFormValidate> = Symbol('plugin-form-agent-validate')

const DOCS_BASE_URL = 'https://developer.konghq.com'

/**
 * The docs of a bundled plugin, in Markdown. A custom plugin has none.
 */
export function getDefaultPluginDocs(pluginName: string): PluginFormDocs | undefined {
  if (!Object.prototype.hasOwnProperty.call(PLUGIN_METADATA, pluginName)) {
    return undefined
  }
  return {
    overview: `${DOCS_BASE_URL}/plugins/${pluginName}.md`,
    reference: `${DOCS_BASE_URL}/plugins/${pluginName}/reference.md`,
  }
}

/**
 * Exposes the plugin forms below the calling component to browser agents as
 * WebMCP tools, in a browser that supports WebMCP. Call it above the layout, e.g.
 * behind a feature flag.
 */
export function useProvidePluginFormAgent(options: PluginFormAgentOptions = {}): void {
  provide(PLUGIN_FORM_AGENT, options)
}
