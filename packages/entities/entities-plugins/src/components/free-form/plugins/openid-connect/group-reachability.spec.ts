import { describe, expect, it } from 'vitest'
import { buildFieldIndex } from './useOidcFieldIndex'
import {
  NEVER_RENDERED_KEYS,
  OIDC_GROUPS,
  PRINCIPALS_OWNED_KEYS,
  PRINCIPALS_SUBSECTION,
} from './taxonomy'
import schemaOidc from '../../../../../fixtures/schemas/oidc'

/**
 * The invariant the nav depends on: **a field is counted in the group it is
 * rendered in.** Break it and the UI lies in three places at once — the badge
 * promises fields the group does not show, the Modified chip reports a change
 * you cannot find, and a search result opens a group the field is not in.
 *
 * Two real bugs this pins down, both reported from a demo:
 *
 * - `auth_methods` is counted in Authentication but, when the guided principals
 *   UI applies, rendered inside Identity & provider. Editing session management
 *   showed "1" on Authentication and an empty Authentication pane.
 * - `principals` is listed under Authorization but never renders as a bare
 *   record, so its 14 leaves inflated that badge to 38 against 24 reachable.
 */

const configSchema = (schemaOidc as any).fields.find((f: any) => 'config' in f).config

/** Mirrors `OidcGroupView`: which group actually renders a given key. */
function rendersIn(key: string, showPrincipalsUi: boolean): string | null {
  if (!showPrincipalsUi && NEVER_RENDERED_KEYS.includes(key)) {
    // No bare-record UI and no guided section: unreachable on this host.
    return null
  }
  if (showPrincipalsUi && PRINCIPALS_OWNED_KEYS.includes(key)) {
    // Rendered by the pinned `PrincipalsSection`, not by its taxonomy entry.
    return PRINCIPALS_SUBSECTION.groupId
  }
  const owner = OIDC_GROUPS.find(group => group.subsections.some(s => s.fields.includes(key)))
  return owner?.id ?? null
}

/** Mirrors the runtime remap in `useOidcFieldIndex`. */
function attribute(field: { key: string, groupId: string }, showPrincipalsUi: boolean): string | null {
  if (!showPrincipalsUi && NEVER_RENDERED_KEYS.includes(field.key)) {
    return null
  }
  return showPrincipalsUi && PRINCIPALS_OWNED_KEYS.includes(field.key)
    ? PRINCIPALS_SUBSECTION.groupId
    : field.groupId
}

describe.each([false, true])('group reachability (principals UI: %s)', (showPrincipalsUi) => {
  const index = buildFieldIndex(configSchema)

  it('counts every leaf in the group that renders it', () => {
    const mismatched = index
      .map(field => ({
        key: field.key,
        path: field.path,
        countedIn: attribute(field, showPrincipalsUi),
        renderedIn: rendersIn(field.key, showPrincipalsUi),
      }))
      .filter(entry => entry.countedIn !== entry.renderedIn)

    expect(mismatched).toEqual([])
  })

  it('does not count a key that renders nowhere', () => {
    const phantom = index
      .filter(field => attribute(field, showPrincipalsUi) !== null)
      .filter(field => rendersIn(field.key, showPrincipalsUi) === null)
    expect(phantom.map(f => f.path)).toEqual([])
  })
})
