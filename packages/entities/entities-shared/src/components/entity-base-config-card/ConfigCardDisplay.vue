<template>
  <div
    v-if="format === 'structured'"
    class="config-card-display-form"
  >
    <div
      v-for="pType in propListTypes"
      :key="`config-card-details-${pType}-props`"
      :class="`config-card-details-${pType}-props`"
      :data-testid="`config-card-details-${pType}-props`"
    >
      <div
        v-if="pType !== 'basic'"
        class="config-card-prop-section-title"
      >
        {{ pType === 'advanced' ? t('baseConfigCard.sections.advanced') : pType === 'plugin' ? t('baseConfigCard.sections.plugin') : t('baseConfigCard.sections.policy') }}
      </div>

      <!-- Each row, including a whole-row slot, resolves sensitive fields against the schema of the record it comes from -->
      <ConfigCardRowSchemaScope
        v-for="propertyItem in propertyCollections[pType as keyof typeof propertyCollections]"
        :key="propertyItem.key"
        :item="propertyItem"
      >
        <slot
          :name="`config-card-item-${propertyItem.key}`"
          :row="propertyItem"
        >
          <ConfigCardItem :item="propertyItem">
            <template #label>
              <slot
                :name="`${propertyItem.key}-label`"
                :row="propertyItem"
              />
            </template>
            <template
              v-if="hasTooltip(propertyItem)"
              #label-tooltip
            >
              <slot
                :name="`${propertyItem.key}-label-tooltip`"
                :row="propertyItem"
              />
            </template>
            <template #[propertyItem.key]="{ rowValue }">
              <slot
                :name="propertyItem.key"
                :row="propertyItem"
                :row-value="rowValue"
              />
            </template>
          </ConfigCardItem>
        </slot>
      </ConfigCardRowSchemaScope>
    </div>
  </div>

  <JsonCodeBlock
    v-if="format === 'json' && entityRecord"
    :entity-record="entityRecord"
    :fetcher-url="fetchUrlJsonBlock"
    request-method="get"
    :unredacted-record="unredactedEntityRecord"
  />
  <YamlCodeBlock
    v-if="format === 'yaml' && entityRecord"
    :deck-callout-preference-key="isDeckEnabled ? deckCalloutPreferenceKey : undefined"
    :entity-record="entityRecord"
    :unredacted-record="unredactedEntityRecord"
    @deck-callout:click-cta="$emit('request-deck-format')"
  />
  <!-- TerraformCodeBlock resolves missing entity types for mixed host/runtime versions. -->
  <TerraformCodeBlock
    v-if="format === 'terraform' && entityRecord"
    :entity-record="entityRecord"
    :entity-type="(props.entityType as SupportedEntityType)"
    :sub-entity-type="props.subEntityType"
    :unredacted-record="unredactedEntityRecord"
  />
  <DeckCodeBlock
    v-if="format === 'deck' && entityRecord && config.app && deckEntityType"
    :app="config.app"
    :control-plane-name="config.app === 'konnect' ? config.controlPlaneName : undefined"
    :customization-options="deckCustomizationOptions"
    :entity-record="entityRecord"
    :entity-type="deckEntityType"
    :geo-api-server-url="config.app === 'konnect' ? config.geoApiServerUrl : undefined"
    :is-customization-modal-visible="isDeckCustomizationVisible"
    :kong-admin-api-url="config.app === 'kongManager' ? config.apiBaseUrl : undefined"
    :unredacted-record="unredactedEntityRecord"
    :workspace="config.workspace || undefined"
    @customization-close="$emit('deck-customization:close')"
  />
</template>

<script setup lang="ts">
import type { PropType } from 'vue'
import { computed, useSlots } from 'vue'
import {
  CONFIG_CARD_FORMATS,
  type ConfigCardCodeFormat,
  type ConfigCardFormat,
  type RecordItem,
  SupportedEntityDeckArray,
  type SupportedEntityType,
} from '../../types'
import { SupportedEntityTypesArray } from '../../types'
import ConfigCardItem from './ConfigCardItem.vue'
import ConfigCardRowSchemaScope from './ConfigCardRowSchemaScope.vue'
import JsonCodeBlock from '../common/JsonCodeBlock.vue'
import YamlCodeBlock from '../common/YamlCodeBlock.vue'
import TerraformCodeBlock from '../common/TerraformCodeBlock.vue'
import DeckCodeBlock from '../common/DeckCodeBlock.vue'
import { useBaseEntityDeckOptions } from '../../composables/useDeckOptions'
import useI18n from '../../composables/useI18n'
import type { ConfigCardDisplayConfig } from '../../utils/config-card'

export interface PropList {
  basic?: RecordItem[]
  advanced?: RecordItem[]
  plugin?: RecordItem[]
}

const props = defineProps({
  /** The base konnect or kongManger config. Pass additional config props in the shared entity component as needed. */
  config: {
    type: Object as PropType<ConfigCardDisplayConfig>,
    required: false,
    default: () => ({}),
  },
  entityType: {
    type: String as PropType<SupportedEntityType>,
    default: undefined,
    validator: (val: SupportedEntityType) => SupportedEntityTypesArray.includes(val),
  },
  subEntityType: {
    // only for event gateway entities
    type: String,
    default: '',
  },
  propertyCollections: {
    type: Object as PropType<PropList>,
    required: false,
    default: () => null,
  },
  format: {
    type: String as PropType<ConfigCardFormat>,
    required: false,
    default: 'structured',
    validator: (val: string) => (CONFIG_CARD_FORMATS as readonly string[]).includes(val),
  },
  propListTypes: {
    type: Array as PropType<string[]>,
    required: false,
    default: () => ([]),
  },
  /** A record to indicate the entity's configuration, used to populate the JSON/YAML code blocks */
  record: {
    type: Object as PropType<Record<string, any>>,
    required: false,
    default: () => ({}),
  },
  /**
   * When set, JSON/YAML/TR/deck code blocks use this record instead of `record`
   */
  codeBlockRecord: {
    type: Object as PropType<Record<string, any>>,
    default: undefined,
  },
  /**
   * When set, JSON/YAML/TR/deck code blocks use this record instead of `codeBlockRecord`
   */
  codeBlockRecordRedacted: {
    type: Object as PropType<Record<string, any>>,
    default: undefined,
  },
  /**
   * When false/default, strip created_at/ updated_at per KHCP-9837
   * Set true to show full payloads
   */
  preserveCodeBlockTimestamps: {
    type: Boolean,
    default: false,
  },
  /** Fetcher url for the entity with the filled-in controlPlaneId, workspace, and entity id. */
  fetcherUrl: {
    type: String,
    required: false,
    default: '',
  },
  /**
   * A function to format the entity record before displaying it in the code block.
   */
  codeBlockRecordFormatter: {
    type: Function as PropType<(entityRecord: Record<string, any>, format: ConfigCardCodeFormat) => Record<string, any>>,
    required: false,
    default: (entityRecord: Record<string, any>) => entityRecord,
  },
  isDeckCustomizationVisible: {
    type: Boolean,
    required: false,
    default: false,
  },
})

defineEmits<{
  'deck-customization:close': []
  'request-deck-format': []
}>()

const slots = useSlots()
const { i18n: { t } } = useI18n()
const deckEntityType = computed(() => SupportedEntityDeckArray.find(type => type === props.entityType))

const hasTooltip = (item: RecordItem): boolean => !!(item.tooltip || slots[`${item.key}-label-tooltip`])

// Deep clone + optional timestamp strip + per-format shaping (`codeBlockRecordFormatter`)
const processForCodeBlock = (source: Record<string, any> | undefined): Record<string, any> | undefined => {
  if (source == null) {
    return undefined
  }

  // Clone first in case `codeBlockRecordFormatter` mutates the source (could be a prop field)
  let record: Record<string, any> = JSON.parse(JSON.stringify(source))
  if (props.codeBlockRecordFormatter) {
    record = props.codeBlockRecordFormatter(record, props.format as ConfigCardCodeFormat)
  }

  if (!props.preserveCodeBlockTimestamps) {
    // remove dates from JSON/YAML config [KHCP-9837]
    delete record.created_at
    delete record.updated_at
  }
  return record
}

// Structured grid always uses `record`; code tabs uses `codeBlockRecordRedacted` or `codeBlockRecord` when the parent passes it
const entityRecord = computed((): Record<string, any> | undefined =>
  processForCodeBlock(props.codeBlockRecordRedacted || props.codeBlockRecord || props.record),
)

// Unredacted record for code blocks, with date fields removed.
const unredactedEntityRecord = computed((): Record<string, any> | undefined =>
  processForCodeBlock(props.codeBlockRecord || props.record),
)

const fetchUrlJsonBlock = computed(() => {
  return props.fetcherUrl
    .replace(/(\?|&)__ui_data=true/, '')
})

const {
  isDeckEnabled,
  deckCustomizationOptions,
  deckCalloutPreferenceKey,
} = useBaseEntityDeckOptions(
  () => props.config,
  () => props.entityType,
)
</script>

<style lang="scss" scoped>
.config-card-prop-section-title {
  color: var(--kui-color-text, $kui-color-text);
  font-size: var(--kui-font-size-40, $kui-font-size-40);
  font-weight: var(--kui-font-weight-semibold, $kui-font-weight-semibold);
  margin-bottom: var(--kui-space-60, $kui-space-60);
  margin-top: var(--kui-space-110, $kui-space-110);
}
</style>
