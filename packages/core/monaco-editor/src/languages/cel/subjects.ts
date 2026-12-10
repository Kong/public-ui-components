import { getCelElement, getCelLocals, resolveCelChain } from './catalog'
import type { CelKind, CelSubjectValue, CelType } from './catalog'
import { CEL_LITERALS_AND_COMMENTS, compactCelSource, endsInCelLiteral, maskCelLiterals } from './tokens'

/** The values a string with this `subject` can take, from the plugins that supply them. */
export const getCelSubjectValues = (kind: CelKind, subject: string): CelSubjectValue[] =>
  kind.plugins.flatMap(plugin => plugin.values?.(subject) ?? [])

// Keys that CEL can select with a dot: identifiers that are not reserved words.
const CEL_RESERVED = new Set(['as', 'break', 'const', 'continue', 'else', 'false', 'for', 'function', 'if', 'import', 'in', 'let', 'loop', 'namespace', 'null', 'package', 'return', 'true', 'var', 'void', 'while'])

/** The keys of a map with these `keys`, from the plugins that supply them. */
const getCelMapKeys = (kind: CelKind, source: string) =>
  kind.plugins.flatMap(plugin => plugin.keys?.(source) ?? []).sort((a, b) => a.key.localeCompare(b.key))

/** The keys of a map with these `keys` that CEL can select with a dot, from the plugins that supply them. */
export const getCelKeys = (kind: CelKind, source: string) =>
  getCelMapKeys(kind, source).filter(({ key }) => /^[A-Za-z_]\w*$/.test(key) && !CEL_RESERVED.has(key))

const CHAIN = '([A-Za-z_]\\w*(?:\\s*\\.\\s*[A-Za-z_]\\w*)*)'
// The chain must end there: not a method call, a deeper member or an index.
const CHAIN_END = '(?!\\s*[.(\\[\\w])'
const COMPARED_BEFORE = new RegExp(`(?<![\\w.])${CHAIN}\\s*[=!]=\\s*$`)
// A single `=`, which CEL does not have: people type it for `==`.
const ASSIGNED_BEFORE = new RegExp(`(?<![\\w.])${CHAIN}\\s*=\\s*$`)
const COMPARED_AFTER = new RegExp(`^\\s*[=!]=\\s*${CHAIN}${CHAIN_END}`)
const MEMBER_OF = new RegExp(`^\\s*in\\s+${CHAIN}${CHAIN_END}`)
// The receiver of an open index, as in `principal.metadata[`; it may index too.
const INDEXED_BEFORE = /(?<![\w.])([A-Za-z_]\w*(?:\[[^[\]]*\])*(?:\s*\.\s*[A-Za-z_]\w*(?:\[[^[\]]*\])*)*)\s*\[\s*$/

const subjectOf = (type: CelType | undefined) => type?.kind === 'string' ? type.subject : undefined

/**
 * The record kind that a value at `start..end` is compared with: the other side
 * of `==`/`!=`, or the list after `in`. Macro variables count, so the literal in
 * `principal.groups.exists(g, g.id == "…")` names a principal group.
 */
export const getCelComparedSubject = (source: string, start: number, end: number, kind: CelKind): string | undefined =>
  compared(source, start, end, kind)?.subject

/** As `getCelComparedSubject`, plus where a single `=` starts, to replace it with `==`. */
const compared = (source: string, start: number, end: number, kind: CelKind): { subject?: string, assignAt?: number } | undefined => {
  const before = source.slice(0, start)
  const after = source.slice(end)
  const locals = getCelLocals(before, kind)
  const resolve = (chain: string) => resolveCelChain(chain.replace(/\s+/g, ''), locals, kind)
  const left = before.match(COMPARED_BEFORE)?.[1]
  if (left) return { subject: subjectOf(resolve(left)) }
  const assigned = before.match(ASSIGNED_BEFORE)?.[1]
  if (assigned) return { subject: subjectOf(resolve(assigned)), assignAt: before.lastIndexOf('=') }
  const right = after.match(COMPARED_AFTER)?.[1]
  if (right) return { subject: subjectOf(resolve(right)) }
  const list = after.match(MEMBER_OF)?.[1]
  const listType = list ? resolve(list) : undefined
  if (listType) return { subject: subjectOf(getCelElement(listType)) }
}

/** The map with known keys that a value at `start` indexes, and its receiver as written. */
const indexedMap = (source: string, start: number, kind: CelKind) => {
  const before = maskCelLiterals(source.slice(0, start))
  const match = before.match(INDEXED_BEFORE)
  if (!match) return
  const type = resolveCelChain(match[1].replace(/\s+/g, ''), getCelLocals(before, kind), kind)
  // A dotted map cannot be indexed at all.
  if (type?.kind !== 'map' || !type.keys || type.dotted) return
  return { keys: type.keys, receiver: compactCelSource(source.slice(match.index, match.index! + match[1].length)) }
}

/** The string literal that contains `offset`, with its quote and decoded value. */
const literalAt = (source: string, offset: number) => {
  for (const token of source.matchAll(CEL_LITERALS_AND_COMMENTS)) {
    const end = token.index + token[0].length
    if (offset <= token.index) break
    if (offset > end) continue
    const text = token[0]
    const quote = text[0]
    // Only plain one-line strings; not comments, raw, byte or triple-quoted strings.
    if (!'"\''.includes(quote) || text.startsWith(quote.repeat(3)) || text.includes('\n')) return
    const closed = text.length > 1 && text.endsWith(quote) && !text.endsWith('\\' + quote)
    // The cursor right after a closing quote is outside the literal.
    if (closed && offset === end) return
    return { start: token.index, end, quote, closed, body: text.slice(1, closed ? -1 : undefined) }
  }
}

/** Decodes a literal body with the escapes CEL shares with JSON. */
const decode = (body: string, quote: string) => {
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

const quoteAs = (value: string, quote: string) =>
  quote === "'" ? `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'` : JSON.stringify(value)

export interface CelSubjectSuggestion {
  label: string
  detail: string
  insertText: string
  /** Text Monaco filters on: what the user typed, including the quote. */
  filterText: string
  /** The source range to replace. */
  start: number
  end: number
}

/**
 * Values to suggest at `offset`: inside a string literal compared with a record
 * variable, or where that literal would start, after `consumer.username == `.
 * After a single `=` (`consumer.id = `), a value also corrects it to `==`.
 * In an index of a map with known keys, as in `principal.metadata["`, its keys,
 * including those a dot cannot select, such as `team.name`.
 * `inLiteral` is true when the cursor is in a literal, where nothing else applies.
 */
export const getCelSubjectSuggestions = (source: string, offset: number, kind: CelKind) => {
  const literal = literalAt(source, offset)
  if (!literal && endsInCelLiteral(source.slice(0, offset))) return { suggestions: [], inLiteral: true }
  let start = offset
  let end = offset
  let quote = '"'
  let typed = ''
  if (literal) {
    ;({ start, end, quote } = literal)
    typed = source.slice(start + 1, offset)
  } else {
    // A value typed without quotes yet, as in `consumer.username == al`.
    const word = source.slice(0, offset).match(/[\w-]*$/)![0]
    start = offset - word.length
    end = offset + (source.slice(offset).match(/^[\w-]*/)![0].length)
    typed = word
  }
  const { subject, assignAt } = compared(source, start, end, kind) ?? {}
  // Replace from the `=` on, so the operator becomes `==`; Monaco filters on all the text it replaces.
  const from = assignAt ?? start
  const typedBefore = source.slice(from, offset - typed.length)
  const suggestions: CelSubjectSuggestion[] = []
  for (const { value, name, id } of subject ? getCelSubjectValues(kind, subject) : []) {
    // A value can be found by typing any part of its name or of the value itself.
    const match = [name, value].find(candidate => candidate.toLowerCase().includes(typed.toLowerCase()))
    if (match === undefined) continue
    suggestions.push({
      label: name,
      detail: name === value ? id : value,
      insertText: (assignAt === undefined ? '' : '== ') + quoteAs(value, quote),
      filterText: typedBefore + match,
      start: from, end,
    })
  }
  const index = indexedMap(source, start, kind)
  for (const { key, types } of index ? getCelMapKeys(kind, index.keys) : []) {
    if (!key.toLowerCase().includes(typed.toLowerCase())) continue
    const insertText = quoteAs(key, quote)
    suggestions.push({ label: key, detail: `${index!.receiver}[${insertText}] · ${types.join(' | ')}`, insertText, filterText: typedBefore + key, start, end })
  }
  return { suggestions, inLiteral: !!literal }
}

/** The record a hovered string literal names, if it is compared with a record variable. */
export const getCelHoveredSubject = (source: string, offset: number, kind: CelKind) => {
  const literal = literalAt(source, offset)
  if (!literal?.closed) return
  const subject = getCelComparedSubject(source, literal.start, literal.end, kind)
  const value = subject && decode(literal.body, literal.quote)
  const match = value === undefined ? undefined : getCelSubjectValues(kind, subject!).find(item => item.value === value)
  if (match) return { subject: match, start: literal.start, end: literal.end }
}
