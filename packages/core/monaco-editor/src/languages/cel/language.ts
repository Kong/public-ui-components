import * as monaco from 'monaco-editor'
import type { IDisposable, editor } from 'monaco-editor'
import {
  formatCelType, getCelCallables, getCelCallFrames, getCelDescription, getCelFields, getCelLocals,
  isCelMacroEnabled, isCelPresenceRoot, resolveCelChain,
} from './catalog'
import type { CelCallable, CelKind, CelSubjectValue, CelType } from './catalog'
import { getCelChainRoot, getCelChainStart, skipCelSpaceBack } from './chain'
import { compactCelSource, endsInCelLiteral, maskCelLiterals } from './tokens'
import type { CelDiagnostic, CelHint } from './hints'
import { getCelHoveredSubject, getCelKeys, getCelSubjectSuggestions } from './subjects'

export const CEL_LANGUAGE_ID = 'kong-cel'
const SUGGEST_ARGUMENTS_COMMAND = `${CEL_LANGUAGE_ID}.suggestArguments`

/**
 * The chain that ends before the dot at `dot` in masked `code`, as written in `source`,
 * such as `actors[0]` or `principal.groups.filter(g, g.type == "team")[0]`.
 */
const receiverBefore = (source: string, code: string, dot: number) => {
  const start = getCelChainStart(code, dot)
  return start === undefined ? undefined : { start, receiver: compactCelSource(source.slice(start, dot)) }
}

/** Only replace the current identifier, preserving its receiver and following text. */
export const getCelCompletionContext = (source: string, cursor = source.length + 1) => {
  const before = source.slice(0, cursor - 1)
  // Don't suggest variables inside a string or comment.
  if (endsInCelLiteral(before)) return undefined
  const code = maskCelLiterals(before)
  const prefix = code.match(/(?<!\w)[A-Za-z_]\w*$/)?.[0] ?? ''
  const startColumn = before.length - before.lastIndexOf('\n') - prefix.length
  const dot = skipCelSpaceBack(code, code.length - prefix.length)
  if (code[dot - 1] !== '.') return { receiver: '', prefix, startColumn }
  // The receiver may index, call or group, and span lines, as in `actors[0]\n  .`.
  const receiver = receiverBefore(before, code, dot - 1)?.receiver
  return receiver === undefined ? undefined : { receiver, prefix, startColumn }
}

export interface CelSuggestion {
  label: string
  kind: 'variable' | 'field' | 'function'
  detail: string
  /** The description a plugin gives, for a global variable. */
  documentation?: string
  callable?: CelCallable
}

/**
 * What to offer at the end of `before`: the members
 * of the receiver's type, or the macro variables, globals and functions at the
 * start of a term.
 */
export const getCelSuggestions = (before: string, kind: CelKind, context = getCelCompletionContext(before)): CelSuggestion[] => {
  if (!context) return []
  const frames = getCelCallFrames(before)
  const call = [...frames].reverse().find(frame => frame.name)
  // The first argument of a macro names a new variable.
  if (call && isCelMacroEnabled(call.name, kind) && call.method && call.argument === 0) return []
  const presenceOnly = call?.name === 'has' && !call.receiver && (!kind.standardCallables || kind.standardCallables.includes('has'))
  const locals = getCelLocals(before, kind)
  const field = (label: string, type: CelType, role: CelSuggestion['kind'], path: string, global: boolean): CelSuggestion => ({
    label, kind: role,
    detail: type.kind === 'record' && type.namespace ? path : `${path} · ${formatCelType(type)}`,
    documentation: global ? getCelDescription(path, kind) : undefined,
  })

  if (!context.receiver) {
    // A macro variable hides the global of the same name.
    const variables = new Map<string, [CelType, boolean]>()
    for (const [name, type] of Object.entries(kind.variables)) variables.set(name, [type, true])
    for (const [name, type] of locals) variables.set(name, [type, false])
    const suggestions = [...variables]
      .filter(([, [type]]) => !presenceOnly || isCelPresenceRoot(type))
      .map(([name, [type, global]]) => field(name, type, 'variable', name, global))
    if (!presenceOnly) {
      for (const callable of getCelCallables(undefined, kind)) suggestions.push({ label: callable.name, kind: 'function', detail: callable.signature, callable })
    }
    return suggestions
  }

  const type = resolveCelChain(context.receiver, locals, kind)
  if (!type) return []
  const root = getCelChainRoot(context.receiver)
  const global = root !== undefined && !locals.has(root)
  const suggestions = getCelFields(type, presenceOnly)
    .map(([name, member]) => field(name, member, 'field', `${context.receiver}.${name}`, global))
  if (type.kind === 'map' && type.keys) {
    // Keys the plugins know of, such as principal.metadata keys from the loaded principals.
    for (const { key, types } of getCelKeys(kind, type.keys)) {
      suggestions.push({ label: key, kind: 'field', detail: `${context.receiver}.${key} · ${types.join(' | ')}` })
    }
  }
  if (!presenceOnly) {
    for (const callable of getCelCallables(type, kind)) suggestions.push({ label: callable.name, kind: 'function', detail: callable.signature, callable })
  }
  return suggestions
}

/**
 * What to show when hovering the identifier at `offset`: a function's signature,
 * or a variable's type and, for a global variable, its description.
 */
export const getCelHover = (source: string, offset: number, kind: CelKind) => {
  const code = maskCelLiterals(source)
  const start = offset - code.slice(0, offset).match(/\w*$/)![0].length
  const end = offset + code.slice(offset).match(/^\w*/)![0].length
  const word = code.slice(start, end)
  if (!/^[A-Za-z_]\w*$/.test(word)) return
  const before = code.slice(0, start)
  const after = code.slice(end)
  // The receiver may index, call or group, so a hover resolves at `groups[0].id`.
  const dot = skipCelSpaceBack(code, start)
  let receiver = ''
  if (code[dot - 1] === '.') {
    const found = receiverBefore(source, code, dot - 1)
    if (!found) return
    receiver = found.receiver
  }
  // A macro's first argument declares its variable, which is in scope after the comma.
  const declaration = /\.\s*\w+\s*\(\s*$/.test(before) && /^\s*,/.test(after)
  const locals = getCelLocals(declaration ? source.slice(0, end + after.indexOf(',') + 1) : source.slice(0, start), kind)

  if (/^\s*\(/.test(after)) {
    const receiverType = receiver ? resolveCelChain(receiver, locals, kind) : undefined
    if (receiver && !receiverType) return
    const callable = getCelCallables(receiverType, kind).find(item => item.name === word)
    return callable && { start, end, title: callable.signature, description: callable.description }
  }

  const path = receiver ? `${receiver}.${word}` : word
  const type = resolveCelChain(path, locals, kind)
  if (!type) return
  const root = getCelChainRoot(path)
  const namespace = type.kind === 'record' && type.namespace
  // The title shows the keys as written, as in `kong.ctx.shared["ticket"].id`.
  return {
    start, end,
    title: namespace ? path : `${path}: ${formatCelType(type)}`,
    description: root === undefined || locals.has(root) ? undefined : getCelDescription(path, kind),
  }
}

/** The call the cursor is in, with its callable, for signature help. */
export const getCelSignature = (before: string, kind: CelKind) => {
  const call = [...getCelCallFrames(before)].reverse().find(frame => frame.name)
  if (!call) return
  // Resolve the receiver where the call starts, before its own variable exists.
  const receiver = call.receiver ? resolveCelChain(call.receiver, getCelLocals(before.slice(0, call.start), kind), kind) : undefined
  if (call.receiver && !receiver) return
  const callable = getCelCallables(receiver, kind).find(item => item.name === call.name)
  if (callable) return { callable, argument: call.argument }
}

interface CelEditorContext {
  /** The kind of expression this editor edits: the plugins it enables. */
  kind: () => CelKind
  /** How to show the record a hovered literal names. */
  formatSubject: (subject: CelSubjectValue) => string
  instance: editor.IStandaloneCodeEditor
}

const contexts = new Map<editor.ITextModel, CelEditorContext>()
let registrations: IDisposable[] = []
let languageRegistered = false

const register = () => {
  if (!languageRegistered) {
    monaco.languages.register({ id: CEL_LANGUAGE_ID })
    languageRegistered = true
  }
  registrations = [
    monaco.editor.registerCommand(SUGGEST_ARGUMENTS_COMMAND, (_accessor, model: editor.ITextModel) => {
      const instance = contexts.get(model)?.instance
      instance?.trigger(CEL_LANGUAGE_ID, 'editor.action.triggerParameterHints', {})
      instance?.trigger(CEL_LANGUAGE_ID, 'editor.action.triggerSuggest', {})
    }),
    monaco.languages.setLanguageConfiguration(CEL_LANGUAGE_ID, {
      comments: { lineComment: '//' },
      brackets: [['(', ')'], ['[', ']'], ['{', '}']],
      autoClosingPairs: [
        { open: '(', close: ')' }, { open: '[', close: ']' }, { open: '{', close: '}' },
        { open: '"', close: '"', notIn: ['string', 'comment'] },
        { open: "'", close: "'", notIn: ['string', 'comment'] },
      ],
    }),
    monaco.languages.setMonarchTokensProvider(CEL_LANGUAGE_ID, {
      tokenizer: {
        root: [
          [/\/\/.*$/, 'comment'],
          [/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/, 'string'],
          [/\b(?:true|false|null|in)\b/, 'keyword'],
          [/\b\d+(?:\.\d+)?\b/, 'number'],
          [/[a-zA-Z_]\w*/, 'identifier'],
          [/[=!<>|&+*/%?:-]+/, 'operator'],
          [/[()[\]{}]/, '@brackets'],
        ],
      },
    }),
    monaco.languages.registerCompletionItemProvider(CEL_LANGUAGE_ID, {
      // `=` and space open record values right after `consumer.id ==` or `consumer.id = `,
      // and `[` opens map keys, as in `principal.metadata[`.
      triggerCharacters: ['.', '(', '"', "'", '=', ' ', '['],
      provideCompletionItems(model, position, completionContext) {
        const editorContext = contexts.get(model)
        if (!editorContext) return { suggestions: [] }
        const source = model.getValue()
        const offset = model.getOffsetAt(position)
        const values = getCelSubjectSuggestions(source, offset, editorContext.kind())
        const valueItems = values.suggestions.map(({ label, detail, insertText, filterText, start, end }, index): monaco.languages.CompletionItem => {
          const from = model.getPositionAt(start)
          const to = model.getPositionAt(end)
          return {
            label, detail, insertText, filterText,
            kind: monaco.languages.CompletionItemKind.Value,
            // Values first, in the list order.
            sortText: `0-0-${String(index).padStart(6, '0')}`,
            range: { startLineNumber: from.lineNumber, startColumn: from.column, endLineNumber: to.lineNumber, endColumn: to.column },
          }
        })
        // Inside a string literal, only record values and map keys apply. So after `=`,
        // a space or `[`, which would otherwise open the variable list on every one.
        const valuesOnly = completionContext.triggerKind === monaco.languages.CompletionTriggerKind.TriggerCharacter
          && ['=', ' ', '['].includes(completionContext.triggerCharacter ?? '')
        if (values.inLiteral || valuesOnly) return { suggestions: valueItems, incomplete: true }
        const lineText = model.getLineContent(position.lineNumber)
        const before = source.slice(0, offset)
        const context = getCelCompletionContext(before)
        if (!context) return { suggestions: valueItems }
        const range = {
          startLineNumber: position.lineNumber, endLineNumber: position.lineNumber,
          startColumn: context.startColumn, endColumn: model.getWordAtPosition(position)?.endColumn ?? position.column,
        }
        const hasParentheses = /^\s*\(/.test(lineText.slice(range.endColumn - 1))
        const suggestions = getCelSuggestions(before, editorContext.kind(), context).map(({ label, kind, detail, documentation, callable }): monaco.languages.CompletionItem => ({
          label, detail, range,
          documentation: documentation ? { value: documentation } : undefined,
          kind: kind === 'function'
            ? monaco.languages.CompletionItemKind.Function
            : kind === 'field' ? monaco.languages.CompletionItemKind.Field : monaco.languages.CompletionItemKind.Variable,
          // Fields and variables first, then functions.
          sortText: `${kind === 'function' ? 1 : 0}-${label}`,
          insertText: callable && !hasParentheses ? callable.insertText : label,
          insertTextRules: callable ? monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet : undefined,
          command: callable?.name === 'has' && !hasParentheses ? { id: SUGGEST_ARGUMENTS_COMMAND, title: 'has(field)', arguments: [model] } : undefined,
        }))
        return { suggestions: [...valueItems, ...suggestions], incomplete: true }
      },
    }),
    monaco.languages.registerHoverProvider(CEL_LANGUAGE_ID, {
      provideHover(model, position) {
        const editorContext = contexts.get(model)
        if (!editorContext) return
        const source = model.getValue()
        const offset = model.getOffsetAt(position)
        const range = (from: number, to: number) => {
          const start = model.getPositionAt(from)
          const end = model.getPositionAt(to)
          return { startLineNumber: start.lineNumber, startColumn: start.column, endLineNumber: end.lineNumber, endColumn: end.column }
        }
        const info = getCelHover(source, offset, editorContext.kind())
        if (info) {
          return {
            range: range(info.start, info.end),
            contents: [{ value: '```\n' + info.title + '\n```' }, ...(info.description ? [{ value: info.description }] : [])],
          }
        }
        const match = getCelHoveredSubject(source, offset, editorContext.kind())
        if (!match) return
        return {
          range: range(match.start, match.end),
          // Indent each line so Markdown renders API values as literal text.
          contents: [{ value: editorContext.formatSubject(match.subject).replace(/^/gm, '    ') }],
        }
      },
    }),
    monaco.languages.registerSignatureHelpProvider(CEL_LANGUAGE_ID, {
      signatureHelpTriggerCharacters: ['(', ','],
      signatureHelpRetriggerCharacters: [')'],
      provideSignatureHelp(model, position) {
        const editorContext = contexts.get(model)
        if (!editorContext) return undefined
        const signature = getCelSignature(model.getValue().slice(0, model.getOffsetAt(position)), editorContext.kind())
        if (!signature) return undefined
        const { callable, argument } = signature
        const overloads = callable.alternateParameters ? [callable.parameters, callable.alternateParameters] : [callable.parameters]
        return {
          value: {
            signatures: overloads.map(parameters => ({
              label: `${callable.name}(${parameters.join(', ')})`,
              parameters: parameters.map(label => ({ label })),
            })),
            activeSignature: callable.alternateParameters && argument >= callable.parameters.length ? 1 : 0,
            activeParameter: argument,
          },
          dispose() {},
        }
      },
    }),
  ]
}

/** Replace only this CEL model's inline diagnostics. */
export function setCelMarkers(model: editor.ITextModel, diagnostics: readonly CelDiagnostic[], format: (hint: CelHint) => string) {
  const markers: editor.IMarkerData[] = []
  for (const { hint, range } of diagnostics) {
    if (!range) continue
    const message = format(hint)
    if (!message) continue
    const start = model.getPositionAt(range.start)
    const end = model.getPositionAt(range.end)
    const advisory = hint.kind === 'unguarded' || hint.kind === 'header-name' || hint.kind === 'dotted-index'
    markers.push({
      message,
      severity: advisory ? monaco.MarkerSeverity.Warning : monaco.MarkerSeverity.Error,
      startLineNumber: start.lineNumber, startColumn: start.column,
      endLineNumber: end.lineNumber, endColumn: end.column,
    })
  }
  monaco.editor.setModelMarkers(model, CEL_LANGUAGE_ID, markers)
}

/** The returned registration belongs to this editor, never to the whole app. */
export const attachCelLanguage = (instance: editor.IStandaloneCodeEditor, context: Omit<CelEditorContext, 'instance'>): IDisposable => {
  const model = instance.getModel()
  if (!model) return { dispose() {} }
  if (!registrations.length) register()
  contexts.set(model, { ...context, instance })
  monaco.editor.setModelLanguage(model, CEL_LANGUAGE_ID)
  let disposed = false
  const dispose = () => {
    if (disposed) return
    disposed = true
    onDispose.dispose()
    contexts.delete(model)
    if (!contexts.size) {
      registrations.forEach(registration => registration.dispose())
      registrations = []
    }
  }
  const onDispose = model.onWillDispose(dispose)
  return { dispose }
}
