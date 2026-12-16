import type { RouteLocationRaw } from 'vue-router'
import type { DeckConfigOptions } from './deck'
import type { KonnectConfig, KongManagerConfig } from './index'

/**
 * These entity strings are used for generating terraform scripts.
 * Only add entity types that are supported by terraform. Use '_' instead of '-'.
 * DO NOT MODIFY THE VALUES OF THESE STRINGS.
 */
export enum SupportedEntityType {
  CaCertificate = 'ca_certificate',
  Certificate = 'certificate',
  Consumer = 'consumer',
  ConsumerGroup = 'consumer_group',
  GatewayService = 'service',
  Key = 'key',
  KeySet = 'set',
  Plugin = 'plugin',
  Route = 'route',
  SNI = 'sni',
  Upstream = 'upstream',
  Target = 'target',
  Vault = 'vault',
  Partial = 'partial',
  // Cloud Gateways add-on drives TR header `konnect_cloud_gateway_addon`
  // and skips generic pattern
  CloudGatewayAddon = 'cloud_gateway_addon',
  // Cloud Gateway networking: maps to konnect_cloud_gateway_* TF resources
  // Connectivity is one TF resource (cloud_gateway_transit_gateway). Attachment kind
  // (AWS TGW, VPC peering, Azure, GCP, etc) is a nested field on the record, not a
  // separate SupportedEntityType
  CloudGatewayNetwork = 'cloud_gateway_network',
  CloudGatewayTransitGateway = 'cloud_gateway_transit_gateway',
  CloudGatewayPrivateDns = 'cloud_gateway_private_dns',
  BackendCluster = 'backend_cluster',
  VirtualCluster = 'virtual_cluster',
  Listener = 'listener',
  ProducePolicy = 'produce_policy',
  ConsumePolicy = 'consume_policy',
  ClusterPolicy = 'cluster_policy',
  ListenerPolicy = 'listener_policy',
  SchemaRegistry = 'schema_registry',
  StaticKey = 'static_key',
  TlsTrustBundle = 'tls_trust_bundle',
  AuthServer = 'auth_server',
  AuthServerScopes = 'auth_server_scopes',
  AuthServerClaims = 'auth_server_claims',
  AuthServerClients = 'auth_server_clients',
  // Use this for any entity type that is not supported by terraform
  // If entityType is 'other' terraform scripts will not be available
  // Note: This is currently only supported by EntityBaseForm not EntityBaseConfigCard!!
  Other = 'other',
  // Custom plugin variants — used only for slideout deck YAML key generation.
  // Values map directly to decK YAML collection keys via `entityType + 's'`.
  PluginSchema = 'plugin_schema',
  CustomPlugin = 'custom_plugin',
  ClonedPlugin = 'cloned_plugin',
}

export const SupportedEntityTypesArray = Object.values(SupportedEntityType)

export const SupportedEntityDeckArray = [
  SupportedEntityType.CaCertificate,
  SupportedEntityType.Certificate,
  SupportedEntityType.Consumer,
  SupportedEntityType.ConsumerGroup,
  SupportedEntityType.GatewayService,
  SupportedEntityType.Key,
  SupportedEntityType.KeySet,
  SupportedEntityType.Plugin,
  SupportedEntityType.PluginSchema,
  SupportedEntityType.CustomPlugin,
  SupportedEntityType.ClonedPlugin,
  SupportedEntityType.Route,
  SupportedEntityType.Upstream,
  SupportedEntityType.Target,
  SupportedEntityType.Vault,
  SupportedEntityType.Partial,
] as const

export type SupportedEntityDeck = typeof SupportedEntityDeckArray[number]

export function isSupportedDeckEntityType(entityType: SupportedEntityType): boolean {
  return (SupportedEntityDeckArray as readonly SupportedEntityType[]).includes(entityType)
}

export const EventGatewayTypesArray = ['backend_cluster', 'virtual_cluster', 'listener', 'produce_policy', 'consume_policy', 'cluster_policy', 'listener_policy', 'schema_registry', 'static_key', 'tls_trust_bundle']

export const CloudGatewayNetworkingTypesArray = ['cloud_gateway_network', 'cloud_gateway_transit_gateway', 'cloud_gateway_private_dns']

export const IdentityTypesArray = ['auth_server', 'auth_server_scopes', 'auth_server_claims', 'auth_server_clients']

export interface BaseEntityConfig {
  /** the ID of the entity */
  entityId: string

  /**
   * The localStorage key to use while persisting the config format preference.
   *
   * If omitted, the preference will not be persisted.
   */
  formatPreferenceKey?: string
}

/** Konnect base form config */
export interface KonnectBaseEntityConfig extends KonnectConfig, BaseEntityConfig {
  enableDeckConfig?: boolean | DeckConfigOptions
}

/** Kong Manager base form config */
export interface KongManagerBaseEntityConfig extends KongManagerConfig, BaseEntityConfig {
  /**
   * The localStorage key to use while persisting the visibility preference for the
   * decK format callout. Omitting this will hide the callout in any case.
   */
  deckCalloutPreferenceKey?: string
}

export enum ConfigurationSchemaType {
  ID = 'id',
  IdArray = 'id-array',
  Text = 'plain-text', // default
  Date = 'date',
  Redacted = 'redacted',
  RedactedArray = 'redacted-array',
  Json = 'json',
  JsonArray = 'json-array',
  BadgeTag = 'badge-tag',
  CopyBadge = 'copy-badge',
  BadgeStatus = 'badge-status',
  BadgeMethod = 'badge-method',
  LinkInternal = 'link-internal',
  LinkExternal = 'link-external',
  ManagedBy = 'managed-by',
}

export enum ConfigurationSchemaSection {
  Basic = 'basic',
  Advanced = 'advanced', // default
  Plugin = 'plugin',
  Policy = 'policy',
}

export interface ConfigurationSchemaItem {
  // entry label and tooltip if label has one
  label?: string
  tooltip?: string
  // determines what component should be used to render the value
  type?: ConfigurationSchemaType
  // determines what order the entries are displayed in
  order?: number
  // determines whether or not to render the entry
  hidden?: boolean
  // determines which section the entry is displayed in
  section?: ConfigurationSchemaSection
  // if true, the entry will be rendered even if not provided in the response object
  forceShow?: boolean
}

export interface ConfigurationSchema {
  [key: string]: ConfigurationSchemaItem
}

export interface PluginConfigurationSchemaItem extends Omit<ConfigurationSchemaItem, 'section'> { }

export interface PluginConfigurationSchema {
  [key: string]: PluginConfigurationSchemaItem
}

export interface PolicyConfigurationSchema extends PluginConfigurationSchema { }

export interface RecordItem extends ConfigurationSchemaItem {
  key: string
  value: any
  /** When set, InternalLinkItem renders a real router-link instead of an emit-only button. */
  to?: RouteLocationRaw
  /** When set, InternalLinkItem renders this as a second line below the link/button text. */
  subtitle?: string
  /** When true, InternalLinkItem renders a loading indicator in place of the subtitle. */
  subtitleLoading?: boolean
}

export interface DefaultCommonFieldsConfigurationSchema {
  id: ConfigurationSchemaItem
  name: ConfigurationSchemaItem
  enabled: ConfigurationSchemaItem
  updated_at: ConfigurationSchemaItem
  created_at: ConfigurationSchemaItem
  managed_by: ConfigurationSchemaItem
  tags: ConfigurationSchemaItem
  labels: ConfigurationSchemaItem
  partials: ConfigurationSchemaItem
}

export interface ComponentAttrsData {
  tag: string
  attrs?: Record<string, any>
  childAttrs?: Record<string, any>
  text?: string
  additionalComponent?: string
}

// Runtime list of every option in the config card Format control
export const CONFIG_CARD_FORMATS = ['structured', 'yaml', 'json', 'terraform', 'deck'] as const

// Union of all format values, including structured property grid
export type ConfigCardFormat = (typeof CONFIG_CARD_FORMATS)[number]

// JSON/ YAML/ TR/ Deck tabs only- excludes structured (used for `codeBlockRecordFormatter`)
export type ConfigCardCodeFormat = Exclude<ConfigCardFormat, 'structured'>

/** Presentation and export context of `EntityConfigCardView`. No entity ID, endpoint or HTTP client is required. */
export interface EntityConfigCardViewConfig {
  app?: 'konnect' | 'kongManager'
  /** Kong Manager `--kong-addr` in generated decK commands. It is never requested. */
  apiBaseUrl?: string
  /** Workspace written into generated decK YAML */
  workspace?: string | null
  /** Konnect control plane name written into generated decK YAML */
  controlPlaneName?: string
  /** Regional Konnect `--konnect-addr` in generated decK commands */
  geoApiServerUrl?: string
  /** Konnect only: enable the decK format. Local command editing is available when the host provides the decK command editor. */
  enableDeckConfig?: boolean
}
