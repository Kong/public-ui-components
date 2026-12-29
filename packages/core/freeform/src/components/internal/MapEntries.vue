<template>
  <div
    ref="root"
    class="ff-map-field"
    :data-testid="path && `ff-map-${path}`"
  >
    <slot name="header" />

    <component
      :is="simple ? 'div' : KCard"
      v-for="([keyId, name], index) in keys"
      :key="keyId"
      class="ff-map-field-item"
      :class="simple ? 'ff-map-field-item-simple' : 'ff-map-field-item-complex'"
      :data-testid="path && `ff-map-container-${path}.${index}`"
    >
      <div class="ff-map-field-item-content">
        <div
          class="ff-map-field-fields"
          :class="{ 'ff-map-field-fields-separated': separator }"
        >
          <slot
            :input-attrs="keyAttrs(name, index)"
            :key-id="keyId"
            name="key"
            :on-enter="() => focus(index)"
          />

          <span
            v-if="separator"
            aria-hidden="true"
            class="ff-map-field-separator"
          >{{ separator }}</span>

          <slot
            :index="index"
            :key-id="keyId"
            name="value"
            :on-enter="(event: KeyboardEvent) => handleValueEnter(event, index)"
          />
        </div>

        <KTooltip :text="removeLabel">
          <KButton
            appearance="tertiary"
            :aria-label="removeLabel"
            class="ff-map-field-remove"
            :data-testid="path && `ff-map-remove-btn-${path}.${index}`"
            :disabled="disabled"
            icon
            @click="emit('remove', keyId)"
          >
            <CloseIcon />
          </KButton>
        </KTooltip>
      </div>
    </component>

    <KButton
      appearance="tertiary"
      :aria-label="addLabel"
      class="ff-map-field-add-entry-btn"
      :data-testid="path && `ff-map-add-btn-${path}`"
      :disabled="addDisabled"
      @click="add()"
    >
      <AddIcon />
      {{ addLabel }}
    </KButton>
  </div>
</template>

<script setup lang="ts" generic="Id extends string | number">
import { computed, nextTick, useTemplateRef } from 'vue'
import { AddIcon, CloseIcon } from '@kong/icons'
import { KButton, KCard, KTooltip } from '@kong/kongponents'
import useI18n from '../../composables/useI18n'

const { keys, entity, simple = true, canAdd = true, disabled, path, keyPlaceholder, separator } = defineProps<{
  keys: ReadonlyArray<readonly [Id, string]>
  entity: string
  simple?: boolean
  canAdd?: boolean
  disabled?: boolean
  path?: string
  keyPlaceholder?: string
  separator?: string
}>()

const emit = defineEmits<{
  add: []
  remove: [id: Id]
}>()

const { i18n } = useI18n()
const addDisabled = computed(() => disabled || !canAdd)
const addLabel = computed(() => i18n.t('actions.add_entity', { entity }))
const removeLabel = computed(() => i18n.t('actions.remove_entity', { entity }))
const root = useTemplateRef('root')

function keyAttrs(name: string, index: number) {
  return {
    class: 'ff-map-field-fields-key',
    'data-key-input': index,
    'data-testid': path && `ff-map-key-${path}.${index}`,
    disabled,
    modelValue: name,
    placeholder: keyPlaceholder || 'Key',
  }
}

async function focus(index: number) {
  await nextTick()
  root.value?.querySelector<HTMLInputElement>(`[data-key-input="${index}"]`)?.focus()
}

function add(focusIndex = keys.findIndex(([, key]) => !key)) {
  if (addDisabled.value) return
  const target = focusIndex === -1 ? keys.length : focusIndex
  emit('add')
  focus(target)
}

function handleValueEnter(event: KeyboardEvent, index: number) {
  event.preventDefault()
  if (disabled) return
  const next = index + 1
  if (next === keys.length) add(next)
  else focus(next)
}
</script>

<style scoped lang="scss">
.ff-map-field {
  display: flex;
  flex-direction: column;
  gap: var(--kui-space-40, $kui-space-40);

  &-item-content {
    display: flex;
    width: 100%;
  }

  &-item-simple {
    align-items: center;
    display: flex;
    gap: var(--kui-space-40, $kui-space-40);

    .ff-map-field-fields {
      display: grid;
      flex: 1 1 0;
      gap: var(--kui-space-40, $kui-space-40);
      grid-template-columns: 1fr 1fr;
    }
  }

  &-item-complex .ff-map-field-item-content {
    align-items: flex-start;
    gap: var(--kui-space-40, $kui-space-40);

    > .ff-map-field-fields {
      display: flex;
      flex-direction: column;
      flex-grow: 1;
      gap: var(--kui-space-40, $kui-space-40);
    }
  }

  &-add-entry-btn {
    align-self: flex-start;
  }
}

.ff-map-input {
  .ff-map-field-fields {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    min-width: 0;

    &-separated {
      column-gap: var(--kui-space-50, $kui-space-50);
      grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    }
  }

  // Match KInput even when a custom value adds help or errors below the control.
  .ff-map-field-separator,
  .ff-map-field-remove {
    $input-line-height: var(--kui-input-line-height, var(--kui-line-height-40, $kui-line-height-40));
    $input-padding-y: var(--kui-input-padding-y, var(--kui-space-40, $kui-space-40));

    align-items: center;
    display: flex;
    height: calc($input-line-height + 2 * $input-padding-y);
  }
}
</style>
