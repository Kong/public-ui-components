const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Returns the entity ID, in lower case, to look up when a Konnect list search query is a whole UUID.
 *
 * Konnect lists fetch `/{entity}/{id}` directly for such a query rather than searching by
 * name: `/search` can't partially match an ID, and its index lags behind new entities.
 */
export const getIdLookupQuery = (query?: string | null): string | undefined => {
  const value = query?.trim()

  return value && UUID_PATTERN.test(value) ? value.toLowerCase() : undefined
}
