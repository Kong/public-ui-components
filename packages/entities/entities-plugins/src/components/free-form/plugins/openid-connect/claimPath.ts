import type { EmptyValue } from '@kong-ui-public/freeform'

/**
 * A claim path (`principals.principal_claim`, `principals.actors.sources[].claim`)
 * is a `string[]` in the schema but a single dot-separated text input on screen.
 * Both fields are the same shape, so both encode it the same way — shared here
 * rather than duplicated, so an escaping fix can never apply to only one of them.
 */

export function encodeClaimPath(claim: string[] | string | null | undefined): string {
  if (Array.isArray(claim) && claim.length > 0) {
    // Escape literal backslashes and dots within each part before joining
    return claim.map(part => part.replace(/[\\.]/g, m => `\\${m}`)).join('.')
  }
  if (typeof claim === 'string' && claim) {
    return claim
  }
  return ''
}

/**
 * Split on unescaped dots; `\.` and `\\` are escapes for literal dots/backslashes,
 * any other backslash is kept as-is.
 *
 * `emptyValue` is the form's configured empty-field sentinel (`getEmptyValue()`),
 * passed in because this module has no form context of its own.
 */
export function parseClaimPath(value: string, emptyValue: EmptyValue): string[] | EmptyValue {
  if (!value) return emptyValue
  const parts: string[] = []
  let current = ''
  for (let i = 0; i < value.length; i++) {
    const ch = value[i]
    if (ch === '\\' && (value[i + 1] === '.' || value[i + 1] === '\\')) {
      current += value[i + 1]
      i++
    } else if (ch === '.') {
      parts.push(current)
      current = ''
    } else {
      current += ch
    }
  }
  parts.push(current)
  const result = parts.map(part => part.trim()).filter(Boolean)
  // Unset rather than `[]`: the schema requires len_min 1 when the claim is present,
  // and an absent claim path already resolves to its own default (`sub` for the
  // principal claim, no actor for an actor source).
  return result.length > 0 ? result : emptyValue
}
