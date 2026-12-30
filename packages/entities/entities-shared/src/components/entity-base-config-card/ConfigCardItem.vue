<template>
  <div
    class="config-card-details-row"
    :class="{ 'json-array-item': isJsonArray, 'json-item': isJson && itemHasValue }"
  >
    <div
      class="config-card-details-label"
      :class="{ 'json-item-label': isJson && itemHasValue, 'slim-label': slim }"
      :data-testid="`${item.key}-label`"
    >
      <slot
        :item="item"
        name="label"
      >
        <KLabel :tooltip-attributes="{ maxWidth: '500px' }">
          <KTooltip :text="isLabelTruncated ? item.label : ''">
            <span
              ref="labelContent"
              class="label-content"
            >
              {{ item.label }}
            </span>
          </KTooltip>

          <template
            v-if="hasTooltip"
            #tooltip
          >
            <div :data-testid="`${item.key}-label-tooltip`">
              <slot name="label-tooltip">
                {{ item.tooltip }}
              </slot>
            </div>
          </template>
        </KLabel>
      </slot>
    </div>

    <div
      class="config-card-details-value"
      :class="{ 'json-item-value': isJson && itemHasValue, 'slim-value': slim }"
      :data-testid="`${item.key}-property-value`"
    >
      <slot
        :name="item.key"
        :row-value="item.value"
      >
        <div
          v-if="!itemHasValue"
          :data-testid="`${item.key}-no-value`"
        >
          –
        </div>
        <div v-else>
          <component
            :is="componentAttrsData.tag"
            v-bind="componentAttrsData.attrs"
          >
            <div
              v-if="componentAttrsData.additionalComponent === 'KBadge'"
              :data-testid="`${item.key}-badge-tags`"
            >
              <KBadge
                v-for="(tag, idx) in item.value"
                :key="`${item.key}-badge-tag-${idx}`"
                class="config-badge"
                :data-testid="`${item.key}-badge-tag-${idx}`"
                :tooltip="tag"
                truncation-tooltip
              >
                {{ tag }}
              </KBadge>
            </div>

            <div
              v-else-if="componentAttrsData.additionalComponent === 'KCopy'"
              class="copy-uuid-array"
              :data-testid="`${item.key}-copy-uuid-array`"
            >
              <KCopy
                v-for="(id, idx) in item.value"
                v-bind="componentAttrsData.childAttrs"
                :key="`${item.key}-copy-uuid-${idx}`"
                :data-testid="`${item.key}-copy-uuid-${idx}`"
                :text="id"
              />
            </div>

            <div
              v-else-if="componentAttrsData.additionalComponent === 'KMethodBadge'"
              class="method-badge-array"
              :data-testid="`${item.key}-badge-methods`"
            >
              <KBadge
                v-for="(method, idx) in item.value"
                :key="`${item.key}-badge-method-${idx}`"
                :appearance="Object.values(BadgeMethodAppearances).includes(method.toLowerCase() as BadgeMethodAppearance) ? method.toLowerCase() as BadgeMethodAppearance : 'custom'"
                class="config-badge"
                :data-testid="`${item.key}-badge-method-${idx}`"
              >
                {{ method }}
              </KBadge>
            </div>

            <div
              v-else-if="componentAttrsData.additionalComponent === 'JsonCardItem'"
              :data-testid="`${props.item.key}-json-array-content`"
            >
              <JsonCardItem
                v-for="(jitem, idx) in item.value"
                :key="`json-array-item-${idx}`"
                :index="Number(idx)"
                is-array-item
                :item="jitem"
              />
            </div>

            <KTooltip
              v-else
              :text="isTruncated ? item.value : ''"
            >
              <span
                ref="textContent"
                class="attrs-data-text"
                :class="{ 'truncated': truncated }"
              >
                {{ componentAttrsData.text }}
              </span>
            </KTooltip>
          </component>
        </div>
      </slot>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { PropType, Ref } from 'vue'
import { computed, inject, ref, useId, useSlots } from 'vue'
import type { RecordItem, ComponentAttrsData } from '../../types'
import { ConfigurationSchemaType } from '../../types'
import useHelpers from '../../composables/useHelpers'
import useI18n from '../../composables/useI18n'
import { useSubSchema } from '../../composables/useSchema'
import useTruncationDetector from '../../composables/useTruncationDetector'
import { CONFIG_CARD_SHOW_SENSITIVE_FIELDS } from '../../constants'
import { BadgeMethodAppearances } from '@kong/kongponents'
import type { BadgeMethodAppearance } from '@kong/kongponents'
import JsonCardItem from './JsonCardItem.vue'
import InternalLinkItem from './InternalLinkItem.vue'
import StatusBadge from './StatusBadge.vue'
import { getManagedByLabel } from '../../utils/managed-by'

const props = defineProps({
  item: {
    type: Object as PropType<RecordItem>,
    required: true,
  },
  slim: {
    type: Boolean,
    required: false,
    default: false,
  },
  truncated: {
    type: Boolean,
    required: false,
    default: false,
  },
})

const emit = defineEmits<{
  (e: 'navigation-click', record: RecordItem): void
}>()

const uniqueId = useId()

const slots = useSlots()
const { i18n: { t, formatIsoDate, formatUnixTimeStamp } } = useI18n()

const itemHasValue = computed((): boolean => props.item.value !== undefined && props.item.value !== null && props.item.value !== '')
const hasTooltip = computed((): boolean => !!(props.item.tooltip || slots['label-tooltip']))
const isJson = computed((): boolean => props.item.type === ConfigurationSchemaType.Json || props.item.type === ConfigurationSchemaType.JsonArray)
const isJsonArray = computed((): boolean => props.item.type === ConfigurationSchemaType.JsonArray)

const schema = useSubSchema(() => props.item.key)
const { redactByApiSchema } = useHelpers()
const showSensitiveFields = inject(CONFIG_CARD_SHOW_SENSITIVE_FIELDS, ref(false))
const redactedFormat = computed(() => showSensitiveFields.value ? 'default' : 'redacted')

const itemType = computed(() => {
  return props.item.type
    ? props.item.type
    : schema?.value?.encrypted
      ? ConfigurationSchemaType.Redacted
      : undefined
})

const componentAttrsData = computed((): ComponentAttrsData => {
  switch (itemType.value) {
    case ConfigurationSchemaType.ID:
      return {
        tag: 'KCopy',
        attrs: {
          'data-testid': `${props.item.key}-copy-uuid`,
          'copy-tooltip': t('baseConfigCard.copy.tooltip', { label: props.item.label }),
          text: props.item.value,
        },
      }

    case ConfigurationSchemaType.IdArray:
      return {
        tag: 'div',
        additionalComponent: 'KCopy',
        childAttrs: {
          'copy-tooltip': t('baseConfigCard.copy.tooltip', { label: props.item.label }),
        },
      }

    case ConfigurationSchemaType.Redacted:
      return {
        tag: 'KCopy',
        attrs: {
          'data-testid': `${props.item.key}-copy-uuid-redacted`,
          'data-dd-privacy': 'mask',
          format: redactedFormat.value,
          'copy-tooltip': t('baseConfigCard.copy.tooltip', { label: props.item.label }),
          text: props.item.value,
        },
      }

    case ConfigurationSchemaType.RedactedArray:
      return {
        tag: 'div',
        additionalComponent: 'KCopy',
        childAttrs: {
          'data-dd-privacy': 'mask',
          format: redactedFormat.value,
          'copy-tooltip': t('baseConfigCard.copy.tooltip', { label: props.item.label }),
        },
      }

    case ConfigurationSchemaType.Date:
      return {
        tag: 'div',
        attrs: {
          'data-testid': `${props.item.key}-date`,
        },
        text: isNaN(Number(props.item.value))
          ? formatIsoDate(props.item.value)
          : formatUnixTimeStamp(props.item.value),
      }

    case ConfigurationSchemaType.BadgeStatus:
      return {
        tag: 'StatusBadge',
        attrs: {
          'data-testid': `${props.item.key}-badge-status`,
          status: props.item.value,
        },
      }

    case ConfigurationSchemaType.BadgeTag:
      return {
        tag: 'div',
        additionalComponent: 'KBadge',
      }

    case ConfigurationSchemaType.CopyBadge:
      return {
        tag: 'div',
        additionalComponent: 'KCopy',
        childAttrs: {
          badge: true,
          truncate: true,
          truncationLimit: 'auto',
          text: props.item.value,
        },
      }

    case ConfigurationSchemaType.BadgeMethod:
      return {
        tag: 'div',
        additionalComponent: 'KMethodBadge',
      }

    case ConfigurationSchemaType.LinkInternal:
      return {
        tag: 'InternalLinkItem',
        attrs: {
          'data-testid': `${props.item.key}-internal-link`,
          item: props.item,
          onNavigationClick: (record: RecordItem) => {
            emit('navigation-click', record)
          },
        },
      }

    case ConfigurationSchemaType.LinkExternal:
      return {
        tag: 'KExternalLink',
        attrs: {
          'data-testid': `${props.item.key}-external-link`,
          href: props.item.value,
        },
        text: props.item.value,
      }

    case ConfigurationSchemaType.ManagedBy:
      // The API returns an object (owner plus version/repository/etc); only the owner is
      // meaningful here. The full object stays visible in the JSON/YAML tabs.
      return {
        tag: 'div',
        attrs: {
          'data-testid': `${props.item.key}-managed-by`,
        },
        text: getManagedByLabel(props.item.value) ?? '–',
      }

    case ConfigurationSchemaType.Json:
      return {
        tag: 'JsonCardItem',
        attrs: {
          'data-testid': `${props.item.key}-json-content`,
          item: props.item,
        },
      }

    case ConfigurationSchemaType.JsonArray:
      return {
        tag: 'div',
        additionalComponent: 'JsonCardItem',
        attrs: {
          'data-testid': `${props.item.key}-json-array-content`,
          item: props.item,
        },
      }

    default:
      // Before fallback to plain text, check if the value is an object, if so, render it as a code block
      if (props.item.value != null && typeof props.item.value === 'object') {
        return {
          tag: 'KCodeBlock',
          attrs: {
            'data-testid': `${props.item.key}-json-code`,
            'data-dd-privacy': 'mask',
            id: `json-code-${uniqueId}`,
            language: 'json',
            code: JSON.stringify(showSensitiveFields.value ? props.item.value : redactByApiSchema(props.item.value, schema.value), null, '  '),
            // Aligns with KCopy: copying yields the unredacted value
            copyCode: JSON.stringify(props.item.value, null, '  '),
            maxHeight: '480px',
            showLineNumbers: false,
            onCodeBlockRender: highlightCodeBlock,
          },
        }
      }
      return {
        tag: 'div',
        attrs: {
          'data-testid': `${props.item.key}-plain-text`,
        },
        text: props.item.value,
      }
  }
})

const labelContent = ref<HTMLElement>()
const textContent = ref<HTMLElement>()

const { isTruncated: isLabelTruncated } = useTruncationDetector(labelContent as Ref<HTMLElement>)
const { isTruncated } = useTruncationDetector(textContent as Ref<HTMLElement>)
</script>

<script lang="ts">
import { highlightCodeBlock } from '../../utils/code-block'
// Must explicitly define components so <component :is="type"> works
export default {
  name: 'ConfigCardItem',
  components: { JsonCardItem, StatusBadge, InternalLinkItem },
}
</script>

<style lang="scss" scoped>
.config-card-details-row {
  align-items: center;
  border-bottom: var(--kui-border-width-10, $kui-border-width-10) solid var(--kui-color-border, $kui-color-border);
  box-sizing: border-box;
  display: flex;
  padding: var(--kui-space-60, $kui-space-60);
  padding-left: 0;
  width: 100%;

  &.json-array-item {
    border-bottom: none;
  }

  &.json-item {
    display: block;
  }

  .config-card-details-label {
    box-sizing: border-box;
    padding-right: var(--kui-space-60, $kui-space-60);
    width: 25%;

    &.json-item-label {
      width: 100%;
    }

    &.slim-label {
      width: 50%;
    }

    label {
      color: var(--kui-color-text-neutral-stronger, $kui-color-text-neutral-stronger);
      display: inline-flex;
      max-width: 100%;

      .label-content {
        line-height: initial;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .k-popover {
        min-width: 0;
      }
    }
  }

  .config-card-details-value {
    box-sizing: border-box;
    width: 75%;

    &.json-item-value {
      width: 100%;
    }

    &.slim-value {
      width: 50%;
    }

    .truncated {
      display: inline-block;
      line-height: initial;
      max-width: 20ch;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    span.attrs-data-text {
      overflow-wrap: anywhere;
    }

    .copy-uuid-array {
      :deep(.k-copy) {
        &:not(:last-of-type) {
          margin-bottom: var(--kui-space-40, $kui-space-40);
        }
      }
    }

    .method-badge-array {
      display: flex;
      flex-wrap: wrap;
      row-gap: 10px;
    }
  }

  .config-badge {
    margin-right: var(--kui-space-20, $kui-space-20);
  }

  :deep(.k-label) {
    margin-bottom: 0;

    .kong-icon-infoFilled {
      display: flex;
    }
  }

  :deep(.config-card-details-row) {
    width: auto;
  }
}
</style>
