import { inject, onBeforeUnmount, onMounted, toValue, watch } from 'vue'
import { PLUGIN_FORM_AGENT, PLUGIN_FORM_AGENT_VALIDATE, getDefaultPluginDocs } from './context'
import { createPluginFormAgentTools } from './tools'
import { registerWebMcpTools } from './webmcp'

import type { MaybeRefOrGetter } from 'vue'
import type { LuaFormSchema } from '../../../utils/lua-schema-to-zod'

export interface PluginFormAgentToolsTarget {
  getValue: () => Record<string, any>
  setValue: (value: Record<string, any>) => void
  reveal: (path: string) => Promise<unknown>
}

// One form's tools at a time: the names are the same for every form
let activeController: AbortController | undefined

/**
 * Registers the WebMCP tools of a plugin form while it's mounted, when the host
 * exposes its plugin forms to agents (`useProvidePluginFormAgent`).
 *
 * @param form The form the tools read and fill, once it's mounted
 */
export function usePluginFormAgentTools(options: {
  pluginName: MaybeRefOrGetter<string>
  /** The schema the form renders */
  schema: MaybeRefOrGetter<LuaFormSchema>
  form: () => PluginFormAgentToolsTarget | null | undefined
  /** Registers no tools, e.g. for a plugin that opts out (`agentTools.disabled`) */
  disabled?: MaybeRefOrGetter<boolean>
}): void {
  const agent = inject(PLUGIN_FORM_AGENT, undefined)
  if (!agent) {
    return
  }
  const validate = inject(PLUGIN_FORM_AGENT_VALIDATE, undefined)

  let controller: AbortController | undefined

  function unregister() {
    controller?.abort()
    if (activeController === controller) {
      activeController = undefined
    }
    controller = undefined
  }

  function register() {
    unregister()
    if (toValue(options.disabled)) {
      return
    }
    activeController?.abort()

    const pluginName = toValue(options.pluginName)
    const tools = createPluginFormAgentTools({
      pluginName,
      schema: toValue(options.schema),
      // The form is mounted before the tools are registered, and they are
      // unregistered before it unmounts
      getValue: () => options.form()!.getValue(),
      setValue: (value) => options.form()!.setValue(value),
      reveal: (path) => options.form()!.reveal(path),
      docs: agent!.docs ? agent!.docs(pluginName) : getDefaultPluginDocs(pluginName),
      validate,
    })

    controller = new AbortController()
    activeController = controller
    registerWebMcpTools(tools, { signal: controller.signal })
  }

  onMounted(() => {
    watch([() => toValue(options.pluginName), () => toValue(options.schema), () => toValue(options.disabled)], register, { immediate: true })
  })
  onBeforeUnmount(unregister)
}
