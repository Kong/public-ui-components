<template>
  <aside
    class="oidc-nav-rail"
    data-testid="oidc-nav-rail"
  >
    <div class="oidc-rail-search">
      <label
        class="oidc-visually-hidden"
        :for="searchInputId"
      >
        {{ COPY.searchLabel }}
      </label>
      <KInput
        :id="searchInputId"
        data-testid="oidc-search-input"
        :model-value="searchQuery"
        :placeholder="searchPlaceholder"
        @update:model-value="(value: string | number) => emit('update:searchQuery', String(value))"
      >
        <template #before>
          <SearchIcon
            decorative
            :size="`var(--kui-icon-size-30, ${KUI_ICON_SIZE_30})`"
          />
        </template>
      </KInput>
    </div>

    <div
      :aria-label="COPY.filterLabel"
      class="oidc-rail-filters"
      role="radiogroup"
    >
      <button
        v-for="chip in FILTER_CHIPS"
        :key="chip.value"
        :aria-checked="filter === chip.value"
        class="oidc-filter-chip"
        :class="{ 'oidc-filter-chip-active': filter === chip.value }"
        :data-testid="`oidc-filter-${chip.value}`"
        role="radio"
        type="button"
        @click="emit('update:filter', chip.value)"
      >
        {{ chip.label }}
      </button>
    </div>

    <!--
      Below the rail's breakpoint the nav collapses into this select, which sits
      above the content pane because the rail stacks on top of it (REDESIGN.md §3.8).
    -->
    <div class="oidc-rail-select">
      <KSelect
        :items="selectItems"
        :label="COPY.navLabel"
        :model-value="activeGroupId"
        @update:model-value="handleSelectGroup"
      />
    </div>

    <nav
      :aria-label="COPY.navLabel"
      class="oidc-rail-nav"
    >
      <div
        v-for="section in navSections"
        :key="section.id"
        class="oidc-nav-section"
      >
        <p class="oidc-nav-section-label">
          {{ section.label }}
        </p>
        <div class="oidc-nav-items">
          <button
            v-for="group in section.groups"
            :key="group.id"
            :aria-current="group.id === activeGroupId && !isSearching ? 'true' : undefined"
            class="oidc-nav-item"
            :class="{
              'oidc-nav-item-active': group.id === activeGroupId && !isSearching,
              'oidc-nav-item-dimmed': isSearching && badgeCount(group.id) === 0,
            }"
            :data-testid="`oidc-nav-${group.id}`"
            type="button"
            @click="emit('update:activeGroupId', group.id)"
          >
            <span class="oidc-nav-item-label">
              <span
                aria-hidden="true"
                class="oidc-nav-item-dot"
              />
              {{ group.label }}
            </span>
            <span
              class="oidc-nav-item-badge"
              :data-testid="`oidc-nav-badge-${group.id}`"
            >{{ badgeCount(group.id) }}</span>
          </button>
        </div>
      </div>
    </nav>
  </aside>
</template>

<script setup lang="ts">
import { computed, useId } from 'vue'
import { KInput, KSelect } from '@kong/kongponents'
import { SearchIcon } from '@kong/icons'
import { KUI_ICON_SIZE_30 } from '@kong/design-tokens'
import { OIDC_GROUPS } from './taxonomy'
import { buildUnmappedGroup, countByGroup, searchFields, useGeneralFieldCount, useOidcFieldIndex } from './useOidcFieldIndex'
import type { OidcFieldFilter } from './useOidcFieldIndex'

/**
 * The left rail of the grouped OIDC layout: search, the All/Modified/Required
 * chips and the two nav sections with a leaf count per group.
 *
 * The counts come from `useOidcFieldIndex`, which only walks `config` — the
 * General group's fields live at the root of the plugin entity, so its count is
 * handed in by the layout that renders them (`generalCount`).
 */

const {
  activeGroupId,
  filter,
  generalFields,
  searchQuery,
} = defineProps<{
  activeGroupId: string
  searchQuery: string
  filter: OidcFieldFilter
  /** Rendered General-group field names; the config-only index cannot see them. */
  generalFields: string[]
}>()

const emit = defineEmits<{
  'update:activeGroupId': [groupId: string]
  'update:searchQuery': [query: string]
  'update:filter': [filter: OidcFieldFilter]
}>()

// Copy lives here rather than in `en.json`: the group labels and blurbs this
// layout renders are already plain strings in `taxonomy.ts`, and the redesign is
// behind a feature flag. Move the whole set into i18n when the flag comes out.
const COPY = {
  searchLabel: 'Search settings',
  searchPlaceholderTemplate: (count: number) => `Search all ${count} settings`,
  filterLabel: 'Filter settings',
  navLabel: 'Configuration groups',
  sections: {
    general: 'General',
    oidc: 'OIDC configuration',
  },
} as const

const FILTER_CHIPS: Array<{ value: OidcFieldFilter, label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'modified', label: 'Modified' },
  { value: 'required', label: 'Required' },
]

const navSections = computed(() => [
  { id: 'general', label: COPY.sections.general, groups: groups.value.filter(group => group.section === 'general') },
  { id: 'oidc', label: COPY.sections.oidc, groups: groups.value.filter(group => group.section === 'oidc') },
])

const searchInputId = useId()

const { filteredCountsByGroup, searchableFields, unmappedKeys, visibleCount } = useOidcFieldIndex(() => filter)

/** The taxonomy's groups, plus "Other settings" when the schema needs it. */
const groups = computed(() => unmappedKeys.value.length
  ? [...OIDC_GROUPS, buildUnmappedGroup(unmappedKeys.value)]
  : OIDC_GROUPS)

const generalCount = useGeneralFieldCount(() => generalFields, () => filter)

const isSearching = computed(() => searchQuery.trim().length > 0)

/** `groupId → match count`, recomputed only while a query is active. */
const matchCountsByGroup = computed(() => isSearching.value
  ? countByGroup(searchFields(searchableFields.value, searchQuery))
  : {})

function badgeCount(groupId: string): number {
  if (groupId === 'general') {
    // General holds the plugin-framework fields, which search does not cover.
    return isSearching.value ? 0 : generalCount.value
  }
  const counts = isSearching.value ? matchCountsByGroup.value : filteredCountsByGroup.value
  return counts[groupId] ?? 0
}

const searchPlaceholder = computed(() => COPY.searchPlaceholderTemplate(visibleCount.value))

const selectItems = computed(() => groups.value.map(group => ({
  label: `${group.label} (${badgeCount(group.id)})`,
  value: group.id,
})))

/**
 * `KSelect` re-emits its model value whenever its items change, and the item
 * labels carry the counts — so every keystroke would otherwise re-announce a
 * selection, and an empty re-emit would reset the active group *and* clear the
 * query. Only forward a real change to a known group.
 */
function handleSelectGroup(value: string | number | null | undefined): void {
  const groupId = String(value ?? '')
  if (!groupId || groupId === activeGroupId) {
    return
  }
  emit('update:activeGroupId', groupId)
}
</script>

<style lang="scss" scoped>
.oidc-nav-rail {
  background-color: var(--kui-color-background-neutral-weakest, $kui-color-background-neutral-weakest);
  border-right: var(--kui-border-width-10, $kui-border-width-10) solid var(--kui-color-border, $kui-color-border);
  flex: none;
  padding: var(--kui-space-60, $kui-space-60) var(--kui-space-50, $kui-space-50);
  width: 296px;
}

.oidc-rail-search {
  margin-bottom: var(--kui-space-50, $kui-space-50);
}

.oidc-rail-filters {
  display: flex;
  gap: var(--kui-space-30, $kui-space-30);
  margin-bottom: var(--kui-space-50, $kui-space-50);
}

.oidc-filter-chip {
  background-color: var(--kui-color-background, $kui-color-background);
  border: var(--kui-border-width-10, $kui-border-width-10) solid var(--kui-color-border, $kui-color-border);
  border-radius: var(--kui-border-radius-round, $kui-border-radius-round);
  color: var(--kui-color-text-neutral-strong, $kui-color-text-neutral-strong);
  cursor: pointer;
  font-family: var(--kui-font-family-text, $kui-font-family-text);
  font-size: var(--kui-font-size-20, $kui-font-size-20);
  font-weight: var(--kui-font-weight-bold, $kui-font-weight-bold);
  padding: var(--kui-space-20, $kui-space-20) var(--kui-space-50, $kui-space-50);
  transition: background-color 120ms cubic-bezier(0.2, 0.8, 0.2, 1), color 120ms cubic-bezier(0.2, 0.8, 0.2, 1);

  &:hover {
    background-color: var(--kui-color-background-neutral-weaker, $kui-color-background-neutral-weaker);
  }
}

.oidc-filter-chip-active {
  background-color: var(--kui-color-background-inverse, $kui-color-background-inverse);
  border-color: var(--kui-color-border-neutral-strongest, $kui-color-border-neutral-strongest);
  color: var(--kui-color-brand, $kui-color-brand);

  &:hover {
    background-color: var(--kui-color-background-inverse, $kui-color-background-inverse);
  }
}

.oidc-rail-select {
  display: none;
}

.oidc-rail-nav {
  display: flex;
  flex-direction: column;
  gap: var(--kui-space-60, $kui-space-60);
}

.oidc-nav-section-label {
  color: var(--kui-color-text-neutral, $kui-color-text-neutral);
  font-size: var(--kui-font-size-10, $kui-font-size-10);
  font-weight: var(--kui-font-weight-bold, $kui-font-weight-bold);
  letter-spacing: 1px;
  margin: 0 0 var(--kui-space-40, $kui-space-40);
  padding: 0 var(--kui-space-40, $kui-space-40);
  text-transform: uppercase;
}

.oidc-nav-items {
  display: flex;
  flex-direction: column;
  gap: var(--kui-space-10, $kui-space-10);
}

.oidc-nav-item {
  align-items: center;
  background: none;
  border: none;
  border-radius: var(--kui-border-radius-40, $kui-border-radius-40);
  color: var(--kui-color-text-neutral-strong, $kui-color-text-neutral-strong);
  cursor: pointer;
  display: flex;
  font-family: var(--kui-font-family-text, $kui-font-family-text);
  font-size: var(--kui-font-size-30, $kui-font-size-30);
  font-weight: var(--kui-font-weight-medium, $kui-font-weight-medium);
  gap: var(--kui-space-40, $kui-space-40);
  justify-content: space-between;
  padding: var(--kui-space-40, $kui-space-40) var(--kui-space-50, $kui-space-50);
  text-align: left;
  transition: background-color 120ms cubic-bezier(0.2, 0.8, 0.2, 1);
  width: 100%;

  &:hover {
    // No brand-weakest token exists yet; mixing is the documented stand-in
    // (REDESIGN.md §3.7). A real `--kui-color-background-brand-weakest` would
    // be better — raise it with @kong/design-tokens.
    background-color: color-mix(in srgb, var(--kui-color-brand, $kui-color-brand) 12%, var(--kui-color-background, $kui-color-background));
  }
}

.oidc-nav-item-active {
  // See the hover note above: `#EEF7C2` in the prototype, derived until a
  // brand-weakest token exists.
  background-color: color-mix(in srgb, var(--kui-color-brand, $kui-color-brand) 25%, var(--kui-color-background, $kui-color-background));
  color: var(--kui-color-text, $kui-color-text);
  font-weight: var(--kui-font-weight-bold, $kui-font-weight-bold);

  .oidc-nav-item-dot {
    background-color: var(--kui-color-background-inverse, $kui-color-background-inverse);
  }
}

.oidc-nav-item-dimmed {
  color: var(--kui-color-text-disabled, $kui-color-text-disabled);

  .oidc-nav-item-badge {
    color: var(--kui-color-text-disabled, $kui-color-text-disabled);
  }
}

.oidc-nav-item-label {
  align-items: center;
  display: flex;
  gap: var(--kui-space-30, $kui-space-30);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.oidc-nav-item-dot {
  background-color: transparent;
  border-radius: var(--kui-border-radius-circle, $kui-border-radius-circle);
  flex: none;
  height: 6px;
  width: 6px;
}

.oidc-nav-item-badge {
  color: var(--kui-color-text-neutral, $kui-color-text-neutral);
  flex: none;
  font-size: var(--kui-font-size-20, $kui-font-size-20);
  font-weight: var(--kui-font-weight-bold, $kui-font-weight-bold);
}

.oidc-visually-hidden {
  clip-path: inset(50%);
  height: 1px;
  overflow: hidden;
  position: absolute;
  white-space: nowrap;
  width: 1px;
}

// Below this width the rail stacks above the content pane and the nav list is
// replaced by the group select (REDESIGN.md §3.8).
@media (max-width: 900px) {
  .oidc-nav-rail {
    border-bottom: var(--kui-border-width-10, $kui-border-width-10) solid var(--kui-color-border, $kui-color-border);
    border-right: none;
    width: 100%;
  }

  .oidc-rail-select {
    display: block;
  }

  .oidc-rail-nav {
    display: none;
  }
}
</style>
