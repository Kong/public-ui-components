<template>
  <section
    class="oidc-startup-examples"
    data-testid="oidc-startup-examples"
  >
    <div class="oidc-startup-header">
      <div>
        <h3 class="oidc-startup-title">
          {{ COPY.title }}
        </h3>
        <p class="oidc-startup-blurb">
          {{ COPY.blurb }}
        </p>
      </div>

      <!--
        `secondary` rather than `tertiary`: a tertiary button is bare text, and
        in a card that is already mostly prose it reads as a heading rather than
        as the way out. The icon makes the affordance unambiguous.
      -->
      <KButton
        appearance="secondary"
        class="oidc-startup-dismiss"
        data-testid="oidc-startup-dismiss"
        size="small"
        @click="emit('dismiss')"
      >
        <CloseIcon :size="`var(--kui-icon-size-30, ${KUI_ICON_SIZE_30})`" />
        {{ COPY.dismiss }}
      </KButton>
    </div>

    <ul class="oidc-preset-list">
      <li
        v-for="preset in OIDC_PRESETS"
        :key="preset.id"
        class="oidc-preset-row"
      >
        <button
          class="oidc-preset-button"
          :data-testid="`oidc-preset-${preset.id}`"
          type="button"
          @click="apply(preset)"
        >
          <span class="oidc-preset-title">{{ preset.title }}</span>
          <span class="oidc-preset-blurb">{{ preset.blurb }}</span>
          <span class="oidc-preset-count">{{ settingsLabel(preset) }}</span>
        </button>

        <!--
          Deliberately outside the button: a link nested in a button is neither
          clickable nor announced correctly.
        -->
        <KExternalLink
          class="oidc-preset-docs"
          :data-testid="`oidc-preset-docs-${preset.id}`"
          :href="preset.docsUrl"
        >
          {{ COPY.docsLink }}
        </KExternalLink>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { KButton, KExternalLink } from '@kong/kongponents'
import { CloseIcon } from '@kong/icons'
import { KUI_ICON_SIZE_30 } from '@kong/design-tokens'
import { useFormShared } from '@kong-ui-public/freeform'
import { cloneDeep, set } from 'lodash-es'
import { OIDC_PRESETS } from './presets'
import { lockBaseline } from './useOidcFieldIndex'

import type { OidcPreset } from './presets'

/**
 * Create-mode starting points (REDESIGN.md §9.1).
 *
 * Applying a preset writes its values through the form's own `setValue`, so
 * every render rule, reveal and dependency reacts exactly as it would to the
 * user typing — this component knows nothing about how OIDC fields relate.
 */

const emit = defineEmits<{
  /** Hide the card for good. */
  dismiss: []
  /** A preset was applied; the layout selects the group and filters to Modified. */
  apply: [preset: OidcPreset]
}>()

const COPY = {
  title: 'What are you setting up?',
  blurb: 'Start from a Kong-maintained example instead of a blank form. It fills in only the settings that example decides — the Modified filter then shows you exactly those, so you can review every one.',
  dismiss: 'Dismiss',
  docsLink: 'Full walkthrough',
} as const

const { formData, getValue, setValue } = useFormShared()

function settingsLabel(preset: OidcPreset): string {
  const count = Object.keys(preset.config).length
  return `Sets ${count} ${count === 1 ? 'setting' : 'settings'}`
}

function apply(preset: OidcPreset): void {
  // `setValue` replaces the whole form, so read it, write the preset's keys
  // into that copy, and hand it back — the engine re-serializes and every
  // render rule re-evaluates, exactly as if the fields had been typed.
  // `cloneDeep` on the value because `OIDC_PRESETS` is a module singleton: the
  // form must not end up holding a reference to a preset's own array.
  // Applying is an edit on the user's behalf, so close the initialization
  // window before writing or the baseline absorbs it.
  lockBaseline(formData)
  const next = getValue()
  for (const [key, value] of Object.entries(preset.config)) {
    set(next, `config.${key}`, cloneDeep(value))
  }
  setValue(next)
  emit('apply', preset)
}
</script>

<style lang="scss" scoped>
.oidc-startup-examples {
  // No brand-weakest token yet; see REDESIGN.md §3.7.
  background-color: color-mix(in srgb, var(--kui-color-brand, $kui-color-brand) 10%, var(--kui-color-background, $kui-color-background));
  border: var(--kui-border-width-10, $kui-border-width-10) solid var(--kui-color-border, $kui-color-border);
  border-radius: var(--kui-border-radius-50, $kui-border-radius-50);
  margin-bottom: var(--kui-space-90, $kui-space-90);
  padding: var(--kui-space-70, $kui-space-70);
}

.oidc-startup-dismiss {
  flex-shrink: 0;
}

.oidc-startup-header {
  // Without this the button stretches to the height of the prose beside it.
  align-items: flex-start;
  display: flex;
  gap: var(--kui-space-60, $kui-space-60);
  justify-content: space-between;
  margin-bottom: var(--kui-space-70, $kui-space-70);
}

.oidc-startup-title {
  color: var(--kui-color-text, $kui-color-text);
  font-size: var(--kui-font-size-50, $kui-font-size-50);
  font-weight: var(--kui-font-weight-bold, $kui-font-weight-bold);
  margin: 0 0 var(--kui-space-20, $kui-space-20);
}

.oidc-startup-blurb {
  color: var(--kui-color-text-neutral-strong, $kui-color-text-neutral-strong);
  font-size: var(--kui-font-size-20, $kui-font-size-20);
  line-height: var(--kui-line-height-30, $kui-line-height-30);
  margin: 0;
  max-width: 560px;
}

.oidc-preset-list {
  display: grid;
  gap: var(--kui-space-50, $kui-space-50);
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  list-style: none;
  margin: 0;
  padding: 0;
}

.oidc-preset-row {
  background-color: var(--kui-color-background, $kui-color-background);
  border: var(--kui-border-width-10, $kui-border-width-10) solid var(--kui-color-border, $kui-color-border);
  border-radius: var(--kui-border-radius-40, $kui-border-radius-40);
  display: flex;
  flex-direction: column;
  padding: var(--kui-space-50, $kui-space-50);
}

.oidc-preset-button {
  background: none;
  border: none;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  font-family: var(--kui-font-family-text, $kui-font-family-text);
  gap: var(--kui-space-20, $kui-space-20);
  padding: 0;
  text-align: left;
}

.oidc-preset-title {
  color: var(--kui-color-text, $kui-color-text);
  font-size: var(--kui-font-size-30, $kui-font-size-30);
  font-weight: var(--kui-font-weight-semibold, $kui-font-weight-semibold);
}

.oidc-preset-blurb {
  color: var(--kui-color-text-neutral, $kui-color-text-neutral);
  font-size: var(--kui-font-size-20, $kui-font-size-20);
  line-height: var(--kui-line-height-30, $kui-line-height-30);
}

.oidc-preset-count {
  color: var(--kui-color-text-neutral, $kui-color-text-neutral);
  font-size: var(--kui-font-size-10, $kui-font-size-10);
  font-weight: var(--kui-font-weight-semibold, $kui-font-weight-semibold);
}

.oidc-preset-docs {
  font-size: var(--kui-font-size-20, $kui-font-size-20);
  margin-top: var(--kui-space-40, $kui-space-40);
}
</style>
