import type { AgentTool } from './types'

/**
 * The part of WebMCP's `ModelContext` this module uses. The spec puts it on
 * `document`; Chrome's origin trial also kept the older `navigator.modelContext`
 * (deprecated in Chrome 150), whose `registerTool` may ignore the `signal`.
 *
 * @see https://webmachinelearning.github.io/webmcp/
 */
interface ModelContextLike {
  registerTool: (tool: WebMcpTool, options?: { signal?: AbortSignal }) => unknown
  unregisterTool?: (name: string) => void
}

interface WebMcpTool {
  name: string
  title?: string
  description: string
  inputSchema: Record<string, unknown>
  annotations: {
    readOnlyHint: boolean
    untrustedContentHint: boolean
  }
  execute: (input: Record<string, unknown>) => Promise<unknown>
}

function getModelContext(): { modelContext: ModelContextLike, legacy: boolean } | undefined {
  const fromDocument = typeof document !== 'undefined' ? (document as any).modelContext : undefined
  if (fromDocument && typeof fromDocument.registerTool === 'function') {
    return { modelContext: fromDocument, legacy: false }
  }
  const fromNavigator = typeof navigator !== 'undefined' ? (navigator as any).modelContext : undefined
  if (fromNavigator && typeof fromNavigator.registerTool === 'function') {
    return { modelContext: fromNavigator, legacy: true }
  }
  return undefined
}

/**
 * Registers the tools with the browser's WebMCP model context, until `signal`
 * aborts. Does nothing in a browser without WebMCP.
 *
 * @returns The names of the tools registered
 */
export function registerWebMcpTools(tools: AgentTool[], { signal }: { signal: AbortSignal }): string[] {
  const context = getModelContext()
  if (!context || signal.aborted) {
    return []
  }
  const { modelContext, legacy } = context

  const registered: string[] = []
  for (const tool of tools) {
    try {
      const handle = modelContext.registerTool({
        name: tool.name,
        title: tool.title,
        description: tool.description,
        inputSchema: tool.inputSchema,
        annotations: {
          readOnlyHint: !!tool.annotations?.readOnly,
          untrustedContentHint: !!tool.annotations?.untrustedContent,
        },
        execute: (input) => tool.execute(input ?? {}),
      }, { signal })

      if (legacy) {
        // The older API unregisters through a handle or by name, not the signal
        signal.addEventListener('abort', () => {
          try {
            const unregister = (handle as { unregister?: unknown } | undefined)?.unregister
            if (typeof unregister === 'function') {
              unregister.call(handle)
            } else {
              modelContext.unregisterTool?.(tool.name)
            }
          } catch {
            // Already unregistered
          }
        }, { once: true })
      }

      registered.push(tool.name)
    } catch (error) {
      // E.g. a tool of the same name is still registered by another page
      console.warn(`[entities-plugins] Failed to register the WebMCP tool "${tool.name}"`, error)
    }
  }

  return registered
}
