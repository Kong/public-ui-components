import { describe, expect, it } from 'vitest'
import {
  FIELDS_NOT_IN_FIXTURE,
  GENERAL_VIRTUAL_FIELDS,
  OIDC_FIELD_INDEX,
  OIDC_GROUPS,
  OIDC_LABEL_OVERRIDES,
} from './taxonomy'
import schemaOidc from '../../../../../fixtures/schemas/oidc'

/**
 * The taxonomy's contract: the redesign's left nav is only trustworthy if
 * *every* field the schema renders is reachable from exactly one nav item. A
 * field missing from the taxonomy would be invisible in the form; a field
 * listed twice would render twice and bind the same value in two places.
 *
 * These tests are the guard the handoff's open question 4 asks for ("validate
 * the 8-group taxonomy against the real schema"). When the gateway adds a
 * field, the first of these to fail tells you exactly which bucket is missing
 * an entry.
 */

const configSchema = (schemaOidc as any).fields
  .find((field: Record<string, any>) => 'config' in field)
  .config as { fields: Array<Record<string, any>>, shorthand_fields?: Array<Record<string, any>> }

/** Top-level `config.*` field names, in schema order. */
const schemaFieldNames: string[] = configSchema.fields.map(field => Object.keys(field)[0])

/** Deprecated aliases the backend keeps in sync; they are not rendered. */
const shorthandFieldNames = new Set(
  (configSchema.shorthand_fields ?? []).map(field => Object.keys(field)[0]),
)

const generalGroup = OIDC_GROUPS.find(group => group.id === 'general')!
const oidcGroups = OIDC_GROUPS.filter(group => group.section === 'oidc')

/** Every field key the taxonomy claims, with duplicates preserved. */
const taxonomyFieldKeys = OIDC_GROUPS.flatMap(group => group.subsections.flatMap(subsection => subsection.fields))
const oidcFieldKeys = oidcGroups.flatMap(group => group.subsections.flatMap(subsection => subsection.fields))

describe('OIDC taxonomy', () => {
  describe('structure', () => {
    it('has unique group ids', () => {
      const ids = OIDC_GROUPS.map(group => group.id)
      expect(ids).toEqual([...new Set(ids)])
    })

    it('has subsection ids unique within each group', () => {
      for (const group of OIDC_GROUPS) {
        const ids = group.subsections.map(subsection => subsection.id)
        expect(ids, `group "${group.id}"`).toEqual([...new Set(ids)])
      }
    })

    it('gives every group a label and a blurb', () => {
      for (const group of OIDC_GROUPS) {
        expect(group.label, `group "${group.id}"`).toBeTruthy()
        expect(group.blurb, `group "${group.id}"`).toBeTruthy()
      }
    })

    it('leaves no subsection empty', () => {
      for (const group of OIDC_GROUPS) {
        for (const subsection of group.subsections) {
          expect(subsection.fields.length, `${group.id}/${subsection.id}`).toBeGreaterThan(0)
        }
      }
    })

    it('keeps exactly one General group, in the general nav section', () => {
      const generalSection = OIDC_GROUPS.filter(group => group.section === 'general')
      expect(generalSection.map(group => group.id)).toEqual(['general'])
    })
  })

  describe('field assignment', () => {
    it('assigns each field to exactly one group and subsection', () => {
      const seen = new Map<string, string[]>()
      for (const group of OIDC_GROUPS) {
        for (const subsection of group.subsections) {
          for (const field of subsection.fields) {
            seen.set(field, [...(seen.get(field) ?? []), `${group.id}/${subsection.id}`])
          }
        }
      }
      const duplicated = [...seen.entries()].filter(([, locations]) => locations.length > 1)
      expect(duplicated, 'fields claimed by more than one subsection').toEqual([])
    })

    it('covers every renderable config field in the schema', () => {
      const claimed = new Set(oidcFieldKeys)
      const missing = schemaFieldNames.filter(name => !claimed.has(name))
      expect(missing, 'config fields with no group — they would not render at all').toEqual([])
    })

    it('claims no field the schema does not have', () => {
      const known = new Set([...schemaFieldNames, ...FIELDS_NOT_IN_FIXTURE])
      const unknown = oidcFieldKeys.filter(key => !known.has(key))
      expect(unknown, 'taxonomy keys with no matching schema field — a typo or a removed field').toEqual([])
    })

    it('does not list deprecated shorthand aliases, which never render', () => {
      // `consumer_claim` and `credential_claim` are the exception: they are
      // lifted back into `config.fields` for pre-2.3 AI Gateway runtimes
      // (see credentialClaimRuntimeSwap.ts), so they do render there.
      const liftedForLegacyRuntimes = new Set(['consumer_claim', 'credential_claim'])
      const listed = oidcFieldKeys.filter(key => shorthandFieldNames.has(key) && !liftedForLegacyRuntimes.has(key))
      expect(listed).toEqual([])
    })

    it('indexes every field key', () => {
      expect(OIDC_FIELD_INDEX.size).toBe(new Set(taxonomyFieldKeys).size)
      expect(OIDC_FIELD_INDEX.get('issuer')).toEqual({ groupId: 'identity', subsectionId: 'provider' })
      expect(OIDC_FIELD_INDEX.get('logout_revoke')).toEqual({ groupId: 'logout', subsectionId: 'revocation' })
    })
  })

  describe('gateway entity checks', () => {
    // The gateway ships cross-field constraints in `config.entity_checks`, and
    // they survive into the schema the form receives. A `mutually_exclusive`
    // pair whose fields sit in different nav groups is unusable: the user sets
    // one, saves, and gets an error about a field that was never on screen.
    // Keeping both ends in the same subsection is the minimum; the framework's
    // EntityChecksAlert then has somewhere to render.
    const mutuallyExclusive: string[][] = (configSchema as any).entity_checks
      ?.map((check: Record<string, any>) => check.mutually_exclusive)
      .filter(Boolean) ?? []

    it('finds the schema mutually-exclusive checks', () => {
      // Guards the test itself: if the API stops sending entity_checks, the
      // assertions below would silently pass over an empty list.
      expect(mutuallyExclusive.length).toBeGreaterThan(0)
    })

    it.each(mutuallyExclusive)('keeps mutually exclusive fields together: %s', (...fields: string[]) => {
      const locations = fields.map((field) => {
        const entry = OIDC_FIELD_INDEX.get(field)
        return entry ? `${entry.groupId}/${entry.subsectionId}` : `UNMAPPED:${field}`
      })
      expect(new Set(locations).size, `${fields.join(' ⊕ ')} are spread across ${locations.join(', ')}`).toBe(1)
    })
  })

  describe('General group', () => {
    it('holds only plugin-framework fields, not config fields', () => {
      const configFields = new Set(schemaFieldNames)
      const generalFields = generalGroup.subsections.flatMap(subsection => subsection.fields)
      const leaked = generalFields.filter(field => configFields.has(field))
      expect(leaked, 'config fields placed in the General group').toEqual([])
    })

    it('covers the root fields the layout owns today', () => {
      // These are the fields StandardLayout renders in its Plugin Scope and
      // General Info steps. The redesign moves them into the General nav item,
      // so any field dropped here would disappear from the form.
      const ownedByStandardLayout = ['enabled', 'instance_name', 'tags', 'protocols', 'condition']
      const generalFields = new Set(generalGroup.subsections.flatMap(subsection => subsection.fields))
      for (const field of [...ownedByStandardLayout, ...GENERAL_VIRTUAL_FIELDS]) {
        expect(generalFields.has(field), `General group is missing "${field}"`).toBe(true)
      }
    })
  })

  describe('label overrides', () => {
    it('only overrides fields the taxonomy knows about', () => {
      const claimed = new Set(oidcFieldKeys)
      const unknown = Object.keys(OIDC_LABEL_OVERRIDES)
        // Nested paths are keyed by their root field.
        .map(path => path.split('.')[0])
        .filter(root => !claimed.has(root))
      expect(unknown, 'label overrides for fields that are not in the taxonomy').toEqual([])
    })

    it('produces a non-empty label for every override', () => {
      for (const [path, label] of Object.entries(OIDC_LABEL_OVERRIDES)) {
        expect(label.trim(), `override for "${path}"`).toBeTruthy()
      }
    })
  })
})
