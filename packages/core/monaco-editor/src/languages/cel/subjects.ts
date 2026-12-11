import { formatCelType, getCelElement, getCelLocals, resolveCelChain } from './catalog'
import type { CelKind, CelSubjectValue, CelType } from './catalog'
import { decodeCelString, getCelChainStart, isCelSelectableKey, parseCelChain, skipCelSpaceBack } from './chain'
import { CEL_LITERALS_AND_COMMENTS, compactCelSource, endsInCelLiteral, maskCelLiterals } from './tokens'

/** The values a string with this `subject` can take, from the plugins that supply them. */
export const getCelSubjectValues = (kind: CelKind, subject: string): CelSubjectValue[] =>
  kind.plugins.flatMap(plugin => plugin.values?.(subject) ?? [])

/** The keys of a map with these `keys`, from the plugins that supply them. */
const getCelMapKeys = (kind: CelKind, source: string) =>
  kind.plugins.flatMap(plugin => plugin.keys?.(source) ?? []).sort((a, b) => a.key.localeCompare(b.key))

/** The keys of a map with these `keys` that CEL can select with a dot, from the plugins that supply them. */
export const getCelKeys = (kind: CelKind, source: string) =>
  getCelMapKeys(kind, source).filter(({ key }) => isCelSelectableKey(key))

const subjectOf = (type: CelType | undefined) => type?.kind === 'string' ? type.subject : undefined

/** The chain that ends where `operator` matches at the end of `before`, as written. */
const chainBefore = (before: string, operator: RegExp) => {
  const code = maskCelLiterals(before)
  const match = code.match(operator)
  if (!match) return
  const start = getCelChainStart(code, match.index!)
  return start === undefined ? undefined : compactCelSource(before.slice(start, match.index))
}

/** The variable chain that follows where `operator` matches at the start of `after`, as written. */
const chainAfter = (after: string, operator: RegExp) => {
  const match = maskCelLiterals(after).match(operator)
  const parsed = match ? parseCelChain(after, match[0].length) : undefined
  return parsed?.steps[0].kind === 'name' ? compactCelSource(after.slice(match![0].length, parsed.end)) : undefined
}

/**
 * The record kind that a value at `start..end` is compared with: the other side
 * of `==`/`!=`, or the list after `in`. Macro variables and indexes count, so the
 * literals in `principal.groups.exists(g, g.id == "…")` and
 * `principal.groups[0].id == "…"` name a principal group.
 */
export const getCelComparedSubject = (source: string, start: number, end: number, kind: CelKind): string | undefined =>
  compared(source, start, end, kind)?.subject

/** As `getCelComparedSubject`, plus where a single `=` starts, to replace it with `==`. */
const compared = (source: string, start: number, end: number, kind: CelKind): { subject?: string, assignAt?: number } | undefined => {
  const before = source.slice(0, start)
  const after = source.slice(end)
  const locals = getCelLocals(before, kind)
  const resolve = (chain: string | undefined) => chain === undefined ? undefined : resolveCelChain(chain, locals, kind)
  const left = chainBefore(before, /[=!]=\s*$/)
  if (left) return { subject: subjectOf(resolve(left)) }
  // A single `=`, which CEL does not have: people type it for `==`.
  const assigned = chainBefore(before, /(?<![=!<>])=\s*$/)
  if (assigned) return { subject: subjectOf(resolve(assigned)), assignAt: before.lastIndexOf('=') }
  const right = chainAfter(after, /^\s*[=!]=\s*/)
  if (right) return { subject: subjectOf(resolve(right)) }
  const listType = resolve(chainAfter(after, /^\s*in\s+/))
  if (listType) return { subject: subjectOf(getCelElement(listType)) }
}

/**
 * The keys an index at `start` can take, and its receiver as written: the known
 * keys of an open map, or the fields of a strict object.
 */
const indexKeys = (source: string, start: number, kind: CelKind) => {
  const before = source.slice(0, start)
  const code = maskCelLiterals(before)
  const bracket = skipCelSpaceBack(code, code.length)
  if (code[bracket - 1] !== '[') return
  // Past a complete key, as in `principal.metadata["team" `, the index takes no other.
  if (/\S/.test(before.slice(bracket))) return
  const chainStart = getCelChainStart(code, bracket - 1)
  if (chainStart === undefined) return
  const receiver = compactCelSource(before.slice(chainStart, bracket - 1))
  const type = resolveCelChain(receiver, getCelLocals(before, kind), kind)
  if (type?.kind === 'record') return { receiver, keys: Object.entries(type.fields).map(([key, field]) => ({ key, types: [formatCelType(field)] })) }
  if (type?.kind === 'map' && type.keys) return { receiver, keys: getCelMapKeys(kind, type.keys) }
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
 * In an index, the keys it can take: the known keys of a map, as in `principal.metadata["`,
 * including those a dot cannot select, such as `team.name`, or the fields of a strict object.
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
  const index = indexKeys(source, start, kind)
  for (const { key, types } of index?.keys ?? []) {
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
  const value = subject && decodeCelString(literal.body, literal.quote)
  const match = value === undefined ? undefined : getCelSubjectValues(kind, subject!).find(item => item.value === value)
  if (match) return { subject: match, start: literal.start, end: literal.end }
}
