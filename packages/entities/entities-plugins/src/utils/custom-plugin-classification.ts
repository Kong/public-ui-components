// Detects whether a Lua custom plugin schema sets the `classification` field attribute.
// Data planes earlier than Kong Gateway 3.17 can't load such a schema, so the custom plugin
// form warns the author when a streamed or installed plugin uses it.

const CLASSIFICATION = 'classification'

// Opening long bracket: `[[`, `[=[`, `[==[`, ...
const LONG_BRACKET_OPEN = /^\[(=*)\[/

const readLongBracket = (source: string, start: number): { content: string, end: number } | null => {
  const match = LONG_BRACKET_OPEN.exec(source.slice(start))

  if (!match) {
    return null
  }

  const close = `]${match[1]}]`
  const contentStart = start + match[0].length
  const closeIndex = source.indexOf(close, contentStart)
  const end = closeIndex === -1 ? source.length : closeIndex + close.length

  return {
    content: source.slice(contentStart, closeIndex === -1 ? source.length : closeIndex),
    end,
  }
}

const readQuotedString = (source: string, start: number): { content: string, end: number } => {
  const quote = source[start]
  let content = ''
  let i = start + 1

  while (i < source.length && source[i] !== quote && source[i] !== '\n') {
    if (source[i] === '\\' && i + 1 < source.length) {
      content += source[i] + source[i + 1]
      i += 2
    } else {
      content += source[i]
      i += 1
    }
  }

  return { content, end: Math.min(i + 1, source.length) }
}

/**
 * Removes Lua comments and replaces every string literal with `""`, keeping only a literal
 * `"classification"` so that `["classification"] = ...` table keys remain detectable.
 */
export const stripLuaCommentsAndStrings = (source: string): string => {
  let output = ''
  let i = 0

  while (i < source.length) {
    const char = source[i]

    if (char === '-' && source[i + 1] === '-') {
      const longComment = readLongBracket(source, i + 2)

      if (longComment) {
        i = longComment.end
      } else {
        const newline = source.indexOf('\n', i)
        i = newline === -1 ? source.length : newline
      }
      output += ' '
      continue
    }

    if (char === '"' || char === '\'') {
      const { content, end } = readQuotedString(source, i)
      output += content === CLASSIFICATION ? `"${CLASSIFICATION}"` : '""'
      i = end
      continue
    }

    if (char === '[') {
      const longString = readLongBracket(source, i)

      if (longString) {
        output += longString.content === CLASSIFICATION ? `"${CLASSIFICATION}"` : '""'
        i = longString.end
        continue
      }
    }

    output += char
    i += 1
  }

  return output
}

// A table field keyed `classification`, e.g. `{ type = "string", classification = X }`
// or `{ ["classification"] = X }`. `==` comparisons are excluded, and so are table values:
// the attribute is always a tier string, so `classification = { type = "string" }` declares a field
// named classification.
const CLASSIFICATION_FIELD = /[{,;]\s*(?:classification|\[\s*"classification"\s*\])\s*=(?!=)(?!\s*\{)/

export const schemaUsesClassification = (schema: string | null | undefined): boolean => {
  if (!schema || !schema.includes(CLASSIFICATION)) {
    return false
  }

  return CLASSIFICATION_FIELD.test(stripLuaCommentsAndStrings(schema))
}
