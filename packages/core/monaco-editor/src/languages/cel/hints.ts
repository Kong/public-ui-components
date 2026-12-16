import { formatCelType, getCelIndexedType, getCelLocals, getCelMember, resolveCelSteps } from './catalog'
import type { CelKind, CelType } from './catalog'
import { isCelSelectableKey, parseCelChain, skipCelSpaceBack } from './chain'
import { CEL_ASSIGNMENT, compactCelSource, maskCelLiterals } from './tokens'

/**
 * A hint for the host to word: a `kind`, with the values its message needs. The
 * core kinds are `assignment`, `alias` (`typed`, `expected`), `unknown-field`
 * (`field`), `unknown-member` (`field`, `base`, `type`), `unguarded` (`field`)
 * and `dotted-index` (`field`, and `expected` when the key has a dotted form) for
 * an index on a dotted-only map or a namespace; plugins add their own.
 */
export interface CelHint {
  kind: string
  [value: string]: string
}

/** Offsets are UTF-16 offsets into the original expression, with an exclusive end. */
export interface CelDiagnostic {
  hint: CelHint
  range?: { start: number, end: number }
}

/**
 * A hint about a variable or field the kind does not supply. This is not CEL
 * validation: the server checks the expression when it is saved. The hint
 * catches what would otherwise fail only on save, or at runtime.
 */
export function* getCelDiagnostics(expression: string, kind: CelKind): Generator<CelDiagnostic> {
  const code = maskCelLiterals(expression)
  // CEL compares with `==`; a single `=` is not an operator.
  for (const { index } of code.matchAll(CEL_ASSIGNMENT)) {
    yield { hint: { kind: 'assignment' }, range: { start: index, end: index + 1 } }
  }
  for (const plugin of kind.plugins) {
    if (plugin.checkRanges) {
      yield* plugin.checkRanges(expression, code)
    } else {
      const hint = plugin.check?.(expression)
      if (hint) yield { hint }
    }
  }
  const guarded = new Set([...code.matchAll(/\bhas\s*\(\s*([A-Za-z_]\w*(?:\s*\.\s*\w+)*)\s*\)/g)].map(([, chain]) => chain.replace(/\s+/g, '')))
  // A chain from a name that is not itself a member of something else, as `missing` in `g . missing` is.
  paths: for (const { index: start } of code.matchAll(/(?<![\w.])[A-Za-z_]\w*/g)) {
    if (code[skipCelSpaceBack(code, start) - 1] === '.') continue
    const parsed = parseCelChain(expression, start, code)
    if (!parsed) continue
    const { steps } = parsed
    const [root] = steps
    // A global function: its arguments are chains of their own.
    if (root.kind !== 'name') continue
    const before = code.slice(0, start)
    const after = code.slice(parsed.end)
    if (steps.length === 1) {
      // A map literal key or a ternary branch, not a variable.
      if (/^\s*:/.test(after)) continue
      // A macro's first argument names a new variable.
      if (/\.\s*\w+\s*\(\s*$/.test(before) && /^\s*,/.test(after)) continue
    }
    // The dotted names from the root, as plugins check them: `http.headers.x_tenant`.
    const dottedEnd = steps.findIndex(step => step.kind !== 'name')
    const dotted = steps.slice(0, dottedEnd < 0 ? steps.length : dottedEnd)
    const segments = dotted.map(step => step.kind === 'name' ? step.name : '')

    const locals = getCelLocals(expression.slice(0, start), kind)
    const local = locals.get(root.name)
    if (!local) {
      for (const plugin of kind.plugins) {
        const hint = plugin.checkPath?.(segments)
        if (hint) {
          const key = dotted[segments.indexOf(hint.typed)]
          yield { hint, range: key ? { start: key.start, end: key.end } : { start, end: dotted[dotted.length - 1].end } }
          continue paths
        }
      }
      if (!kind.variables[root.name]) {
        if (kind.aliases[root.name]) yield { hint: { kind: 'alias', typed: root.name, expected: kind.aliases[root.name] }, range: { start: root.start, end: root.end } }
        continue
      }
    }

    /** The path up to the step at `index`, as written. */
    const written = (index: number) => compactCelSource(expression.slice(start, steps[index].end))
    let type: CelType = local ?? kind.variables[root.name]
    for (let index = 1; index < steps.length; index++) {
      const step = steps[index]
      const unknown = (field: string): CelHint => local
        ? { kind: 'unknown-member', field, base: written(index - 1), type: formatCelType(type) }
        : { kind: 'unknown-field', field }
      if (step.kind === 'name') {
        const field = written(index)
        const member = getCelMember(type, step.name)
        if (!member) {
          yield { hint: unknown(field), range: { start: step.start, end: step.end } }
          break
        }
        if (index < dotted.length && !local && type.kind === 'map' && type.guarded && !/\bhas\s*\(\s*$/.test(before) && !guarded.has(field)) {
          yield { hint: { kind: 'unguarded', field }, range: { start: step.start, end: step.end } }
        }
        type = member
      } else if (step.kind === 'index') {
        const base = written(index - 1)
        const key = step.key.kind === 'string' && isCelSelectableKey(step.key.value) ? step.key.value : undefined
        // A strict object has only its fields, so a literal key must name one; a computed key is unknown until runtime.
        if (type.kind === 'record' && step.key.kind !== 'expression' && !getCelIndexedType(type, step.key)) {
          yield { hint: unknown(key ? `${base}.${key}` : written(index)), range: { start: step.keyStart, end: step.keyEnd } }
          break
        }
        // Kong Gateway reads dotted-only maps and namespaces one dotted key at a time, so it rejects an index on them.
        if ((type.kind === 'map' && type.dotted) || (type.kind === 'record' && type.namespace)) {
          yield { hint: { kind: 'dotted-index', field: base, ...key ? { expected: `${base}.${key}` } : {} }, range: { start: step.start, end: step.end } }
        }
        // An index reads a key of a guarded map as the dot does, so it needs the same check.
        // A key a dot cannot select has no `has()` form, so it is left alone.
        if (!local && type.kind === 'map' && type.guarded && key && !/\bhas\s*\(\s*$/.test(before) && !guarded.has(`${base}.${key}`)) {
          yield { hint: { kind: 'unguarded', field: `${base}.${key}` }, range: { start: step.keyStart, end: step.keyEnd } }
        }
        const member = getCelIndexedType(type, step.key)
        if (!member) break
        type = member
      } else {
        // A method: check on from what it returns.
        const result = resolveCelSteps(steps.slice(0, index + 1), locals, kind)
        if (!result) break
        type = result
      }
    }
  }
}

/** First hint in priority order, for hosts that present a single message. */
export const getCelHint = (expression: string, kind: CelKind): CelHint | undefined =>
  getCelDiagnostics(expression, kind).next().value?.hint
