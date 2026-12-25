<template>
  <FieldRenderer
    v-slot="slotProps"
    :match="({ path }) => path === 'config.client_jwk'"
  >
    <ClientJwkField v-bind="slotProps" />
  </FieldRenderer>
  <FieldRenderer
    v-slot="slotProps"
    :match="({ genericPath }) => genericPath === 'config.token_exchange.subject_token_issuers.*.verify_signature'"
  >
    <VerifySignatureField v-bind="slotProps" />
  </FieldRenderer>
  <!-- Record-array fields whose items are easier to work with as tabs -->
  <FieldRenderer
    v-slot="slotProps"
    :match="({ genericPath }) => genericPath in TABBED_ARRAY_FIELDS"
  >
    <ArrayField
      v-bind="slotProps"
      appearance="tabs"
      :item-label="(_: unknown, index: number) => tabbedItemLabel(slotProps.name, index)"
    />
  </FieldRenderer>
  <!-- Long free-text / key-material fields -->
  <FieldRenderer
    v-slot="slotProps"
    :match="({ genericPath }) => TEXTAREA_FIELDS.has(genericPath)"
  >
    <StringField
      v-bind="slotProps"
      multiline
    />
  </FieldRenderer>
  <!-- AI Manager requires an explicit cache token salt; other hosts leave it optional/auto-generated. -->
  <FieldRenderer
    v-slot="slotProps"
    :match="({ path }) => path === 'config.cache_tokens_salt'"
  >
    <StringField
      v-bind="slotProps"
      :required="isAiManager"
    />
  </FieldRenderer>

  <FieldRenderer
    v-slot="slotProps"
    :match="({ genericPath }) => genericPath === 'config.token_exchange.subject_token_issuers'"
  >
    <ArrayField
      v-bind="slotProps"
      appearance="tabs"
      :item-label="(_: unknown, index: number) => `#${index + 1} Issuer`"
    />
  </FieldRenderer>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ArrayField, FieldRenderer, StringField } from '@kong-ui-public/freeform'
import { usePluginContext } from '../../plugin-context'
import ClientJwkField from './ClientJwkField.vue'
import VerifySignatureField from './VerifySignatureField.vue'

// AI Manager relies on cache_tokens_salt to key its own token cache, so it must be
// explicitly set rather than left to Kong's auto-generation.
const openidConnectContext = usePluginContext('openid-connect')
const isAiManager = computed(() => openidConnectContext?.source === 'ai-manager')

// Record-array fields rendered with the tabbed ArrayField, mapped to their item tab
// titles ('#1 Upstream header', ... matching ClientJwkField's tab titles).
const TABBED_ARRAY_FIELDS: Record<string, string> = {
  'config.upstream_headers': 'Upstream header',
  'config.downstream_headers': 'Downstream header',
  'config.redis.sentinel_nodes': 'Sentinel node',
  'config.redis.cluster_nodes': 'Cluster node',
  'config.cluster_cache_redis.sentinel_nodes': 'Sentinel node',
  'config.cluster_cache_redis.cluster_nodes': 'Cluster node',
}

function tabbedItemLabel(name: string, index: number): string {
  const path = name.startsWith('$.') ? name.slice(2) : name
  return `#${index + 1} ${TABBED_ARRAY_FIELDS[path]}`
}

// Fields holding long free text or base64(url) key material — rendered as textareas.
const TEXTAREA_FIELDS = new Set([
  // Error response bodies
  'config.unauthorized_error_message',
  'config.forbidden_error_message',
  // JWK key-material members (RSA modulus/exponents, EC coordinates, symmetric keys)
  // Note: these fields are encrypted in the schema, textarea can not be masked, keep them as password input now.
  // 'config.client_jwk.*.d',
  // 'config.client_jwk.*.dp',
  // 'config.client_jwk.*.dq',
  // 'config.client_jwk.*.k',
  // 'config.client_jwk.*.n',
  // 'config.client_jwk.*.oth',
  // 'config.client_jwk.*.p',
  // 'config.client_jwk.*.q',
  // 'config.client_jwk.*.qi',
  // 'config.client_jwk.*.r',
  // 'config.client_jwk.*.t',
  // 'config.client_jwk.*.x',
  // 'config.client_jwk.*.y',
  // Each x5c chain entry is a full base64 DER certificate
  'config.client_jwk.*.x5c.*',
])
</script>
