<template>
  <DynamicLayout
    v-bind="props"
    :form-config="formConfig"
    :plugin-config-description="t('plugins.free-form.metering-and-billing.sections.plugin_config.description')"
  >
    <template #field-renderers>
      <FieldRenderer
        v-slot="slotProps"
        :match="({ path }: { path: string }) => path === 'config.meter_api_requests'"
      >
        <BooleanField
          v-bind="slotProps"
          :description="t('plugins.free-form.metering-and-billing.fields.meter_api_requests.description')"
        />
      </FieldRenderer>
      <FieldRenderer
        v-slot="slotProps"
        :match="({ path }: { path: string }) => path === 'config.meter_ai_token_usage'"
      >
        <BooleanField
          v-bind="slotProps"
          :description="t('plugins.free-form.metering-and-billing.fields.meter_ai_token_usage.description')"
        />
      </FieldRenderer>
      <FieldRenderer
        v-slot="slotProps"
        :match="({ path }: { path: string }) => path === 'config.ssl_verify'"
      >
        <BooleanField
          v-bind="slotProps"
          :description="t('plugins.free-form.metering-and-billing.fields.ssl_verify.description')"
          :label="t('plugins.free-form.metering-and-billing.fields.ssl_verify.label')"
        />
      </FieldRenderer>
      <FieldRenderer
        v-slot="slotProps"
        :match="({ path }: { path: string }) => path === 'config.use_cluster_proxy'"
      >
        <BooleanField
          v-bind="slotProps"
          :description="t('plugins.free-form.metering-and-billing.fields.use_cluster_proxy.description')"
        />
      </FieldRenderer>
      <FieldRenderer
        v-slot="slotProps"
        :match="({ path }: { path: string }) => path === 'config.timeout'"
      >
        <NumberField
          v-bind="slotProps"
          :label="t('plugins.free-form.metering-and-billing.fields.timeout.label')"
        />
      </FieldRenderer>
      <FieldRenderer
        v-slot="slotProps"
        :match="({ path }: { path: string }) => path === 'config.keepalive'"
      >
        <NumberField
          v-bind="slotProps"
          :label="t('plugins.free-form.metering-and-billing.fields.keepalive.label')"
        />
      </FieldRenderer>
      <FieldRenderer
        v-slot="slotProps"
        :match="({ path }: { path: string }) => path === 'config.queue.max_coalescing_delay'"
      >
        <NumberField
          v-bind="slotProps"
          :label="t('plugins.free-form.metering-and-billing.fields.queue.max_coalescing_delay.label')"
        />
      </FieldRenderer>
      <FieldRenderer
        v-slot="slotProps"
        :match="({ path }: { path: string }) => path === 'config.queue.initial_retry_delay'"
      >
        <NumberField
          v-bind="slotProps"
          :label="t('plugins.free-form.metering-and-billing.fields.queue.initial_retry_delay.label')"
        />
      </FieldRenderer>
      <FieldRenderer
        v-slot="slotProps"
        :match="({ path }: { path: string }) => path === 'config.queue.max_retry_delay'"
      >
        <NumberField
          v-bind="slotProps"
          :label="t('plugins.free-form.metering-and-billing.fields.queue.max_retry_delay.label')"
        />
      </FieldRenderer>
      <FieldRenderer
        v-slot="slotProps"
        :match="({ path }: { path: string }) => path === 'config.queue.max_retry_time'"
      >
        <NumberField
          v-bind="slotProps"
          :label="t('plugins.free-form.metering-and-billing.fields.queue.max_retry_time.label')"
        />
      </FieldRenderer>
      <FieldRenderer
        v-slot="slotProps"
        :match="({ path }: { path: string }) => path.startsWith('config.attributes.') && path.endsWith('.look_up_value_in')"
      >
        <StringField
          v-bind="slotProps"
          :placeholder="t('plugins.free-form.metering-and-billing.fields.attributes.look_up_value_in.placeholder')"
        />
      </FieldRenderer>
      <FieldRenderer
        v-slot="slotProps"
        :match="({ path }: { path: string }) => path.startsWith('config.attributes.') && path.endsWith('.event_property_name')"
      >
        <StringField
          v-bind="slotProps"
          :placeholder="t('plugins.free-form.metering-and-billing.fields.attributes.event_property_name.placeholder')"
        />
      </FieldRenderer>
    </template>

    <CollapsibleSection
      v-model:expanded="meteringExpanded"
      :label="t('plugins.free-form.metering-and-billing.sections.metering.title')"
    >
      <Field name="config.meter_api_requests" />
      <Field name="config.meter_ai_token_usage" />
      <ArrayField
        :add-item-label="t('plugins.free-form.metering-and-billing.fields.allow_status_codes.add')"
        :label="t('plugins.free-form.metering-and-billing.fields.allow_status_codes.label')"
        :label-attributes="{ info: t('plugins.free-form.metering-and-billing.fields.allow_status_codes.info') }"
        name="config.allow_status_codes"
      >
        <template #item="{ autofocus, fieldName }">
          <StringField
            :autofocus="autofocus"
            :name="fieldName"
            :placeholder="t('plugins.free-form.metering-and-billing.fields.allow_status_codes.placeholder')"
          />
        </template>
      </ArrayField>
    </CollapsibleSection>

    <SubjectSection />

    <!-- Attributes -->
    <CollapsibleSection
      v-model:expanded="attributesExpanded"
      :label="t('plugins.free-form.metering-and-billing.fields.attributes.title')"
    >
      <div class="ff-mb-attributes">
        <ArrayField
          hide-label
          name="config.attributes"
        />
      </div>
    </CollapsibleSection>

    <CollapsibleSection
      v-model:expanded="ingestionExpanded"
      :label="t('plugins.free-form.metering-and-billing.sections.ingestion.title')"
    >
      <StringField
        :help="t('plugins.free-form.metering-and-billing.fields.ingest_endpoint.help')"
        name="config.ingest_endpoint"
      />
      <Field name="config.api_token" />
      <Field name="config.ssl_verify" />
      <Field
        v-if="supportsClusterProxy"
        name="config.use_cluster_proxy"
      />
      <div class="ff-metering-billing-inline-row">
        <Field name="config.timeout" />
        <Field name="config.keepalive" />
      </div>
    </CollapsibleSection>

    <!-- Queue — in AdvancedFields, header-less, 2-column -->
    <AdvancedFields
      class="ff-advanced-fields-container"
      data-testid="ff-advanced-fields-container"
    >
      <div class="ff-mb-queue">
        <KLabel class="ff-mb-queue-label">
          {{ t('plugins.free-form.metering-and-billing.sections.queue.title') }}
        </KLabel>
        <ObjectField
          as-child
          name="config.queue"
          reset-label-path="reset"
        />
      </div>
    </AdvancedFields>
  </DynamicLayout>
</template>

<script setup lang="ts">
import { AUTOFILL_SLOT, AUTOFILL_SLOT_NAME, FORMS_CONFIG } from '../../const'
import { computed, inject, provide, ref } from 'vue'
import type { KonnectBaseFormConfig, KongManagerBaseFormConfig } from '@kong-ui-public/entities-shared'
import { KLabel } from '@kong/kongponents'
import DynamicLayout from '../../layout/DynamicLayout.vue'
import type { RecordFieldSchema } from '@kong-ui-public/freeform'
import { FieldRenderer, Field, BooleanField, NumberField, ArrayField, ObjectField, StringField } from '@kong-ui-public/freeform'
import AdvancedFields from '../../components/AdvancedFields.vue'
import CollapsibleSection from '../../components/CollapsibleSection.vue'
import SubjectSection from './SubjectSection.vue'
import { getOpenMeterEndpoint } from '../_shared/openmeter-url'
import { mergeFormConfig } from '../_shared/form-config'
import type { FormConfig } from '@kong-ui-public/freeform'
import useI18n from '../../../../composables/useI18n'

import type { PluginFormLayoutProps as Props } from '../../layout/provider'

const props = defineProps<Props>()

const slots = defineSlots<{
  [K in typeof AUTOFILL_SLOT_NAME]: () => any
}>()

provide(AUTOFILL_SLOT, slots?.[AUTOFILL_SLOT_NAME])

const { i18n: { t } } = useI18n()

const appConfig = inject<KonnectBaseFormConfig | KongManagerBaseFormConfig | undefined>(FORMS_CONFIG)

const ingestEndpointUrl = computed(() =>
  getOpenMeterEndpoint((appConfig as KonnectBaseFormConfig)?.geoApiServerUrl, '/v3/openmeter/events'),
)

const ownFormConfig: FormConfig = {
  prepareFormData: (data: any): any => {
    if (props.isEditing) return data

    // Prefill ingest_endpoint for new Konnect plugins; Kong Manager has no regional endpoint
    if ((appConfig as KonnectBaseFormConfig)?.app === 'konnect' && !data?.config?.ingest_endpoint) {
      return {
        ...data,
        config: { ...data?.config, ingest_endpoint: ingestEndpointUrl.value },
      }
    }

    return data
  },
}

// Keep the host's form config (e.g. `minRuntimeVersion`, `emptyFieldValue`) alongside our own
const formConfig = computed<FormConfig>(() => mergeFormConfig(props.formConfig as FormConfig | undefined, ownFormConfig))

// Older control planes return a schema without `use_cluster_proxy`: don't render the field
const supportsClusterProxy = computed(() => {
  const configSchema = props.schema?.fields?.find((field) => 'config' in field)?.config as RecordFieldSchema | undefined
  return !!configSchema?.fields?.some((field) => 'use_cluster_proxy' in field)
})

const meteringExpanded = ref(true)
const attributesExpanded = ref(true)
const ingestionExpanded = ref(true)


</script>

<style lang="scss" scoped>
.ff-mb-attributes {
  :deep(.ff-object-field-as-child) {
    display: flex;
    flex-direction: row;
    gap: var(--kui-space-60, $kui-space-60);

    > * {
      flex: 1 1 0;
      min-width: 0;
    }
  }

  :deep(.ff-array-field-item-content) {
    width: 100%;
  }

  :deep(.card-content) {
    align-items: flex-start;
  }

  :deep(.ff-array-field-item-remove-tooltip) {
    align-self: flex-end;
    margin-bottom: var(--kui-space-20, $kui-space-20);
  }
}

.ff-metering-billing-inline-row {
  display: flex;
  gap: var(--kui-space-60, $kui-space-60);

  > * {
    flex: 1 1 0;
  }
}

.ff-mb-queue {
  display: flex;
  flex-direction: column;
  gap: var(--kui-space-40, $kui-space-40);

  &-label {
    font-weight: var(--kui-font-weight-bold, $kui-font-weight-bold);
  }

  :deep(.ff-object-field-as-child) {
    display: flex;
    flex-direction: row;
    flex-wrap: wrap;
    gap: var(--kui-space-60, $kui-space-60);

    > * {
      flex: 1 1 calc(50% - var(--kui-space-60, $kui-space-60));
      min-width: 0;
    }
  }
}

.ff-advanced-fields-container {
  border-top: 1px solid var(--kui-color-border, $kui-color-border);
  padding-top: var(--kui-space-70, $kui-space-70);

  :deep(.collapse-heading) {
    margin: 0;
  }

  // Hide the advanced fields container if there are no advanced fields to show
  &:has(> .collapse-hidden-content > .ff-advanced-fields > .ff-object-field:only-child > .ff-object-field-as-child:empty) {
    display: none;
  }
}
</style>
