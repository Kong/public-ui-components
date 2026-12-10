// CEL string literals (with raw/bytes prefixes) and `//` comments. CEL has no block comments.
// An unterminated literal or comment runs to the end of the source.
export const CEL_LITERALS_AND_COMMENTS = /\/\/[^\n]*|(?:[rRbB]{1,2})?(?:"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\[\s\S]|[^"\\])*(?:"|$)|'(?:\\[\s\S]|[^'\\])*(?:'|$))/g

/** Blank literals and comments, keeping offsets. */
export const maskCelLiterals = (source: string) =>
  source.replace(CEL_LITERALS_AND_COMMENTS, token => ' '.repeat(token.length))

/** `source` without whitespace or comments, keeping its literals: `a [ "b c" ]` becomes `a["b c"]`. */
export const compactCelSource = (source: string) =>
  source.replace(new RegExp(`${CEL_LITERALS_AND_COMMENTS.source}|\\s+`, 'g'), token => /^(?:\s|\/\/)/.test(token) ? '' : token)

/** Matches lone equals signs after literals and comments have been masked. */
export const CEL_ASSIGNMENT = /(?<![=!<>])=(?!=)/g

/** Whether the end of `before` is inside a literal or comment. */
export const endsInCelLiteral = (before: string) => {
  // A token that reaches past a sentinel character is still open at the cursor.
  const probe = before + '\0'
  return [...probe.matchAll(CEL_LITERALS_AND_COMMENTS)].some(token => token.index + token[0].length === probe.length)
}
