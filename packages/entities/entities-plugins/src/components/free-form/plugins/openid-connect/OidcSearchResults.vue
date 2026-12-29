<template>
  <section
    class="oidc-search-results"
    data-testid="oidc-search-results"
  >
    <div class="oidc-results-header">
      <h3 class="oidc-results-title">
        {{ COPY.title }}
      </h3>
      <span
        class="oidc-count-pill"
        data-testid="oidc-results-count"
      >{{ COPY.foundLabel(results.length) }}</span>
    </div>

    <p
      class="oidc-results-blurb"
      data-testid="oidc-results-status"
      role="status"
    >
      {{ COPY.blurb(query, results.length) }}
    </p>

    <div
      v-if="!results.length"
      class="oidc-results-empty"
      data-testid="oidc-results-empty"
    >
      {{ COPY.empty(query) }}
    </div>

    <ol
      v-else
      class="oidc-results-list"
    >
      <li
        v-for="result in results"
        :key="result.formPath"
        class="oidc-result-row"
        :data-testid="`oidc-result-${result.path}`"
      >
        <button
          class="oidc-result-button"
          type="button"
          @click="openField(result)"
        >
          <span class="oidc-result-tags">
            <span class="oidc-result-group-badge">
              <span
                aria-hidden="true"
                class="oidc-result-group-dot"
              />
              {{ groupLabel(result.groupId) }}
            </span>
            <span class="oidc-result-crumb">{{ subsectionTitle(result) }}</span>
            <!--
              Hidden leaves stay searchable (that is the point of search), so
              say why the field will not be visible when the group opens.
            -->
            <span
              v-if="result.hidden"
              class="oidc-result-hidden-tag"
              :data-testid="`oidc-result-hidden-${result.path}`"
            >{{ COPY.hiddenTag }}</span>
          </span>

          <span class="oidc-result-label">
            <span
              v-if="result.required"
              aria-hidden="true"
              class="oidc-result-required"
              :data-testid="`oidc-result-required-${result.path}`"
            >&bull;</span>
            <!--
              Built from `highlightRanges` offsets rather than a marked-up
              string: a user-supplied query must never reach `v-html`.
            -->
            <template
              v-for="(part, index) in highlightParts(result, 'label')"
              :key="index"
            >
              <mark
                v-if="part.marked"
                class="oidc-result-mark"
              >{{ part.text }}</mark>
              <template v-else>{{ part.text }}</template>
            </template>
          </span>

          <!--
            The ancestor path, not just the group: 85 of 352 leaves share a label
            and three of the six "Port" leaves share group *and* subsection
            (REDESIGN.md §7.4).
          -->
          <span
            class="oidc-result-path"
            :data-testid="`oidc-result-path-${result.path}`"
          >
            <template
              v-for="(part, index) in highlightParts(result, 'qualifiedLabel')"
              :key="index"
            >
              <mark
                v-if="part.marked"
                class="oidc-result-mark"
              >{{ part.text }}</mark>
              <template v-else>{{ part.text }}</template>
            </template>
          </span>
        </button>
      </li>
    </ol>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useFormShared } from '@kong-ui-public/freeform'
import { OIDC_GROUPS } from './taxonomy'
import { buildUnmappedGroup, matchField, searchFields, useOidcFieldIndex } from './useOidcFieldIndex'

import type { IndexedField, OidcFieldFilter, OidcFieldState } from './useOidcFieldIndex'

/**
 * The content pane while a query is active: a flat, ranked list of leaves, each
 * tagged with its group and its qualified ancestor path.
 *
 * Rows are navigational rather than inline editors — see the note on
 * `openField` below.
 */

const { filter, query } = defineProps<{
  query: string
  filter: OidcFieldFilter
}>()

const emit = defineEmits<{
  /** A row was opened: the layout selects the group and clears the query. */
  select: [groupId: string]
}>()

const COPY = {
  title: 'Results',
  foundLabel: (count: number) => `${count} found`,
  blurb: (query: string, count: number) =>
    `${count} ${count === 1 ? 'match' : 'matches'} for “${query}”, ranked, each tagged with its group. Select a result to open it in its group.`,
  empty: (query: string) => `No settings match “${query}”.`,
  hiddenTag: 'Unavailable with current settings',
} as const

const { searchableFields } = useOidcFieldIndex(() => filter)
const { reveal } = useFormShared()

const results = computed(() => searchFields(searchableFields.value, query))

// Includes the synthetic "Other settings" group, so a result for a key the
// taxonomy does not list yet is tagged with a real name rather than its raw id.
const groupLabels = new Map([...OIDC_GROUPS, buildUnmappedGroup([])].map(group => [group.id, group.label]))
const subsectionTitles = new Map(OIDC_GROUPS.flatMap(group =>
  group.subsections.map(subsection => [`${group.id}.${subsection.id}`, subsection.title]),
))

function groupLabel(groupId: string): string {
  return groupLabels.get(groupId) ?? groupId
}

function subsectionTitle(field: IndexedField): string {
  return subsectionTitles.get(`${field.groupId}.${field.subsectionId}`) ?? ''
}

/**
 * Splits `field`'s label or qualified path into marked/unmarked runs. `which`
 * picks the text; a run is only marked when that is the text the query matched,
 * so an ancestor match highlights the path and leaves the label plain.
 */
function highlightParts(field: OidcFieldState, which: 'label' | 'qualifiedLabel'): Array<{ text: string, marked: boolean }> {
  const text = field[which]
  const match = matchField(field, query)
  if (!match || match.on !== which) {
    return [{ text, marked: false }]
  }
  return [
    { text: text.slice(0, match.start), marked: false },
    { text: text.slice(match.start, match.end), marked: true },
    { text: text.slice(match.end), marked: false },
  ].filter(part => part.text.length > 0)
}

/**
 * Opening a result selects its group and asks the form to reveal the field.
 *
 * The handoff has results editable in place. That cannot be honoured for every
 * leaf: a field under an `array<record>` (`redis.sentinel_nodes.port`, three of
 * the six "Port" leaves) has no concrete data path until an item exists, so
 * `<Field>` has nothing to bind to. Rather than two kinds of row, every row
 * navigates. `reveal` is a no-op for a field the form cannot anchor.
 */
function openField(field: OidcFieldState): void {
  emit('select', field.groupId)
  reveal(field.formPath)
}
</script>

<style lang="scss" scoped>
.oidc-results-header {
  align-items: center;
  display: flex;
  gap: var(--kui-space-50, $kui-space-50);
  margin-bottom: var(--kui-space-20, $kui-space-20);
}

.oidc-results-title {
  color: var(--kui-color-text, $kui-color-text);
  font-size: var(--kui-font-size-60, $kui-font-size-60);
  font-weight: var(--kui-font-weight-bold, $kui-font-weight-bold);
  margin: 0;
}

.oidc-count-pill {
  background-color: var(--kui-color-background-neutral-weakest, $kui-color-background-neutral-weakest);
  border-radius: var(--kui-border-radius-round, $kui-border-radius-round);
  color: var(--kui-color-text-neutral-strong, $kui-color-text-neutral-strong);
  font-size: var(--kui-font-size-20, $kui-font-size-20);
  font-weight: var(--kui-font-weight-bold, $kui-font-weight-bold);
  padding: var(--kui-space-10, $kui-space-10) var(--kui-space-40, $kui-space-40);
}

.oidc-results-blurb {
  color: var(--kui-color-text-neutral-strong, $kui-color-text-neutral-strong);
  line-height: var(--kui-line-height-40, $kui-line-height-40);
  margin: 0 0 var(--kui-space-80, $kui-space-80);
  max-width: 640px;
}

.oidc-results-empty {
  border: var(--kui-border-width-10, $kui-border-width-10) dashed var(--kui-color-border, $kui-color-border);
  border-radius: var(--kui-border-radius-50, $kui-border-radius-50);
  color: var(--kui-color-text-neutral, $kui-color-text-neutral);
  padding: var(--kui-space-90, $kui-space-90);
  text-align: center;
}

.oidc-results-list {
  display: flex;
  flex-direction: column;
  list-style: none;
  margin: 0;
  padding: 0;
}

.oidc-result-row {
  border-bottom: var(--kui-border-width-10, $kui-border-width-10) solid var(--kui-color-border, $kui-color-border);
}

.oidc-result-button {
  background: none;
  border: none;
  border-radius: var(--kui-border-radius-40, $kui-border-radius-40);
  cursor: pointer;
  display: flex;
  flex-direction: column;
  font-family: var(--kui-font-family-text, $kui-font-family-text);
  gap: var(--kui-space-30, $kui-space-30);
  padding: var(--kui-space-60, $kui-space-60) var(--kui-space-40, $kui-space-40);
  text-align: left;
  transition: background-color 120ms cubic-bezier(0.2, 0.8, 0.2, 1);
  width: 100%;

  &:hover {
    // No brand-weakest token yet; see REDESIGN.md §3.7.
    background-color: color-mix(in srgb, var(--kui-color-brand, $kui-color-brand) 12%, var(--kui-color-background, $kui-color-background));
  }
}

.oidc-result-tags {
  align-items: center;
  display: flex;
  gap: var(--kui-space-40, $kui-space-40);
}

.oidc-result-group-badge {
  align-items: center;
  // No brand-weakest token yet; see REDESIGN.md §3.7.
  background-color: color-mix(in srgb, var(--kui-color-brand, $kui-color-brand) 25%, var(--kui-color-background, $kui-color-background));
  border-radius: var(--kui-border-radius-round, $kui-border-radius-round);
  color: var(--kui-color-text, $kui-color-text);
  display: inline-flex;
  font-size: var(--kui-font-size-10, $kui-font-size-10);
  font-weight: var(--kui-font-weight-bold, $kui-font-weight-bold);
  gap: var(--kui-space-30, $kui-space-30);
  padding: var(--kui-space-10, $kui-space-10) var(--kui-space-40, $kui-space-40);
}

.oidc-result-group-dot {
  background-color: var(--kui-color-background-inverse, $kui-color-background-inverse);
  border-radius: var(--kui-border-radius-circle, $kui-border-radius-circle);
  height: 5px;
  width: 5px;
}

.oidc-result-crumb {
  color: var(--kui-color-text-neutral, $kui-color-text-neutral);
  font-size: var(--kui-font-size-20, $kui-font-size-20);
  font-weight: var(--kui-font-weight-semibold, $kui-font-weight-semibold);
}

.oidc-result-label {
  align-items: center;
  color: var(--kui-color-text, $kui-color-text);
  display: flex;
  font-size: var(--kui-font-size-30, $kui-font-size-30);
  font-weight: var(--kui-font-weight-semibold, $kui-font-weight-semibold);
  gap: var(--kui-space-20, $kui-space-20);
}

.oidc-result-required {
  color: var(--kui-color-text-danger, $kui-color-text-danger);
  font-size: var(--kui-font-size-40, $kui-font-size-40);
  line-height: 1;
}

.oidc-result-mark {
  background-color: color-mix(in srgb, var(--kui-color-brand, $kui-color-brand) 35%, var(--kui-color-background, $kui-color-background));
  border-radius: var(--kui-border-radius-10, $kui-border-radius-10);
  color: var(--kui-color-text, $kui-color-text);
  padding: 0 var(--kui-space-10, $kui-space-10);
}

.oidc-result-path {
  color: var(--kui-color-text-neutral, $kui-color-text-neutral);
  font-size: var(--kui-font-size-20, $kui-font-size-20);
}

.oidc-result-hidden-tag {
  border: var(--kui-border-width-10, $kui-border-width-10) dashed var(--kui-color-border, $kui-color-border);
  border-radius: var(--kui-border-radius-round, $kui-border-radius-round);
  color: var(--kui-color-text-neutral, $kui-color-text-neutral);
  font-size: var(--kui-font-size-10, $kui-font-size-10);
  padding: var(--kui-space-10, $kui-space-10) var(--kui-space-40, $kui-space-40);
}
</style>
