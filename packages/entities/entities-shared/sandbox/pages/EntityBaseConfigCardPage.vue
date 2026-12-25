<template>
  <div class="sandbox-container">
    <div class="sandbox-controls">
      <KInputSwitch
        v-model="enableDeckConfigCustomization"
        label="Enable decK configuration customization"
      />

      <KInputSwitch
        v-model="enableDeckCallout"
        label="Show decK config callout above YAML config"
      />
    </div>

    <h2>Record-driven View (no entity reads)</h2>
    <EntityConfigCardView
      :config="{ app: 'konnect' }"
      :entity-type="SupportedEntityType.Consumer"
      :record="{ id: 'example', name: 'Already loaded consumer', custom_id: 'external-record' }"
    />

    <!-- Cloud gateway Terraform -->
    <h2>Cloud Gateway Network (Terraform)</h2>
    <EntityConfigCardView
      :config="{ app: 'konnect' }"
      :entity-type="SupportedEntityType.CloudGatewayNetwork"
      :record="cloudGatewayNetworkRecord"
    />

    <h2>Cloud Gateway Transit Gateway (Terraform)</h2>
    <EntityConfigCardView
      :config="{ app: 'konnect' }"
      :entity-type="SupportedEntityType.CloudGatewayTransitGateway"
      :record="cloudGatewayTransitGatewayRecord"
    />

    <h2>Cloud Gateway Private DNS (Terraform)</h2>
    <EntityConfigCardView
      :config="{ app: 'konnect' }"
      :entity-type="SupportedEntityType.CloudGatewayPrivateDns"
      :record="cloudGatewayPrivateDnsRecord"
    />

    <h2>Konnect API</h2>

    <EntityBaseConfigCard
      :config="konnectConfig"
      :config-schema="configSchema"
      enable-terraform
      :entity-type="entityType"
      :fetch-url="konnectFetchUrl"
      @fetch:error="handleError"
      @fetch:success="handleSuccess"
      @loading="handleLoading"
    >
      <template #name-label>
        <b>Name (bolded)</b>
      </template>
      <template #name="{ rowValue }">
        <b>{{ rowValue }}</b>
      </template>
      <template #healthchecks="{ rowValue }">
        <ConfigCardItem
          v-for="propKey in ['active', 'passive']"
          :key="propKey"
          :item="{
            key: propKey,
            value: [{
              name: propKey,
              ...rowValue[propKey],
            }],
            type: ConfigurationSchemaType.JsonArray,
          }"
        />
        <ConfigCardItem
          :item="{
            key: 'threshold',
            value: rowValue.threshold,
            label: convertKeyToTitle('threshold'),
          }"
        />
      </template>
    </EntityBaseConfigCard>

    <h2>Kong Manager API</h2>
    <EntityBaseConfigCard
      :config="kongManagerConfig"
      :config-schema="configSchema"
      enable-terraform
      :entity-type="entityType"
      :fetch-url="kmFetchUrl"
      @fetch:error="handleError"
      @fetch:success="handleSuccess"
      @loading="handleLoading"
    />

    <h2>Mock Plugin with Nested Sensitive Fields</h2>
    <SchemaProvider :schema="mockPluginSchema">
      <EntityBaseConfigCard
        :config="mockPluginConfig"
        :config-schema="{}"
        :entity-type="SupportedEntityType.Plugin"
        fetch-url="/{workspace}/plugins/{id}"
        plugin-config-key="config"
        :plugin-config-schema="mockPluginConfigSchema"
      />
    </SchemaProvider>
  </div>
</template>

<script setup lang="ts">
import { computed, defineComponent, ref, toRef } from 'vue'
import type { ConfigurationSchema, KonnectBaseEntityConfig, KongManagerBaseEntityConfig, PluginConfigurationSchema } from '../../src'
import {
  EntityBaseConfigCard,
  EntityConfigCardView,
  ConfigurationSchemaType,
  ConfigCardItem,
  SupportedEntityType,
} from '../../src'
import { provideDeckCommandEditor } from '../../src/deck-editor'
import { useSchemaProvider } from '../../src/composables/useSchema'
import useStringHelpers from '../../src/composables/useStringHelpers'
const controlPlaneId = import.meta.env.VITE_KONNECT_CONTROL_PLANE_ID || ''
// replace with your own endpoint
const konnectFetchUrl = ref('/v2/control-planes/{controlPlaneId}/core-entities/services/{id}')
const kmFetchUrl = ref('/{workspace}/services/{id}')
// replace with you own ID
const entityType = SupportedEntityType.GatewayService
const entityId = '34a20e3c-38e3-49ce-920b-0f176ad720e6'
// const entityId = 'a8859647-45fd-4604-bb72-fea7eeae3618'

// Sample records for cloud gateway Terraform sandbox
const cloudGatewayNetworkRecord = {
  name: 'us-east-2-network',
  cloud_gateway_provider_account_id: '929b2449-c69f-44c4-b6ad-9ecec6f811ae',
  region: 'us-east-2',
  cidr_block: '10.0.0.0/16',
  availability_zones: ['use2-az1', 'use2-az2'],
}
const cloudGatewayTransitGatewayRecord = {
  network_id: '36ae63d3-efd1-4bec-b246-62aa5d3f5695',
  aws_transit_gateway: {
    name: 'us-east-2 transit gateway',
    cidr_blocks: ['10.0.0.0/8'],
    transit_gateway_attachment_config: {
      kind: 'aws-transit-gateway-attachment',
      ram_share_arn: 'arn:aws:ram:us-east-2:123456789012:resource-share/abc',
      transit_gateway_id: 'tgw-0123456789abcdef0',
    },
  },
}
const cloudGatewayPrivateDnsRecord = {
  name: 'us-east-2-private-dns',
  network_id: '36ae63d3-efd1-4bec-b246-62aa5d3f5695',
  private_dns_attachment_config: {
    aws_private_dns_resolver_attachment_config: {
      kind: 'aws-outbound-resolver',
      dns_config: { 'foobar.com': { remote_dns_server_ip_addresses: ['10.0.0.2'] } },
    },
  },
}

const { convertKeyToTitle } = useStringHelpers()

const enableDeckConfigCustomization = ref(false)
const enableDeckCallout = ref(false)

provideDeckCommandEditor()

const konnectConfig = computed<KonnectBaseEntityConfig>(() => ({
  app: 'konnect',
  apiBaseUrl: '/us/kong-api', // `/{geo}/kong-api`, with leading slash and no trailing slash; Consuming app would pass in something like `https://us.api.konghq.com`
  // Set the root `.env.development.local` variable to a control plane your PAT can access
  controlPlaneId,
  entityId,
  enableDeckConfig: {
    ...enableDeckConfigCustomization.value && {
      customization: {
        generateKonnectPat: async () => {
          await new Promise(resolve => setTimeout(resolve, 1000))
          return 'kpat_test'
        },
      },
    },
    calloutPreferenceKey: enableDeckCallout.value ? 'konnect-entities-base-config-card-deck-callout-sandbox' : undefined,
  },
  formatPreferenceKey: 'konnect-entities-base-config-card-format-sandbox',
}))

const kongManagerConfig = ref<KongManagerBaseEntityConfig>({
  app: 'kongManager',
  workspace: 'default',
  apiBaseUrl: '/kong-manager', // For local dev server proxy
  entityId,
  formatPreferenceKey: 'kong-manager-entities-base-config-card-format-sandbox',
  deckCalloutPreferenceKey: enableDeckCallout.value ? 'kong-manager-entities-base-config-card-deck-callout-sandbox' : undefined,
})

const configSchema = ref<ConfigurationSchema>({
  id: {
    type: ConfigurationSchemaType.Redacted,
    tooltip: 'This ID has a custom tooltip',
  },
  methods: {
    type: ConfigurationSchemaType.BadgeMethod,
  },
  healthchecks: {
    type: ConfigurationSchemaType.Json,
  },
})

// Mirrors what `PluginConfigCard` provides to `EntityBaseConfigCard`
const SchemaProvider = defineComponent({
  props: {
    schema: {
      type: Object,
      required: true,
    },
  },
  setup(props, { slots }) {
    useSchemaProvider(toRef(props, 'schema'))
    return () => slots.default?.()
  },
})

const authSchema = {
  type: 'record',
  fields: [
    { header_name: { type: 'string' } },
    { header_value: { type: 'string', encrypted: true } },
  ],
}
const modelSchema = {
  type: 'record',
  fields: [
    { name: { type: 'string' } },
    { provider: { type: 'string' } },
  ],
}
// Trimmed ai-proxy-advanced plugin schema
const mockPluginSchema = {
  fields: [
    {
      config: {
        type: 'record',
        fields: [
          {
            targets: {
              type: 'array',
              elements: {
                type: 'record',
                fields: [{ auth: authSchema }, { model: modelSchema }],
              },
            },
          },
          {
            embeddings: {
              type: 'record',
              fields: [{ auth: authSchema }, { model: modelSchema }],
            },
          },
        ],
      },
    },
  ],
}
const mockPluginConfigSchema: PluginConfigurationSchema = {
  targets: { type: ConfigurationSchemaType.Json },
  embeddings: { type: ConfigurationSchemaType.Json },
}
const mockPluginRecord = {
  id: 'a1b2c3d4-0000-4000-8000-000000000001',
  name: 'ai-proxy-advanced',
  enabled: true,
  protocols: ['http', 'https'],
  created_at: 1760000000,
  updated_at: 1760000000,
  config: {
    targets: [
      {
        auth: { header_name: 'Authorization', header_value: 'Bearer sk-target-secret' },
        model: { name: 'gpt-4o', provider: 'openai' },
      },
    ],
    embeddings: {
      auth: { header_name: 'api-key', header_value: 'sk-embeddings-secret' },
      model: { name: 'text-embedding-3-small', provider: 'openai' },
    },
  },
}
const mockPluginConfig: KongManagerBaseEntityConfig = {
  app: 'kongManager',
  workspace: 'default',
  apiBaseUrl: '/mock',
  entityId: mockPluginRecord.id,
  axiosRequestConfig: {
    // Serve the mock record without a network request
    adapter: async (config) => ({ data: mockPluginRecord, status: 200, statusText: 'OK', headers: {}, config }),
  },
}

const handleError = (err: any) => {
  console.log(`Error: ${err}`)
}

const handleSuccess = (entity: any) => {
  console.log(`Fetched: ${entity}`)
}

const handleLoading = (val: boolean) => {
  console.log(`Loading: ${val}`)
}
</script>

<style lang="scss" scoped>
.sandbox-container {
  padding: 40px;

  .sandbox-controls {
    display: flex;
    flex-direction: row;
    gap: 20px;
    margin-bottom: 20px;
  }
}
</style>
