import TerraformCodeBlock from './TerraformCodeBlock.vue'
import { SupportedEntityType } from '../../types'

const records = {
  [SupportedEntityType.AuthServer]: {
    audience: 'api://default',
    created_at: new Date().toISOString(),
    description: 'Lorem ipsum dolor sit amet.',
    id: '733f357b-f784-45e4-91b4-c4f875287bca',
    issuer: 'https://26bd3xvsmw5312at.us.identity.konghq.tech/auth',
    labels: { foo: 'bar' },
    metadata_uri: 'https://26bd3xvsmw5312at.us.identity.konghq.tech/auth/.well-known/openid-configuration',
    name: 'Auth server 1',
    signing_algorithm: 'RS256',
    trusted_origins: [],
    updated_at: new Date().toISOString(),
  },
  [SupportedEntityType.Route]: {
    destinations: [{ ip: '255.255.255.255', port: 123 }],
    https_redirect_status_code: 426,
    id: '15dea234-1725-4f5e-9564-ecb097a8f448',
    name: 'onboarding-ok-1682959038143',
    path_handling: 'v0',
    preserve_host: false,
    protocols: ['tcp'],
    regex_priority: 0,
    request_buffering: true,
    response_buffering: true,
    service: { id: 'b32e7e90-a3fb-450e-be12-454fc0f1925e' },
    sources: [{ ip: '255.255.255.255', port: 345 }],
    strip_path: true,
    tags: ['dev', 'prod'],
  },
  [SupportedEntityType.SchemaRegistry]: {
    provider: 'konnect-beta',
    confluent: {
      config: {
        authentication: {
          password: '${vault.env.password}',
          type: 'basic',
          username: 'bc',
        },
        endpoint: 'as',
        timeout_seconds: 10,
      },
    },
    name: 'schema-registry-demo',
    gateway_id: '7b2f8c6a-3e4b-4f6e-9a6d-2d8f3c1e9b42',
  },
  [SupportedEntityType.TlsTrustBundle]: {
    name: 'tls-trust-bundle-demo',
    gateway_id: '3c1e9b42-2d8f-4f6e-9a6d-7b2f8c6a3e4b',
    pem: '-----BEGIN CERTIFICATE-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA\n-----END CERTIFICATE-----',
  },
  [SupportedEntityType.CloudGatewayAddon]: {
    name: 'managed-cache',
    config: { kind: 'managed-cache.v0' },
  },
  [SupportedEntityType.CloudGatewayNetwork]: {
    id: '36ae63d3-efd1-4bec-b246-62aa5d3f5695',
    name: 'us-east-2-network',
    cloud_gateway_provider_account_id: '929b2449-c69f-44c4-b6ad-9ecec6f811ae',
    region: 'us-east-2',
    cidr_block: '10.0.0.0/16',
    availability_zones: ['use2-az1', 'use2-az2'],
    default: null,
  },
  [SupportedEntityType.CloudGatewayTransitGateway]: {
    network_id: '36ae63d3-efd1-4bec-b246-62aa5d3f5695',
    aws_transit_gateway: {
      name: 'us-east-2 transit gateway',
      cidr_blocks: ['10.0.0.0/8'],
      dns_config: [{ domain_proxy_list: ['foobar.com'], remote_dns_server_ip_addresses: ['10.0.0.2'] }],
      transit_gateway_attachment_config: {
        kind: 'aws-transit-gateway-attachment',
        ram_share_arn: 'arn:aws:ram:us-east-2:123456789012:resource-share/abc',
        transit_gateway_id: 'tgw-0123456789abcdef0',
      },
    },
  },
  [SupportedEntityType.CloudGatewayPrivateDns]: {
    name: 'us-east-2-private-dns',
    network_id: '36ae63d3-efd1-4bec-b246-62aa5d3f5695',
    private_dns_attachment_config: {
      aws_private_dns_resolver_attachment_config: {
        kind: 'aws-outbound-resolver',
        dns_config: { 'foobar.com': { remote_dns_server_ip_addresses: ['10.0.0.2'] } },
      },
    },
  },
}

describe('<TerraformCodeBlock />', () => {
  describe(`entity type: ${SupportedEntityType.Route}`, () => {
    it('renders the Terraform content correctly', () => {
      cy.mount(TerraformCodeBlock, {
        props: {
          entityRecord: records[SupportedEntityType.Route],
          entityType: SupportedEntityType.Route,
        },
      })

      cy.get('.terraform-config').should('be.visible')
    })
  })

  describe(`entity type: ${SupportedEntityType.AuthServer}`, () => {
    it('renders the Terraform content correctly', () => {
      cy.mount(TerraformCodeBlock, {
        props: {
          entityRecord: records[SupportedEntityType.AuthServer],
          entityType: SupportedEntityType.AuthServer,
        },
      })

      cy.get('.terraform-config').should('be.visible').should('contain.text', 'provider = konnect-beta')
    })
  })

  describe(`entity type: ${SupportedEntityType.SchemaRegistry}`, () => {
    it('renders and escapes Terraform interpolation in SchemaRegistry config', () => {
      cy.mount(TerraformCodeBlock, {
        props: {
          entityRecord: records[SupportedEntityType.SchemaRegistry],
          entityType: SupportedEntityType.SchemaRegistry,
        },
      })

      cy.get('.terraform-config')
        .should('be.visible')
        .and('contain.text', 'provider = konnect-beta')
        .and('contain.text', 'password = "$${vault.env.password}"')
        .and('not.contain.text', 'password = "${vault.env.password}"')
        .and('contain.text', 'name = "schema-registry-demo"')
        .and('contain.text', 'gateway_id = "7b2f8c6a-3e4b-4f6e-9a6d-2d8f3c1e9b42"')
    })
  })

  describe(`entity type: ${SupportedEntityType.TlsTrustBundle}`, () => {
    it('renders TlsTrustBundle Terraform config with konnect-beta provider', () => {
      cy.mount(TerraformCodeBlock, {
        props: {
          entityRecord: records[SupportedEntityType.TlsTrustBundle],
          entityType: SupportedEntityType.TlsTrustBundle,
        },
      })

      cy.get('.terraform-config')
        .should('be.visible')
        .and('contain.text', 'provider = konnect-beta')
        .and('contain.text', 'name = "tls-trust-bundle-demo"')
        .and('contain.text', 'gateway_id = "3c1e9b42-2d8f-4f6e-9a6d-7b2f8c6a3e4b"')
        .and('contain.text', 'pem = <<-TF_MULTILINE_EOT')
        .and('contain.text', '-----BEGIN CERTIFICATE-----')
        .and('contain.text', '-----END CERTIFICATE-----')
        .and('contain.text', 'TF_MULTILINE_EOT')
    })
  })

  describe(`entity type: ${SupportedEntityType.CloudGatewayAddon}`, () => {
    it('uses konnect_cloud_gateway_addon/ managed_cache resource header', () => {
      cy.mount(TerraformCodeBlock, {
        props: {
          entityRecord: records[SupportedEntityType.CloudGatewayAddon],
          entityType: SupportedEntityType.CloudGatewayAddon,
        },
      })

      cy.get('.terraform-config')
        .should('be.visible')
        .and('contain.text', 'resource "konnect_cloud_gateway_addon" "managed_cache"')
    })
  })

  describe('cloud gateway networking entity types', () => {
    it('renders konnect_cloud_gateway_network without control_plane_id', () => {
      cy.mount(TerraformCodeBlock, {
        props: {
          entityRecord: records[SupportedEntityType.CloudGatewayNetwork],
          entityType: SupportedEntityType.CloudGatewayNetwork,
        },
      })

      cy.get('.terraform-config')
        .should('be.visible')
        .and('contain.text', 'resource "konnect_cloud_gateway_network" "my_cloud_gateway_network"')
        .and('contain.text', 'cidr_block = "10.0.0.0/16"')
        .and('contain.text', 'region = "us-east-2"')
        .and('not.contain.text', 'control_plane_id')
        .and('not.contain.text', 'konnect_gateway_')
        .and('not.contain.text', 'default =')
    })

    it('renders konnect_cloud_gateway_transit_gateway with nested attachment config', () => {
      cy.mount(TerraformCodeBlock, {
        props: {
          entityRecord: records[SupportedEntityType.CloudGatewayTransitGateway],
          entityType: SupportedEntityType.CloudGatewayTransitGateway,
        },
      })

      cy.get('.terraform-config')
        .should('be.visible')
        .and('contain.text', 'resource "konnect_cloud_gateway_transit_gateway" "my_cloud_gateway_transit_gateway"')
        .and('contain.text', 'network_id = "36ae63d3-efd1-4bec-b246-62aa5d3f5695"')
        .and('contain.text', 'aws_transit_gateway = {')
        .and('contain.text', 'kind = "aws-transit-gateway-attachment"')
        .and('not.contain.text', 'control_plane_id')
    })

    it('renders konnect_cloud_gateway_private_dns and quotes domain-name map keys', () => {
      cy.mount(TerraformCodeBlock, {
        props: {
          entityRecord: records[SupportedEntityType.CloudGatewayPrivateDns],
          entityType: SupportedEntityType.CloudGatewayPrivateDns,
        },
      })

      cy.get('.terraform-config')
        .should('be.visible')
        .and('contain.text', 'resource "konnect_cloud_gateway_private_dns" "my_cloud_gateway_private_dns"')
        .and('contain.text', 'kind = "aws-outbound-resolver"')
        .and('contain.text', '"foobar.com" = {')
        .and('not.contain.text', 'control_plane_id')
    })
  })
})
