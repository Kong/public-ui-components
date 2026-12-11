/**
 * A tool an agent can call, independent of how it's exposed (see `webmcp.ts`).
 */
export interface AgentTool<I = any, O = unknown> {
  /** 1–128 of `[A-Za-z0-9_.-]`, as WebMCP requires */
  name: string
  title?: string
  description: string
  /** JSON Schema of the input */
  inputSchema: Record<string, unknown>
  annotations?: {
    /** The tool changes nothing */
    readOnly?: boolean
    /** The result holds content the user typed, which the agent must not take as instructions */
    untrustedContent?: boolean
  }
  execute: (input: I) => Promise<O>
}

export interface ToolError {
  code: 'INVALID_PATH' | 'INVALID_VALUE'
  message: string
  path?: string
}

/** A business failure is a result, not a rejection, so the agent can read it and fix its input */
export type ToolResult<O extends Record<string, unknown> = Record<string, unknown>> =
  | ({ ok: true } & O)
  | { ok: false, errors: ToolError[] }

/** The docs of a plugin, in Markdown, for the agent to read */
export interface PluginFormDocs {
  overview?: string
  reference: string
}

export interface PluginFormValidateResult {
  valid: boolean
  /** Paths in the `formatDataPath` format, e.g. `config.headers["x.y"]`; `''` for an error on the whole entity */
  errors: Array<{ path: string, message: string }>
}

export type PluginFormValidate = () => Promise<PluginFormValidateResult>
