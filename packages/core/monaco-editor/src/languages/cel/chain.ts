// The postfix chains that completion, hover, hints and macro variables read: a
// name, a global call, a parenthesized group or a list literal, followed by
// members, method calls and indexes, as in `principal.groups.filter(g, g.id == "a")[0].id`.
import { maskCelLiterals } from './tokens'

/** The key of an index: a literal, or an expression whose value is not known while editing. */
export type CelIndexKey =
  | { kind: 'string', value: string }
  | { kind: 'int', value: number }
  | { kind: 'expression' }

/** Offsets are into the parsed source, with an exclusive end. */
export type CelChainStep =
  /** The root variable, or a member after a dot. */
  | { kind: 'name', name: string, start: number, end: number }
  /** A global function at the root, or a method after a dot. The offsets cover the name. */
  | { kind: 'call', name: string, method: boolean, start: number, end: number }
  /** The offsets cover the brackets; `keyStart`/`keyEnd` cover the key as written inside them. */
  | { kind: 'index', key: CelIndexKey, start: number, end: number, keyStart: number, keyEnd: number }
  /** A parenthesized group at the root. */
  | { kind: 'group', inner: string, start: number, end: number }
  /** A list literal at the root. */
  | { kind: 'list', start: number, end: number }

const NAME = /^[A-Za-z_]\w*/
const NAME_BEFORE = /[A-Za-z_]\w*$/
const isSpace = (char: string | undefined) => char !== undefined && /\s/.test(char)

/** `index`, moved back over whitespace. */
export const skipCelSpaceBack = (code: string, index: number) => {
  while (isSpace(code[index - 1])) index--
  return index
}

const skipSpace = (code: string, index: number) => {
  while (isSpace(code[index])) index++
  return index
}

/** In masked code, the bracket that closes the one opening at `open`. */
const closingBracket = (code: string, open: number): number | undefined => {
  let depth = 0
  for (let index = open; index < code.length; index++) {
    if ('([{'.includes(code[index])) depth++
    else if (')]}'.includes(code[index]) && --depth === 0) return index
  }
}

/** In masked code, the bracket that opens the one closing at `close`. */
const openingBracket = (code: string, close: number): number | undefined => {
  let depth = 0
  for (let index = close; index >= 0; index--) {
    if (')]}'.includes(code[index])) depth++
    else if ('([{'.includes(code[index]) && --depth === 0) return index
  }
}

// Keys that CEL can select with a dot: identifiers that are not reserved words.
const CEL_RESERVED = new Set(['as', 'break', 'const', 'continue', 'else', 'false', 'for', 'function', 'if', 'import', 'in', 'let', 'loop', 'namespace', 'null', 'package', 'return', 'true', 'var', 'void', 'while'])

/** Whether a dot can select `key`, as in `principal.metadata.team`. */
export const isCelSelectableKey = (key: string) => /^[A-Za-z_]\w*$/.test(key) && !CEL_RESERVED.has(key)

/** Decodes a literal body with the escapes CEL shares with JSON. */
export const decodeCelString = (body: string, quote: string) => {
  const json = body.replace(/\\.|"/g, (char) => {
    if (char === "\\'") return "'"
    if (char === '"') return quote === '"' ? char : '\\"'
    return char
  })
  try {
    return JSON.parse('"' + json + '"') as string
  } catch {
    return undefined
  }
}

// A string literal key; a raw one (`r"a\b"`) keeps its body as written.
const STRING_KEY = /^([rR]?)(["'])((?:\\.|(?!\2)[^\\])*)\2$/

const getCelIndexKey = (written: string): CelIndexKey => {
  const string = written.match(STRING_KEY)
  const value = string ? (string[1] ? string[3] : decodeCelString(string[3], string[2])) : undefined
  if (value !== undefined) return { kind: 'string', value }
  if (/^\d+$/.test(written)) return { kind: 'int', value: Number(written) }
  return { kind: 'expression' }
}

/**
 * Where the chain that ends at `end` starts, in masked code. Undefined when no
 * chain ends there: after an operator, a number or an unbalanced bracket.
 */
export const getCelChainStart = (code: string, end: number): number | undefined => {
  let index = skipCelSpaceBack(code, end)
  for (;;) {
    const last = code[index - 1]
    if (last === ']' || last === ')') {
      const open = openingBracket(code, index - 1)
      if (open === undefined) return
      const before = skipCelSpaceBack(code, open)
      const word = code.slice(0, before).match(NAME_BEFORE)?.[0]
      // An index or a call continues what precedes it; otherwise it opens a group or a list literal.
      if (!/[\w\])]/.test(code[before - 1] ?? '') || word === 'in') return open
      index = before
      continue
    }
    const name = code.slice(0, index).match(NAME_BEFORE)
    if (!name) return
    const start = index - name[0].length
    // Part of a number, as in `1e3`.
    if (/\w/.test(code[start - 1] ?? '')) return
    const dot = skipCelSpaceBack(code, start)
    if (code[dot - 1] !== '.') return start
    index = skipCelSpaceBack(code, dot - 1)
  }
}

/**
 * The chain that starts at `start` in `source`, and the offset where it ends.
 * A call or index left open ends the chain before it, as while typing
 * `principal.groups.exists(g, `. Undefined when no chain starts there.
 */
export const parseCelChain = (source: string, start = 0, code = maskCelLiterals(source)): { steps: CelChainStep[], end: number } | undefined => {
  const steps: CelChainStep[] = []
  let index = skipSpace(code, start)
  const first = code[index]
  if (first === '(' || first === '[') {
    const close = closingBracket(code, index)
    if (close === undefined) return
    steps.push(first === '('
      ? { kind: 'group', inner: source.slice(index + 1, close), start: index, end: close + 1 }
      : { kind: 'list', start: index, end: close + 1 })
    index = close + 1
  } else {
    const name = code.slice(index).match(NAME)?.[0]
    if (!name) return
    const end = index + name.length
    const paren = skipSpace(code, end)
    if (code[paren] === '(') {
      steps.push({ kind: 'call', name, method: false, start: index, end })
      const close = closingBracket(code, paren)
      if (close === undefined) return { steps, end }
      index = close + 1
    } else {
      steps.push({ kind: 'name', name, start: index, end })
      index = end
    }
  }
  for (;;) {
    const next = skipSpace(code, index)
    if (code[next] === '[') {
      const close = closingBracket(code, next)
      if (close === undefined) break
      // Masked code blanks a literal key, so measure the key on the source.
      const keyStart = skipSpace(source, next + 1)
      const keyEnd = Math.max(keyStart, skipCelSpaceBack(source, close))
      steps.push({ kind: 'index', key: getCelIndexKey(source.slice(keyStart, keyEnd)), start: next, end: close + 1, keyStart, keyEnd })
      index = close + 1
    } else if (code[next] === '.') {
      const nameStart = skipSpace(code, next + 1)
      const name = code.slice(nameStart).match(NAME)?.[0]
      if (!name) break
      const nameEnd = nameStart + name.length
      const paren = skipSpace(code, nameEnd)
      if (code[paren] !== '(') {
        steps.push({ kind: 'name', name, start: nameStart, end: nameEnd })
        index = nameEnd
        continue
      }
      steps.push({ kind: 'call', name, method: true, start: nameStart, end: nameEnd })
      const close = closingBracket(code, paren)
      if (close === undefined) return { steps, end: nameEnd }
      index = close + 1
    } else {
      break
    }
  }
  return { steps, end: index }
}

/** The steps of `chain` when all of it is one chain, as a receiver is. */
export const parseCelChainExact = (chain: string): CelChainStep[] | undefined => {
  const code = maskCelLiterals(chain)
  const parsed = parseCelChain(chain, 0, code)
  return parsed && skipSpace(code, parsed.end) === code.length ? parsed.steps : undefined
}

/** The variable a chain starts from, or undefined when it starts from a call, a group or a literal. */
export const getCelChainRoot = (chain: string): string | undefined => {
  const first = parseCelChainExact(chain)?.[0]
  return first?.kind === 'name' ? first.name : undefined
}
