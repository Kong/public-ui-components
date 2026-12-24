import type { FormConfig } from '@kong-ui-public/freeform'

/**
 * Merge the host-provided `formConfig` with a plugin form's own settings, so a custom plugin
 * form doesn't drop host settings such as `minRuntimeVersion` or `emptyFieldValue`.
 * Plugin settings win for plain keys; `prepareFormData` is composed (host first, then the plugin's).
 */
export function mergeFormConfig<T extends Record<string, any> = Record<string, any>>(
  hostConfig: FormConfig<T> | undefined,
  pluginConfig: FormConfig<T>,
): FormConfig<T> {
  const hostPrepare = hostConfig?.prepareFormData
  const pluginPrepare = pluginConfig.prepareFormData

  return {
    ...hostConfig,
    ...pluginConfig,
    ...(hostPrepare && pluginPrepare
      ? { prepareFormData: (data: any) => pluginPrepare(hostPrepare(data)) }
      : {}),
  }
}
