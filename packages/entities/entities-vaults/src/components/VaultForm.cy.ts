import type { KonnectVaultFormConfig, KongManagerVaultFormConfig, VaultAuthMethods, VaultLabelItem } from '../types'
import { h, ref } from 'vue'
import VaultForm from './VaultForm.vue'
import { vault } from '../../fixtures/mockData'
import { EntityBaseForm } from '@kong-ui-public/entities-shared'

const cancelRoute = { name: 'vaults-list' }

const baseConfigKonnect: KonnectVaultFormConfig = {
  app: 'konnect',
  controlPlaneId: '1234-abcd-ilove-dogs',
  apiBaseUrl: '/us/kong-api',
  cancelRoute,
  azureVaultProviderAvailable: false,
  fsVaultProviderAvailable: false,
  ttl: true,
  hcvAppRoleMethodAvailable: true,
  hcvCertMethodAvailable: true,
  hcvJwtMethodAvailable: true,
  hcvCspAuthMethodsAvailable: true,
  hcvSslVerifyAvailable: true,
}

const baseConfigKonnectTurnOffTTL: KonnectVaultFormConfig = {
  app: 'konnect',
  controlPlaneId: '1234-abcd-ilove-dogs',
  apiBaseUrl: '/us/kong-api',
  cancelRoute,
  azureVaultProviderAvailable: false,
  fsVaultProviderAvailable: false,
  ttl: false,
}

const baseConfigKM: KongManagerVaultFormConfig = {
  app: 'kongManager',
  workspace: 'default',
  apiBaseUrl: '/kong-manager',
  cancelRoute,
  azureVaultProviderAvailable: false,
  fsVaultProviderAvailable: false,
  ttl: true,
  awsStsEndpointUrlAvailable: true,
  hcvAppRoleMethodAvailable: true,
  hcvCertMethodAvailable: true,
  hcvJwtMethodAvailable: true,
  hcvCspAuthMethodsAvailable: true,
  hcvSslVerifyAvailable: true,
}

const baseConfigKMTurnOffTTL: KongManagerVaultFormConfig = {
  app: 'kongManager',
  workspace: 'default',
  apiBaseUrl: '/kong-manager',
  cancelRoute,
  azureVaultProviderAvailable: false,
  fsVaultProviderAvailable: false,
  ttl: false,
}

const cspMethods = ['aws_iam', 'aws_ec2', 'azure', 'gcp_gce', 'gcp_iam'] as const
type CspMethod = typeof cspMethods[number]

const cspFields = [
  'aws_auth_role',
  'aws_auth_region',
  'aws_login_path',
  'aws_access_key_id',
  'aws_secret_access_key',
  'aws_sts_endpoint_url',
  'aws_assume_role_arn',
  'aws_role_session_name',
  'aws_auth_nonce',
  'azure_auth_role',
  'azure_login_path',
  'gcp_auth_role',
  'gcp_login_path',
  'gcp_service_account',
  'gcp_jwt_exp',
] as const
type CspField = typeof cspFields[number]
const cspVisibility: Array<{ method: CspMethod, visible: CspField[] }> = [
  {
    method: 'aws_iam',
    visible: ['aws_auth_role', 'aws_auth_region', 'aws_login_path', 'aws_access_key_id', 'aws_secret_access_key', 'aws_sts_endpoint_url', 'aws_assume_role_arn', 'aws_role_session_name'],
  },
  {
    method: 'aws_ec2',
    visible: ['aws_auth_role', 'aws_auth_nonce', 'aws_login_path'],
  },
  {
    method: 'azure',
    visible: ['azure_auth_role', 'azure_login_path'],
  },
  {
    method: 'gcp_gce',
    visible: ['gcp_auth_role', 'gcp_login_path'],
  },
  {
    method: 'gcp_iam',
    visible: ['gcp_auth_role', 'gcp_login_path', 'gcp_service_account', 'gcp_jwt_exp'],
  },
]
const cspSubmit: Array<{ method: CspMethod, fields: Array<{ field: CspField, value: string, required: boolean }> }> = [
  {
    method: 'aws_iam',
    fields: [
      { field: 'aws_auth_role', value: 'aws-role', required: true },
      { field: 'aws_auth_region', value: 'ap-northeast-1', required: true },
      { field: 'aws_login_path', value: 'auth/aws/login', required: false },
      { field: 'aws_access_key_id', value: 'access-key-id', required: false },
      { field: 'aws_secret_access_key', value: 'secret-access-key', required: false },
      { field: 'aws_sts_endpoint_url', value: 'https://sts.internal.example.com', required: false },
      { field: 'aws_assume_role_arn', value: 'arn:aws:iam::123456789012:role/demo', required: false },
      { field: 'aws_role_session_name', value: 'kong-vault-session', required: false },
    ],
  },
  {
    method: 'aws_ec2',
    fields: [
      { field: 'aws_auth_role', value: 'aws-role', required: true },
      { field: 'aws_auth_nonce', value: 'nonce', required: true },
      { field: 'aws_login_path', value: 'auth/aws-ec2/login', required: false },
    ],
  },
  {
    method: 'azure',
    fields: [
      { field: 'azure_auth_role', value: 'azure-role', required: true },
      { field: 'azure_login_path', value: 'auth/azure/login', required: false },
    ],
  },
  {
    method: 'gcp_gce',
    fields: [
      { field: 'gcp_auth_role', value: 'gcp-role', required: true },
      { field: 'gcp_login_path', value: 'auth/gcp/login', required: false },
    ],
  },
  {
    method: 'gcp_iam',
    fields: [
      { field: 'gcp_auth_role', value: 'gcp-iam-role', required: true },
      { field: 'gcp_service_account', value: 'svc@example.iam.gserviceaccount.com', required: true },
      { field: 'gcp_jwt_exp', value: '300', required: true },
      { field: 'gcp_login_path', value: 'auth/gcp-iam/login', required: false },
    ],
  },
]

const encryptedCspFields: Record<CspMethod, CspField[]> = {
  aws_iam: ['aws_access_key_id', 'aws_secret_access_key'],
  aws_ec2: ['aws_auth_nonce'],
  azure: [],
  gcp_gce: [],
  gcp_iam: [],
}

function pickAuth(method: `${VaultAuthMethods}`): void {
  cy.getTestId('vault-form-config-hcv-auth_method').click()
  cy.get(`[data-testid="select-item-${method}"] button`).click()
}

function hcvFieldId(field: CspField): string {
  return `vault-form-config-hcv-${field}`
}

function checkSubmit(enabled: boolean): void {
  cy.getTestId('vault-create-form-submit').should(enabled ? 'be.enabled' : 'be.disabled')
}

function fillHcvField(field: CspField, value: string): void {
  cy.getTestId(hcvFieldId(field)).clear()
  cy.getTestId(hcvFieldId(field)).type(value)
}

function checkCspVisibility(): void {
  cspVisibility.forEach(({ method, visible }) => {
    pickAuth(method)
    cy.getTestId('vault-form-config-hcv-token').should('not.exist')

    const visibleSet = new Set(visible)
    cspFields.forEach((field) => {
      cy.getTestId(hcvFieldId(field)).should(visibleSet.has(field) ? 'be.visible' : 'not.exist')
    })
  })
}

function checkEncryptedFieldTypes(): void {
  cspMethods.forEach((method) => {
    pickAuth(method)

    encryptedCspFields[method].forEach((field) => {
      cy.getTestId(hcvFieldId(field))
        .should('have.attr', 'type', 'text')
        .and('have.css', '-webkit-text-security', 'disc')
    })
  })
}

function checkCspSubmit(): void {
  cspSubmit.forEach(({ method, fields }) => {
    const requiredFields = fields.filter(({ required }) => required)
    const optionalFields = fields.filter(({ required }) => !required)

    pickAuth(method)

    requiredFields.forEach(({ field }) => {
      cy.getTestId(hcvFieldId(field)).clear()
    })
    checkSubmit(false)

    requiredFields.forEach(({ field, value }, index) => {
      fillHcvField(field, value)
      checkSubmit(index === requiredFields.length - 1)
    })

    optionalFields.forEach(({ field, value }) => {
      fillHcvField(field, value)
      if (method === 'aws_ec2' && field === 'aws_login_path') {
        cy.getTestId(hcvFieldId('aws_auth_nonce')).should('have.value', 'nonce')
      }
      checkSubmit(true)
    })
  })
}

describe('<VaultForm />', () => {
  describe('Kong Manager', () => {
    const interceptKM = (params?: {
      mockData?: object
      alias?: string
    }) => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/vaults/*`,
        },
        {
          statusCode: 200,
          body: params?.mockData ?? vault,
        },
      ).as(params?.alias ?? 'getVault')
    }

    const interceptUpdate = (status = 200): void => {
      cy.intercept(
        {
          method: 'PATCH',
          url: `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/vaults/*`,
        },
        {
          statusCode: status,
          body: { ...vault, tags: ['tag1', 'tag2'] },
        },
      ).as('updateVault')
    }

    it('keeps the fetched token when changing the host', () => {
      interceptKM({ mockData: { ...vault, name: 'hcv', config: { host: 'vault.test', auth_method: 'token', token: 'saved' } } })
      interceptUpdate()
      cy.mount(() => h(VaultForm, { config: baseConfigKM, vaultId: vault.id }))
      cy.getTestId('vault-form-config-hcv-host').type('-other')
      cy.getTestId('vault-form-config-hcv-token').should('have.value', 'saved')
      cy.getTestId('vault-edit-form-submit').click()
      cy.wait('@updateVault').its('request.body.config').should('include', { host: 'vault.test-other', token: 'saved' })
    })

    it('should show create form', () => {
      cy.mount(VaultForm, {
        props: {
          config: baseConfigKM,
        },
      })

      cy.get('.kong-ui-entities-vault-form').should('be.visible')
      cy.get('.kong-ui-entities-vault-form form').should('be.visible')
      // button state
      cy.getTestId('vault-create-form-cancel').should('be.visible')
      cy.getTestId('vault-create-form-submit').should('be.visible')
      cy.getTestId('vault-create-form-cancel').should('be.enabled')
      cy.getTestId('vault-create-form-submit').should('be.disabled')

      // form fields - general
      cy.getTestId('vault-form-prefix').should('be.visible')
      cy.getTestId('vault-form-description').should('be.visible')
      cy.getTestId('vault-form-tags').should('be.visible')

      // vault provider selector
      cy.getTestId('vault-form-provider-env').should('exist').should('not.be.visible')
      cy.getTestId('vault-form-provider-aws').should('exist').should('not.be.visible')
      cy.getTestId('vault-form-provider-gcp').should('exist').should('not.be.visible')
      cy.getTestId('vault-form-provider-hcv').should('exist').should('not.be.visible')

      // form fields - kong
      cy.getTestId('vault-form-config-kong-prefix').should('be.visible')
      cy.getTestId('advanced-fields-collapse').should('not.exist')

      // form fields - aws
      cy.getTestId('provider-select').click({ force: true })
      cy.getTestId('vault-form-provider-aws').click({ force: true })
      cy.getTestId('vault-form-config-aws-region').should('be.visible')
      cy.getTestId('vault-form-config-aws-sts_endpoint_url').should('be.visible')
      cy.getTestId('advanced-fields-collapse').should('be.visible')

      // form fields - gcp
      cy.getTestId('provider-select').click({ force: true })
      cy.getTestId('vault-form-provider-gcp').click({ force: true })
      cy.getTestId('vault-form-config-gcp-project-id').should('be.visible')
      cy.getTestId('advanced-fields-collapse').should('be.visible')

      // form fields - hcv
      cy.getTestId('provider-select').click({ force: true })
      cy.getTestId('vault-form-provider-hcv').click({ force: true })
      cy.getTestId('vault-form-config-hcv-protocol').should('be.visible')
      cy.getTestId('vault-form-config-hcv-host').should('be.visible')
      cy.getTestId('vault-form-config-hcv-port').should('be.visible')
      cy.getTestId('vault-form-config-hcv-mount').should('be.visible')
      cy.getTestId('vault-form-config-hcv-kv').should('be.visible')
      cy.getTestId('vault-form-config-hcv-namespace').should('be.visible')
      cy.getTestId('vault-form-config-hcv-ssl_verify').should('be.visible').should('be.checked')
      cy.getTestId('vault-form-config-hcv-auth_method').should('be.visible')
      cy.getTestId('vault-form-config-hcv-token').should('be.visible')

      cy.getTestId('vault-form-config-hcv-auth_method').click()
      cy.get('[data-testid="select-item-kubernetes"] button').click()
      cy.getTestId('vault-form-config-hcv-token').should('not.exist')
      cy.getTestId('vault-form-config-hcv-kube_role').should('be.visible')
      cy.getTestId('vault-form-config-hcv-kube_api_token_file').should('be.visible')

      cy.getTestId('vault-form-config-hcv-auth_method').click()
      cy.get('[data-testid="select-item-approle"] button').click()
      cy.getTestId('vault-form-config-hcv-token').should('not.exist')
      cy.getTestId('vault-form-config-hcv-approle_role_id').should('be.visible')
      cy.getTestId('vault-form-config-hcv-approle_secret_id').should('be.visible')

      cy.getTestId('vault-form-config-hcv-auth_method').click()
      cy.get('[data-testid="select-item-cert"] button').click()
      cy.getTestId('vault-form-config-hcv-token').should('not.exist')
      cy.getTestId('vault-form-config-hcv-cert_auth_cert').should('be.visible')

      cy.getTestId('vault-form-config-hcv-auth_method').click()
      cy.get('[data-testid="select-item-jwt"] button').click()
      cy.getTestId('vault-form-config-hcv-token').should('not.exist')
      cy.getTestId('vault-form-config-hcv-oauth2_client_id').should('be.visible')
      cy.getTestId('vault-form-config-hcv-oauth2_audiences').should('be.visible')
      checkCspVisibility()
      checkEncryptedFieldTypes()

      cy.getTestId('advanced-fields-collapse').should('be.visible')
    })

    it('should show create form - with turn off TTL', () => {
      cy.mount(VaultForm, {
        props: {
          config: baseConfigKMTurnOffTTL,
        },
      })

      cy.get('.kong-ui-entities-vault-form').should('be.visible')
      cy.get('.kong-ui-entities-vault-form form').should('be.visible')
      // button state
      cy.getTestId('vault-create-form-cancel').should('be.visible')
      cy.getTestId('vault-create-form-submit').should('be.visible')
      cy.getTestId('vault-create-form-cancel').should('be.enabled')
      cy.getTestId('vault-create-form-submit').should('be.disabled')

      // form fields - general
      cy.getTestId('vault-form-prefix').should('be.visible')
      cy.getTestId('vault-form-description').should('be.visible')
      cy.getTestId('vault-form-tags').should('be.visible')

      // vault provider selector
      cy.getTestId('vault-form-provider-env').should('exist').should('not.be.visible')
      cy.getTestId('vault-form-provider-aws').should('exist').should('not.be.visible')
      cy.getTestId('vault-form-provider-gcp').should('exist').should('not.be.visible')
      cy.getTestId('vault-form-provider-hcv').should('exist').should('not.be.visible')

      // form fields - kong
      cy.getTestId('vault-form-config-kong-prefix').should('be.visible')
      cy.getTestId('advanced-fields-collapse').should('not.exist')

      // form fields - aws
      cy.getTestId('provider-select').click({ force: true })
      cy.getTestId('vault-form-provider-aws').click({ force: true })
      cy.getTestId('vault-form-config-aws-region').should('be.visible')
      cy.getTestId('vault-form-config-aws-sts_endpoint_url').should('not.exist')
      cy.getTestId('advanced-fields-collapse').should('not.exist')

      // form fields - gcp
      cy.getTestId('provider-select').click({ force: true })
      cy.getTestId('vault-form-provider-gcp').click({ force: true })
      cy.getTestId('vault-form-config-gcp-project-id').should('be.visible')
      cy.getTestId('advanced-fields-collapse').should('not.exist')

      // form fields - hcv
      cy.getTestId('provider-select').click({ force: true })
      cy.getTestId('vault-form-provider-hcv').click({ force: true })
      cy.getTestId('vault-form-config-hcv-protocol').should('be.visible')
      cy.getTestId('vault-form-config-hcv-host').should('be.visible')
      cy.getTestId('vault-form-config-hcv-port').should('be.visible')
      cy.getTestId('vault-form-config-hcv-mount').should('be.visible')
      cy.getTestId('vault-form-config-hcv-kv').should('be.visible')
      cy.getTestId('vault-form-config-hcv-namespace').should('be.visible')
      cy.getTestId('vault-form-config-hcv-ssl_verify').should('not.exist')
      cy.getTestId('vault-form-config-hcv-auth_method').should('be.visible')
      cy.getTestId('vault-form-config-hcv-token').should('be.visible')
      cy.getTestId('vault-form-config-hcv-auth_method').click({ force: true })
      cspMethods.forEach((method) => {
        cy.get(`[data-testid="select-item-${method}"]`).should('not.exist')
      })
      cy.get('[data-testid="select-item-kubernetes"] button').click({ force: true })
      cy.getTestId('vault-form-config-hcv-token').should('not.exist')
      cy.getTestId('vault-form-config-hcv-kube_role').should('be.visible')
      cy.getTestId('vault-form-config-hcv-kube_api_token_file').should('be.visible')
      cy.getTestId('advanced-fields-collapse').should('not.exist')
    })

    it('should correctly handle button state - create', () => {
      cy.mount(VaultForm, {
        props: {
          config: baseConfigKM,
        },
      })

      cy.get('.kong-ui-entities-vault-form').should('be.visible')
      // default button state
      cy.getTestId('vault-create-form-cancel').should('be.visible')
      cy.getTestId('vault-create-form-submit').should('be.visible')
      cy.getTestId('vault-create-form-cancel').should('be.enabled')
      cy.getTestId('vault-create-form-submit').should('be.disabled')
      // enables save when required fields have values
      // form fields - general
      cy.getTestId('vault-form-prefix').type(vault.prefix)

      // form fields - kong
      cy.getTestId('vault-form-config-kong-prefix').type(vault.config.prefix)
      cy.getTestId('vault-create-form-submit').should('be.enabled')
      // disables save when required field is cleared
      cy.getTestId('vault-form-config-kong-prefix').clear()
      cy.getTestId('vault-create-form-submit').should('be.disabled')

      // form fields - aws
      cy.getTestId('provider-select').click({ force: true })
      cy.getTestId('vault-form-provider-aws').click({ force: true })
      cy.getTestId('vault-create-form-submit').should('be.disabled')
      cy.getTestId('vault-form-config-aws-region').click({ force: true })
      cy.get('.vault-form-config-fields-container .select-item:eq(0) button').click({ force: true })
      cy.getTestId('vault-create-form-submit').should('be.enabled')

      // form fields - gcp
      cy.getTestId('provider-select').click({ force: true })
      cy.getTestId('vault-form-provider-gcp').click({ force: true })
      cy.getTestId('vault-create-form-submit').should('be.disabled')
      cy.getTestId('vault-form-config-gcp-project-id').type('test123')
      cy.getTestId('vault-create-form-submit').should('be.enabled')
      // disables save when required field is cleared
      cy.getTestId('vault-form-config-gcp-project-id').clear()
      cy.getTestId('vault-create-form-submit').should('be.disabled')

      // form fields - hcv
      cy.getTestId('provider-select').click({ force: true })
      cy.getTestId('vault-form-provider-hcv').click({ force: true })
      cy.getTestId('vault-form-config-hcv-protocol').click({ force: true })
      cy.get('[data-testid="select-item-http"] button').click({ force: true })
      cy.getTestId('vault-form-config-hcv-host').type('localhost')
      cy.getTestId('vault-form-config-hcv-mount').type('mount')
      cy.getTestId('vault-form-config-hcv-kv').click({ force: true })
      cy.get('[data-testid="select-item-v1"] button').click()
      cy.getTestId('vault-form-config-hcv-token').type('token')
      cy.getTestId('vault-create-form-submit').should('be.enabled')

      cy.getTestId('vault-form-config-hcv-auth_method').click()
      cy.get('[data-testid="select-item-kubernetes"] button').click()
      cy.getTestId('vault-create-form-submit').should('be.enabled')

      cy.getTestId('vault-form-config-hcv-auth_method').click()
      cy.get('[data-testid="select-item-approle"] button').click()
      cy.getTestId('vault-create-form-submit').should('be.disabled')
      cy.getTestId('vault-form-config-hcv-approle_role_id').type('id')
      cy.getTestId('vault-create-form-submit').should('be.enabled')

      cy.getTestId('vault-form-config-hcv-auth_method').click()
      cy.get('[data-testid="select-item-cert"] button').click()
      cy.getTestId('vault-create-form-submit').should('be.disabled')
      cy.getTestId('vault-form-config-hcv-cert_auth_role_name').type('name')
      cy.getTestId('vault-form-config-hcv-cert_auth_cert').type('cert')
      cy.getTestId('vault-form-config-hcv-cert_auth_cert_key').type('key')
      cy.getTestId('vault-create-form-submit').should('be.enabled')

      cy.getTestId('vault-form-config-hcv-auth_method').click()
      cy.get('[data-testid="select-item-jwt"] button').click()
      cy.getTestId('vault-create-form-submit').should('be.disabled')
      cy.getTestId('vault-form-config-hcv-oauth2_client_id').type('id')
      cy.getTestId('vault-form-config-hcv-oauth2_client_secret').type('secret')
      cy.getTestId('vault-form-config-hcv-jwt_role').type('name')
      cy.getTestId('vault-form-config-hcv-oauth2_token_endpoint').type('endpoint')
      cy.getTestId('vault-form-config-hcv-oauth2_client_secret').should('have.value', 'secret')
      cy.getTestId('vault-create-form-submit').should('be.enabled')
      checkCspSubmit()

      // disables save when required field is cleared - general
      cy.getTestId('vault-form-prefix').clear()
      cy.getTestId('vault-create-form-submit').should('be.disabled')
    })

    it('should show azure-certs fields and validate required fields', () => {
      cy.mount(VaultForm, {
        props: {
          config: {
            ...baseConfigKM,
            azureCertsVaultProviderAvailable: true,
          },
        },
      })

      cy.get('.kong-ui-entities-vault-form').should('be.visible')
      cy.getTestId('vault-form-prefix').type(vault.prefix)

      // switch to azure-certs provider
      cy.getTestId('provider-select').click({ force: true })
      cy.getTestId('vault-form-provider-azure-certs').click({ force: true })

      // required fields are visible
      cy.getTestId('vault-form-config-azure-certs-vault-uri').should('be.visible')
      cy.getTestId('vault-form-config-azure-certs-credentials-prefix').should('be.visible')

      // optional fields are visible
      cy.getTestId('vault-form-config-azure-certs-client-id').should('be.visible')
      cy.getTestId('vault-form-config-azure-certs-tenant-id').should('be.visible')

      // ttl advanced section is visible
      cy.getTestId('advanced-fields-collapse').should('be.visible')

      // credentials_prefix has default value AZURE
      cy.getTestId('vault-form-config-azure-certs-credentials-prefix').should('have.value', 'AZURE')

      // ttl has default value 3600
      cy.getTestId('vault-ttl-input').should('have.value', '3600')

      // submit disabled until vault_uri is filled
      cy.getTestId('vault-create-form-submit').should('be.disabled')
      cy.getTestId('vault-form-config-azure-certs-vault-uri').type('https://my-vault.vault.azure.net')
      cy.getTestId('vault-create-form-submit').should('be.enabled')

      // clears vault_uri → submit disabled again
      cy.getTestId('vault-form-config-azure-certs-vault-uri').clear()
      cy.getTestId('vault-create-form-submit').should('be.disabled')
    })

    it('should show edit form', () => {
      interceptKM()

      cy.mount(VaultForm, {
        props: {
          config: baseConfigKM,
          vaultId: vault.id,
        },
      })

      cy.wait('@getVault')
      cy.get('.kong-ui-entities-vault-form').should('be.visible')
      // button state
      cy.getTestId('vault-edit-form-cancel').should('be.visible')
      cy.getTestId('vault-edit-form-submit').should('be.visible')
      cy.getTestId('vault-edit-form-cancel').should('be.enabled')
      cy.getTestId('vault-edit-form-submit').should('be.disabled')

      // form fields
      cy.getTestId('vault-form-prefix').should('have.value', vault.prefix)
      cy.getTestId('vault-form-description').should('have.value', vault.description)
      cy.getTestId('vault-form-config-kong-prefix').should('have.value', vault.config.prefix)
      cy.getTestId('advanced-fields-collapse').should('not.exist')
    })

    it('should show edit form - with turn off TTL', () => {
      interceptKM()

      cy.mount(VaultForm, {
        props: {
          config: baseConfigKMTurnOffTTL,
          vaultId: vault.id,
        },
      })

      cy.wait('@getVault')
      cy.get('.kong-ui-entities-vault-form').should('be.visible')
      // button state
      cy.getTestId('vault-edit-form-cancel').should('be.visible')
      cy.getTestId('vault-edit-form-submit').should('be.visible')
      cy.getTestId('vault-edit-form-cancel').should('be.enabled')
      cy.getTestId('vault-edit-form-submit').should('be.disabled')

      // form fields
      cy.getTestId('vault-form-prefix').should('have.value', vault.prefix)
      cy.getTestId('vault-form-description').should('have.value', vault.description)
      cy.getTestId('vault-form-config-kong-prefix').should('have.value', vault.config.prefix)
      cy.getTestId('advanced-fields-collapse').should('not.exist')

      // form fields - aws
      cy.getTestId('provider-select').click({ force: true })
      cy.getTestId('vault-form-provider-aws').click({ force: true })
      cy.getTestId('advanced-fields-collapse').should('not.exist')
    })

    it('should correctly handle button state - edit', () => {
      interceptKM()

      cy.mount(VaultForm, {
        props: {
          config: baseConfigKM,
          vaultId: vault.id,
        },
      })

      cy.wait('@getVault')
      cy.get('.kong-ui-entities-vault-form').should('be.visible')
      // default button state
      cy.getTestId('vault-edit-form-cancel').should('be.visible')
      cy.getTestId('vault-edit-form-submit').should('be.visible')
      cy.getTestId('vault-edit-form-cancel').should('be.enabled')
      cy.getTestId('vault-edit-form-submit').should('be.disabled')
      // enables save when form has changes
      cy.getTestId('vault-form-config-kong-prefix').type('edited')
      cy.getTestId('vault-edit-form-submit').should('be.enabled')
      // disables save when required field is cleared
      cy.getTestId('vault-form-prefix').clear()
      cy.getTestId('vault-edit-form-submit').should('be.disabled')
    })

    it('should disable vault provider field - edit', () => {
      interceptKM()

      cy.mount(VaultForm, {
        props: {
          config: baseConfigKM,
          vaultId: vault.id,
        },
      })

      cy.wait('@getVault')
      cy.get('.kong-ui-entities-vault-form').should('be.visible')
      cy.getTestId('provider-select').should('be.disabled')
    })

    it('should handle error state - failed to load vault', () => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKM.apiBaseUrl}/${baseConfigKM.workspace}/vaults/*`,
        },
        {
          statusCode: 404,
          body: {},
        },
      ).as('getVault')

      cy.mount(VaultForm, {
        props: {
          config: baseConfigKM,
          vaultId: vault.id,
        },
      })

      cy.wait('@getVault')
      cy.get('.kong-ui-entities-vault-form').should('be.visible')
      // error state is displayed
      cy.getTestId('form-fetch-error').should('be.visible')
      // buttons and form hidden
      cy.getTestId('vault-edit-form-cancel').should('not.exist')
      cy.getTestId('vault-edit-form-submit').should('not.exist')
      cy.get('.kong-ui-entities-vault-form form').should('not.exist')
    })

    it('update event should be emitted when Vault was edited', () => {
      interceptKM()
      interceptUpdate()

      cy.mount(VaultForm, {
        props: {
          config: baseConfigKM,
          vaultId: vault.id,
          onUpdate: cy.spy().as('onUpdateSpy'),
        },
      }).then(({ wrapper }) => wrapper)
        .as('vueWrapper')

      cy.wait('@getVault')
      cy.getTestId('vault-form-tags').clear()
      cy.getTestId('vault-form-tags').type('tag1,tag2')

      cy.get('@vueWrapper').then(wrapper => wrapper.findComponent(EntityBaseForm)
        .vm.$emit('submit'))

      cy.wait('@updateVault')

      cy.get('@onUpdateSpy').should('have.been.calledOnce')
    })

    it('should disable vault provider options except `env` when not supported', () => {
      cy.mount(VaultForm, {
        props: {
          config: {
            ...baseConfigKM,
            gatewayInfo: {
              edition: 'community',
              version: '3.3.0.0',
            },
          },
        },
      })

      cy.get('.kong-ui-entities-vault-form').should('be.visible')
      cy.getTestId('vault-form-provider-env').parents('button').first().should('be.enabled')
      cy.getTestId('vault-form-provider-aws').parents('button').first().should('be.disabled')
      cy.getTestId('vault-form-provider-gcp').parents('button').first().should('be.disabled')
      cy.getTestId('vault-form-provider-hcv').parents('button').first().should('be.disabled')
    })
  })

  describe('Konnect', () => {
    const interceptKonnect = (params?: {
      mockData?: object
      alias?: string
    }) => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/vaults/*`,
        },
        {
          statusCode: 200,
          body: params?.mockData ?? vault,
        },
      ).as(params?.alias ?? 'getVault')
    }

    const interceptUpdate = (status = 200): void => {
      cy.intercept(
        {
          method: 'PUT',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/vaults/*`,
        },
        {
          statusCode: status,
          body: { ...vault, tags: ['tag1', 'tag2'] },
        },
      ).as('updateVault')
    }

    it('should show create form', () => {
      cy.mount(VaultForm, {
        props: {
          config: baseConfigKonnect,
        },
      })

      cy.get('.kong-ui-entities-vault-form').should('be.visible')
      cy.get('.kong-ui-entities-vault-form form').should('be.visible')
      // button state
      cy.getTestId('vault-create-form-cancel').should('be.visible')
      cy.getTestId('vault-create-form-submit').should('be.visible')
      cy.getTestId('vault-create-form-cancel').should('be.enabled')
      cy.getTestId('vault-create-form-submit').should('be.disabled')

      // form fields - general
      cy.getTestId('vault-form-prefix').should('be.visible')
      cy.getTestId('vault-form-description').should('be.visible')
      cy.getTestId('vault-form-tags').should('be.visible')

      // vault provider selector
      cy.getTestId('vault-form-provider-konnect').should('exist').should('not.be.visible')
      cy.getTestId('vault-form-provider-env').should('exist').should('not.be.visible')
      cy.getTestId('vault-form-provider-aws').should('exist').should('not.be.visible')
      cy.getTestId('vault-form-provider-gcp').should('exist').should('not.be.visible')
      cy.getTestId('vault-form-provider-hcv').should('exist').should('not.be.visible')

      // form fields - konnect
      cy.getTestId('vault-form-config-kong-prefix').should('not.exist')
      cy.getTestId('advanced-fields-collapse').should('not.exist')

      // form fields - env
      cy.getTestId('provider-select').click({ force: true })
      cy.getTestId('vault-form-provider-env').click({ force: true })
      cy.getTestId('vault-form-config-kong-prefix').should('be.visible')
      cy.getTestId('advanced-fields-collapse').should('not.exist')

      // form fields - aws
      cy.getTestId('provider-select').click({ force: true })
      cy.getTestId('vault-form-provider-aws').click({ force: true })
      cy.getTestId('vault-form-config-aws-region').should('be.visible')
      cy.getTestId('advanced-fields-collapse').should('be.visible')

      // form fields - gcp
      cy.getTestId('provider-select').click({ force: true })
      cy.getTestId('vault-form-provider-gcp').click({ force: true })
      cy.getTestId('vault-form-config-gcp-project-id').should('be.visible')
      cy.getTestId('advanced-fields-collapse').should('be.visible')

      // form fields - hcv
      cy.getTestId('provider-select').click({ force: true })
      cy.getTestId('vault-form-provider-hcv').click({ force: true })
      cy.getTestId('vault-form-config-hcv-protocol').should('be.visible')
      cy.getTestId('vault-form-config-hcv-host').should('be.visible')
      cy.getTestId('vault-form-config-hcv-port').should('be.visible')
      cy.getTestId('vault-form-config-hcv-mount').should('be.visible')
      cy.getTestId('vault-form-config-hcv-kv').should('be.visible')
      cy.getTestId('vault-form-config-hcv-namespace').should('be.visible')
      cy.getTestId('vault-form-config-hcv-ssl_verify').should('be.visible').should('be.checked')
      cy.getTestId('vault-form-config-hcv-auth_method').should('be.visible')
      cy.getTestId('vault-form-config-hcv-token').should('be.visible')

      cy.getTestId('vault-form-config-hcv-auth_method').click()
      cy.get('[data-testid="select-item-kubernetes"] button').click()
      cy.getTestId('vault-form-config-hcv-token').should('not.exist')
      cy.getTestId('vault-form-config-hcv-kube_role').should('be.visible')
      cy.getTestId('vault-form-config-hcv-kube_api_token_file').should('be.visible')

      cy.getTestId('vault-form-config-hcv-auth_method').click()
      cy.get('[data-testid="select-item-approle"] button').click()
      cy.getTestId('vault-form-config-hcv-token').should('not.exist')
      cy.getTestId('vault-form-config-hcv-approle_role_id').should('be.visible')
      cy.getTestId('vault-form-config-hcv-approle_secret_id').should('be.visible')

      cy.getTestId('vault-form-config-hcv-auth_method').click()
      cy.get('[data-testid="select-item-cert"] button').click()
      cy.getTestId('vault-form-config-hcv-token').should('not.exist')
      cy.getTestId('vault-form-config-hcv-cert_auth_cert').should('be.visible')

      cy.getTestId('vault-form-config-hcv-auth_method').click()
      cy.get('[data-testid="select-item-jwt"] button').click()
      cy.getTestId('vault-form-config-hcv-token').should('not.exist')
      cy.getTestId('vault-form-config-hcv-oauth2_client_id').should('be.visible')
      cy.getTestId('vault-form-config-hcv-oauth2_audiences').should('be.visible')
      checkCspVisibility()
      checkEncryptedFieldTypes()

      cy.getTestId('advanced-fields-collapse').should('be.visible')
    })

    it('should show create form - with turn off TTL', () => {
      cy.mount(VaultForm, {
        props: {
          config: baseConfigKonnectTurnOffTTL,
        },
      })

      cy.get('.kong-ui-entities-vault-form').should('be.visible')
      cy.get('.kong-ui-entities-vault-form form').should('be.visible')
      // button state
      cy.getTestId('vault-create-form-cancel').should('be.visible')
      cy.getTestId('vault-create-form-submit').should('be.visible')
      cy.getTestId('vault-create-form-cancel').should('be.enabled')
      cy.getTestId('vault-create-form-submit').should('be.disabled')

      // form fields - general
      cy.getTestId('vault-form-prefix').should('be.visible')
      cy.getTestId('vault-form-description').should('be.visible')
      cy.getTestId('vault-form-tags').should('be.visible')

      // vault provider selector
      cy.getTestId('vault-form-provider-konnect').should('exist').should('not.be.visible')
      cy.getTestId('vault-form-provider-env').should('exist').should('not.be.visible')
      cy.getTestId('vault-form-provider-aws').should('exist').should('not.be.visible')
      cy.getTestId('vault-form-provider-gcp').should('exist').should('not.be.visible')
      cy.getTestId('vault-form-provider-hcv').should('exist').should('not.be.visible')

      // form fields - konnect
      cy.getTestId('vault-form-config-kong-prefix').should('not.exist')
      cy.getTestId('advanced-fields-collapse').should('not.exist')

      // form fields - env
      cy.getTestId('provider-select').click({ force: true })
      cy.getTestId('vault-form-provider-env').click({ force: true })
      cy.getTestId('vault-form-config-kong-prefix').should('be.visible')
      cy.getTestId('advanced-fields-collapse').should('not.exist')

      // form fields - aws
      cy.getTestId('provider-select').click({ force: true })
      cy.getTestId('vault-form-provider-aws').click({ force: true })
      cy.getTestId('vault-form-config-aws-region').should('be.visible')
      cy.getTestId('advanced-fields-collapse').should('not.exist')

      // form fields - gcp
      cy.getTestId('provider-select').click({ force: true })
      cy.getTestId('vault-form-provider-gcp').click({ force: true })
      cy.getTestId('vault-form-config-gcp-project-id').should('be.visible')
      cy.getTestId('advanced-fields-collapse').should('not.exist')

      // form fields - hcv
      cy.getTestId('provider-select').click({ force: true })
      cy.getTestId('vault-form-provider-hcv').click({ force: true })
      cy.getTestId('vault-form-config-hcv-protocol').should('be.visible')
      cy.getTestId('vault-form-config-hcv-host').should('be.visible')
      cy.getTestId('vault-form-config-hcv-port').should('be.visible')
      cy.getTestId('vault-form-config-hcv-mount').should('be.visible')
      cy.getTestId('vault-form-config-hcv-kv').should('be.visible')
      cy.getTestId('vault-form-config-hcv-namespace').should('be.visible')
      cy.getTestId('vault-form-config-hcv-ssl_verify').should('not.exist')
      cy.getTestId('vault-form-config-hcv-auth_method').should('be.visible')
      cy.getTestId('vault-form-config-hcv-token').should('be.visible')
      cy.getTestId('vault-form-config-hcv-auth_method').click({ force: true })
      cspMethods.forEach((method) => {
        cy.get(`[data-testid="select-item-${method}"]`).should('not.exist')
      })
      cy.get('[data-testid="select-item-kubernetes"] button').click({ force: true })
      cy.getTestId('vault-form-config-hcv-token').should('not.exist')
      cy.getTestId('vault-form-config-hcv-kube_role').should('be.visible')
      cy.getTestId('vault-form-config-hcv-kube_api_token_file').should('be.visible')
      cy.getTestId('advanced-fields-collapse').should('not.exist')
    })

    it('should correctly handle button state - create', () => {
      cy.mount(VaultForm, {
        props: {
          config: baseConfigKonnect,
        },
      })

      cy.get('.kong-ui-entities-vault-form').should('be.visible')
      // default button state
      cy.getTestId('vault-create-form-cancel').should('be.visible')
      cy.getTestId('vault-create-form-submit').should('be.visible')
      cy.getTestId('vault-create-form-cancel').should('be.enabled')
      cy.getTestId('vault-create-form-submit').should('be.disabled')
      // enables save when required fields have values
      // form fields - general
      cy.getTestId('vault-form-prefix').type(vault.prefix)

      // form fields - konnect
      cy.getTestId('vault-create-form-submit').should('be.enabled')

      // form fields - env
      cy.getTestId('provider-select').click({ force: true })
      cy.getTestId('vault-form-provider-env').click({ force: true })
      cy.getTestId('vault-form-config-kong-prefix').type(vault.config.prefix)
      cy.getTestId('vault-create-form-submit').should('be.enabled')
      // disables save when required field is cleared
      cy.getTestId('vault-form-config-kong-prefix').clear()
      cy.getTestId('vault-create-form-submit').should('be.disabled')

      // form fields - aws
      cy.getTestId('provider-select').click({ force: true })
      cy.getTestId('vault-form-provider-aws').click({ force: true })
      cy.getTestId('vault-create-form-submit').should('be.disabled')

      // advanced fields form
      cy.getTestId('collapse-trigger-content').click()
      cy.getTestId('vault-ttl-input').type('123')
      cy.getTestId('vault-neg-ttl-input').type('456')
      cy.getTestId('vault-resurrect-ttl-input').type('789')

      cy.getTestId('vault-form-config-aws-region').click({ force: true })
      cy.get('.vault-form-config-fields-container .select-item:eq(0) button').click({ force: true })

      cy.getTestId('vault-create-form-submit').should('be.enabled')

      // form fields - gcp
      cy.getTestId('provider-select').click({ force: true })
      cy.getTestId('vault-form-provider-gcp').click({ force: true })
      cy.getTestId('vault-create-form-submit').should('be.disabled')

      // advanced fields form
      cy.getTestId('vault-ttl-input').type('123')
      cy.getTestId('vault-neg-ttl-input').type('456')
      cy.getTestId('vault-resurrect-ttl-input').type('789')

      cy.getTestId('vault-form-config-gcp-project-id').type('test123')
      cy.getTestId('vault-create-form-submit').should('be.enabled')
      // disables save when required field is cleared
      cy.getTestId('vault-form-config-gcp-project-id').clear()
      cy.getTestId('vault-create-form-submit').should('be.disabled')

      // form fields - hcv
      cy.getTestId('provider-select').click({ force: true })
      cy.getTestId('vault-form-provider-hcv').click({ force: true })

      // advanced fields form
      cy.getTestId('vault-ttl-input').type('123')
      cy.getTestId('vault-neg-ttl-input').type('456')
      cy.getTestId('vault-resurrect-ttl-input').type('789')

      cy.getTestId('vault-form-config-hcv-protocol').click({ force: true })
      cy.get('[data-testid="select-item-http"] button').click({ force: true })
      cy.getTestId('vault-form-config-hcv-host').type('localhost')
      cy.getTestId('vault-form-config-hcv-mount').type('mount')
      cy.getTestId('vault-form-config-hcv-kv').click({ force: true })
      cy.get('[data-testid="select-item-v1"] button').click()
      cy.getTestId('vault-form-config-hcv-token').type('token')
      cy.getTestId('vault-create-form-submit').should('be.enabled')

      cy.getTestId('vault-form-config-hcv-auth_method').click()
      cy.get('[data-testid="select-item-kubernetes"] button').click()
      cy.getTestId('vault-create-form-submit').should('be.enabled')

      cy.getTestId('vault-form-config-hcv-auth_method').click()
      cy.get('[data-testid="select-item-approle"] button').click()
      cy.getTestId('vault-create-form-submit').should('be.disabled')
      cy.getTestId('vault-form-config-hcv-approle_role_id').type('id')
      cy.getTestId('vault-create-form-submit').should('be.enabled')

      cy.getTestId('vault-form-config-hcv-auth_method').click()
      cy.get('[data-testid="select-item-cert"] button').click()
      cy.getTestId('vault-create-form-submit').should('be.disabled')
      cy.getTestId('vault-form-config-hcv-cert_auth_role_name').type('name')
      cy.getTestId('vault-form-config-hcv-cert_auth_cert').type('cert')
      cy.getTestId('vault-form-config-hcv-cert_auth_cert_key').type('key')
      cy.getTestId('vault-create-form-submit').should('be.enabled')

      cy.getTestId('vault-form-config-hcv-auth_method').click()
      cy.get('[data-testid="select-item-jwt"] button').click()
      cy.getTestId('vault-create-form-submit').should('be.disabled')
      cy.getTestId('vault-form-config-hcv-oauth2_token_endpoint').type('endpoint')
      cy.getTestId('vault-form-config-hcv-oauth2_client_id').type('id')
      cy.getTestId('vault-form-config-hcv-oauth2_client_secret').type('secret')
      cy.getTestId('vault-form-config-hcv-jwt_role').type('name')
      cy.getTestId('vault-create-form-submit').should('be.enabled')
      checkCspSubmit()

      // disables save when required field is cleared - general
      cy.getTestId('vault-form-prefix').clear()
      cy.getTestId('vault-create-form-submit').should('be.disabled')
    })

    it('should show azure-certs fields and validate required fields', () => {
      cy.mount(VaultForm, {
        props: {
          config: {
            ...baseConfigKonnect,
            azureCertsVaultProviderAvailable: true,
          },
        },
      })

      cy.get('.kong-ui-entities-vault-form').should('be.visible')
      cy.getTestId('vault-form-prefix').type(vault.prefix)

      // switch to azure-certs provider
      cy.getTestId('provider-select').click({ force: true })
      cy.getTestId('vault-form-provider-azure-certs').click({ force: true })

      // required fields are visible
      cy.getTestId('vault-form-config-azure-certs-vault-uri').should('be.visible')
      cy.getTestId('vault-form-config-azure-certs-credentials-prefix').should('be.visible')

      // optional fields are visible
      cy.getTestId('vault-form-config-azure-certs-client-id').should('be.visible')
      cy.getTestId('vault-form-config-azure-certs-tenant-id').should('be.visible')

      // ttl advanced section is visible
      cy.getTestId('advanced-fields-collapse').should('be.visible')

      // credentials_prefix has default value AZURE
      cy.getTestId('vault-form-config-azure-certs-credentials-prefix').should('have.value', 'AZURE')

      // ttl has default value 3600
      cy.getTestId('vault-ttl-input').should('have.value', '3600')

      // submit disabled until vault_uri is filled
      cy.getTestId('vault-create-form-submit').should('be.disabled')
      cy.getTestId('vault-form-config-azure-certs-vault-uri').type('https://my-vault.vault.azure.net')
      cy.getTestId('vault-create-form-submit').should('be.enabled')

      // clears vault_uri → submit disabled again
      cy.getTestId('vault-form-config-azure-certs-vault-uri').clear()
      cy.getTestId('vault-create-form-submit').should('be.disabled')
    })

    it('should show edit form', () => {
      interceptKonnect()

      cy.mount(VaultForm, {
        props: {
          config: baseConfigKonnect,
          vaultId: vault.id,
        },
      })

      cy.wait('@getVault')
      cy.get('.kong-ui-entities-vault-form').should('be.visible')
      // button state
      cy.getTestId('vault-edit-form-cancel').should('be.visible')
      cy.getTestId('vault-edit-form-submit').should('be.visible')
      cy.getTestId('vault-edit-form-cancel').should('be.enabled')
      cy.getTestId('vault-edit-form-submit').should('be.disabled')
      // form fields
      cy.getTestId('vault-form-prefix').should('have.value', vault.prefix)
      cy.getTestId('vault-form-description').should('have.value', vault.description)
      cy.getTestId('vault-form-config-kong-prefix').should('have.value', vault.config.prefix)
      cy.getTestId('advanced-fields-collapse').should('not.exist')

      // form fields - aws
      cy.getTestId('provider-select').click({ force: true })
      cy.getTestId('vault-form-provider-aws').click({ force: true })
      cy.getTestId('advanced-fields-collapse').should('be.visible')
    })

    it('should show edit form - with turn off TTL', () => {
      interceptKonnect()

      cy.mount(VaultForm, {
        props: {
          config: baseConfigKonnectTurnOffTTL,
          vaultId: vault.id,
        },
      })

      cy.wait('@getVault')
      cy.get('.kong-ui-entities-vault-form').should('be.visible')
      // button state
      cy.getTestId('vault-edit-form-cancel').should('be.visible')
      cy.getTestId('vault-edit-form-submit').should('be.visible')
      cy.getTestId('vault-edit-form-cancel').should('be.enabled')
      cy.getTestId('vault-edit-form-submit').should('be.disabled')
      // form fields
      cy.getTestId('vault-form-prefix').should('have.value', vault.prefix)
      cy.getTestId('vault-form-description').should('have.value', vault.description)
      cy.getTestId('vault-form-config-kong-prefix').should('have.value', vault.config.prefix)
      cy.getTestId('advanced-fields-collapse').should('not.exist')

      // form fields - aws
      cy.getTestId('provider-select').click({ force: true })
      cy.getTestId('vault-form-provider-aws').click({ force: true })
      cy.getTestId('advanced-fields-collapse').should('not.exist')
    })

    it('should correctly handle button state - edit', () => {
      interceptKonnect()

      cy.mount(VaultForm, {
        props: {
          config: baseConfigKonnect,
          vaultId: vault.id,
        },
      })

      cy.wait('@getVault')
      cy.get('.kong-ui-entities-vault-form').should('be.visible')
      // default button state
      cy.getTestId('vault-edit-form-cancel').should('be.visible')
      cy.getTestId('vault-edit-form-submit').should('be.visible')
      cy.getTestId('vault-edit-form-cancel').should('be.enabled')
      cy.getTestId('vault-edit-form-submit').should('be.disabled')
      // enables save when form has changes
      cy.getTestId('vault-form-config-kong-prefix').type('edited')
      cy.getTestId('vault-edit-form-submit').should('be.enabled')
      // disables save when required field is cleared
      cy.getTestId('vault-form-prefix').clear()
      cy.getTestId('vault-edit-form-submit').should('be.disabled')
    })

    it('should handle error state - failed to load vault', () => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/vaults/*`,
        },
        {
          statusCode: 404,
          body: {},
        },
      ).as('getVault')

      cy.mount(VaultForm, {
        props: {
          config: baseConfigKonnect,
          vaultId: vault.id,
        },
      })

      cy.wait('@getVault')
      cy.get('.kong-ui-entities-vault-form').should('be.visible')
      // error state is displayed
      cy.getTestId('form-fetch-error').should('be.visible')
      // buttons and form hidden
      cy.getTestId('vault-edit-form-cancel').should('not.exist')
      cy.getTestId('vault-edit-form-submit').should('not.exist')
      cy.get('.kong-ui-entities-vault-form form').should('not.exist')
    })

    it('update event should be emitted when Vault was edited', () => {
      interceptKonnect()
      interceptUpdate()

      cy.mount(VaultForm, {
        props: {
          config: baseConfigKonnect,
          vaultId: vault.id,
          onUpdate: cy.spy().as('onUpdateSpy'),
        },
      }).then(({ wrapper }) => wrapper)
        .as('vueWrapper')

      cy.wait('@getVault')
      cy.getTestId('vault-form-tags').clear()
      cy.getTestId('vault-form-tags').type('tag1,tag2')

      cy.get('@vueWrapper').then(wrapper => wrapper.findComponent(EntityBaseForm)
        .vm.$emit('submit'))

      cy.wait('@updateVault')

      cy.get('@onUpdateSpy').should('have.been.calledOnce')
    })

    it('keeps a replacement Gateway token on host change', () => {
      interceptKonnect({ mockData: { ...vault, name: 'hcv', config: { host: 'vault.test', auth_method: 'token', token: 'saved' } } })
      interceptUpdate()
      cy.mount(() => h(VaultForm, { config: baseConfigKonnect, vaultId: vault.id }))
      cy.getTestId('vault-form-config-hcv-token').should('have.value', 'saved').clear()
      cy.getTestId('vault-form-config-hcv-token').type('replacement')
      cy.getTestId('vault-form-config-hcv-host').type('-other')
      cy.getTestId('vault-form-config-hcv-token').should('have.value', 'replacement')
      cy.getTestId('vault-edit-form-submit').click()
      cy.wait('@updateVault').its('request.body.config').should('include', { host: 'vault.test-other', token: 'replacement' })
    })

    it('keeps a Gateway token across auth changes but sends null for Kubernetes', () => {
      interceptKonnect({ mockData: { ...vault, name: 'hcv', config: { auth_method: 'token', token: 'saved' } } })
      interceptUpdate()
      cy.mount(() => h(VaultForm, { config: baseConfigKonnect, vaultId: vault.id }))
      pickAuth('kubernetes')
      pickAuth('token')
      cy.getTestId('vault-form-config-hcv-token').should('have.value', 'saved')
      pickAuth('kubernetes')
      cy.getTestId('vault-edit-form-submit').click()
      cy.wait('@updateVault').its('request.body.config.token').should('be.null')
    })

    it('hides fs vault option when fsVaultProviderAvailable is false', () => {
      cy.mount(VaultForm, {
        props: {
          config: baseConfigKonnect,
        },
      })

      cy.getTestId('provider-select').click({ force: true })
      cy.getTestId('vault-form-provider-fs').should('not.exist')
    })

    it('shows fs vault fields and supports submit when fsVaultProviderAvailable is true', () => {
      cy.mount(VaultForm, {
        props: {
          config: { ...baseConfigKonnect, fsVaultProviderAvailable: true },
        },
      })

      // fs option appears in the provider dropdown
      cy.getTestId('provider-select').click({ force: true })
      cy.getTestId('vault-form-provider-fs').should('exist')
      cy.getTestId('vault-form-provider-fs').click({ force: true })

      // fs config fields are visible
      cy.getTestId('vault-form-config-fs-prefix').should('be.visible')
      // advanced TTL section is available for fs
      cy.getTestId('advanced-fields-collapse').should('be.visible')

      // submit requires both the general prefix and the fs prefix
      cy.getTestId('vault-create-form-submit').should('be.disabled')
      cy.getTestId('vault-form-prefix').type(vault.prefix)
      cy.getTestId('vault-create-form-submit').should('be.disabled')
      cy.getTestId('vault-form-config-fs-prefix').type('/etc/secrets')
      cy.getTestId('vault-create-form-submit').should('be.enabled')

      // clearing fs prefix disables submit again
      cy.getTestId('vault-form-config-fs-prefix').clear()
      cy.getTestId('vault-create-form-submit').should('be.disabled')
    })
  })

  describe('Konnect - workspace URL building', () => {
    it('includes workspace in GET URL when loading with workspace config', () => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/default/vaults/${vault.id}`,
        },
        { statusCode: 200, body: vault },
      ).as('getVaultWithWorkspace')

      cy.mount(VaultForm, {
        props: {
          config: { ...baseConfigKonnect, workspace: 'default' },
          vaultId: vault.id,
        },
      })

      cy.wait('@getVaultWithWorkspace')
      cy.getTestId('form-fetch-error').should('not.exist')
    })

    it('includes workspace in PUT URL when editing with workspace config', () => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/default/vaults/${vault.id}`,
        },
        { statusCode: 200, body: vault },
      ).as('getVaultWithWorkspace')
      cy.intercept(
        {
          method: 'PUT',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/default/vaults/${vault.id}`,
        },
        { statusCode: 200, body: vault },
      ).as('updateVaultWithWorkspace')

      cy.mount(VaultForm, {
        props: {
          config: { ...baseConfigKonnect, workspace: 'default' },
          vaultId: vault.id,
        },
      }).then(({ wrapper }) => wrapper).as('vueWrapper')

      cy.wait('@getVaultWithWorkspace').then(() => {
        cy.get('@vueWrapper').then(wrapper => wrapper.findComponent(EntityBaseForm).vm.$emit('submit'))
        cy.wait('@updateVaultWithWorkspace')
      })
    })

    it('omits workspace segment in GET URL when workspace is not provided', () => {
      cy.intercept(
        {
          method: 'GET',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/vaults/${vault.id}`,
        },
        { statusCode: 200, body: vault },
      ).as('getVaultNoWorkspace')

      cy.mount(VaultForm, {
        props: {
          config: baseConfigKonnect,
          vaultId: vault.id,
        },
      })

      cy.wait('@getVaultNoWorkspace')
      cy.getTestId('form-fetch-error').should('not.exist')
    })

    it('includes workspace in config-store POST and vault POST URLs when creating a Konnect vault', () => {
      const configStoreId = 'new-config-store-id'
      cy.intercept(
        {
          method: 'POST',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/default/config-stores`,
        },
        { statusCode: 201, body: { id: configStoreId } },
      ).as('createConfigStoreWithWorkspace')
      cy.intercept(
        {
          method: 'POST',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/default/vaults`,
        },
        { statusCode: 201, body: vault },
      ).as('createVaultWithWorkspace')

      cy.mount(VaultForm, {
        props: {
          config: { ...baseConfigKonnect, workspace: 'default' },
        },
      }).then(({ wrapper }) => wrapper).as('vueWrapper')

      cy.get('@vueWrapper').then(wrapper => wrapper.findComponent(EntityBaseForm).vm.$emit('submit'))
      cy.wait('@createConfigStoreWithWorkspace')
      cy.wait('@createVaultWithWorkspace')
    })

    it('omits workspace in config-store POST and vault POST URLs when workspace is not provided', () => {
      const configStoreId = 'new-config-store-id'
      cy.intercept(
        {
          method: 'POST',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/config-stores`,
        },
        { statusCode: 201, body: { id: configStoreId } },
      ).as('createConfigStoreNoWorkspace')
      cy.intercept(
        {
          method: 'POST',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/vaults`,
        },
        { statusCode: 201, body: vault },
      ).as('createVaultNoWorkspace')

      cy.mount(VaultForm, {
        props: {
          config: baseConfigKonnect,
        },
      }).then(({ wrapper }) => wrapper).as('vueWrapper')

      cy.get('@vueWrapper').then(wrapper => wrapper.findComponent(EntityBaseForm).vm.$emit('submit'))
      cy.wait('@createConfigStoreNoWorkspace')
      cy.wait('@createVaultNoWorkspace')
    })

    it('should stop and emit error once when createConfigStore request fails, without firing the vault create request', () => {
      cy.intercept(
        {
          method: 'POST',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/config-stores`,
        },
        { statusCode: 500, body: {} },
      ).as('createConfigStoreFailed')
      cy.intercept(
        {
          method: 'POST',
          url: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/vaults`,
        },
        { statusCode: 201, body: vault },
      ).as('createVault')

      cy.mount(VaultForm, {
        props: {
          config: baseConfigKonnect,
          onError: cy.spy().as('onErrorSpy'),
        },
      }).then(({ wrapper }) => wrapper).as('vueWrapper')

      cy.get('@vueWrapper').then(wrapper => wrapper.findComponent(EntityBaseForm).vm.$emit('submit'))

      cy.wait('@createConfigStoreFailed')
      cy.get('@onErrorSpy').should('have.been.calledOnce')
      cy.get('@createVault.all').should('have.length', 0)
    })
  })

  describe('Config store cleanup', () => {
    const konnectUrl = `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}`
    const aiGatewayUrl = `${baseConfigKonnect.apiBaseUrl}/v1/ai-gateways/ai-gw-1234`

    const submit = (props: Record<string, unknown>) => {
      cy.mount(VaultForm, {
        props: { ...props, onError: cy.spy().as('onErrorSpy'), onUpdate: cy.spy().as('onUpdateSpy') },
      }).then(({ wrapper }) => wrapper).as('vueWrapper')

      if (props.vaultId) {
        cy.wait('@getVault')
        cy.get('.kong-ui-entities-vault-form form').should('be.visible')
      }
      cy.get('@vueWrapper').then(wrapper => wrapper.findComponent(EntityBaseForm).vm.$emit('submit'))
    }

    const testCases = [
      {
        name: 'Konnect',
        config: { ...baseConfigKonnect, workspace: 'default' },
        configStoresUrl: `${konnectUrl}/default/config-stores`,
        vaultsUrl: `${konnectUrl}/core-entities/default/vaults`,
      },
      {
        name: 'AI Gateway',
        config: { ...baseConfigKonnect, apiType: 'aiGateway', aiGatewayId: 'ai-gw-1234' },
        configStoresUrl: `${aiGatewayUrl}/config-stores`,
        vaultsUrl: `${aiGatewayUrl}/vaults`,
      },
    ]

    for (const { name, config, configStoresUrl, vaultsUrl } of testCases) {
      for (const deleteStatus of [204, 500]) {
        it(`${name}: deletes the new config store when vault creation fails (store deletion returns ${deleteStatus})`, () => {
          cy.intercept('POST', configStoresUrl, { statusCode: 201, body: { id: 'store-1' } }).as('createConfigStore')
          cy.intercept('POST', vaultsUrl, { statusCode: 400, body: { message: 'vault creation failed' } }).as('createVault')
          cy.intercept('DELETE', `${configStoresUrl}/store-1`, { statusCode: deleteStatus, body: {} }).as('deleteConfigStore')

          submit({ config })

          cy.wait(['@createConfigStore', '@createVault', '@deleteConfigStore'])
          cy.getTestId('form-error').should('contain.text', 'vault creation failed')
          cy.get('@onErrorSpy').should('have.been.calledOnce')
          cy.get('@onUpdateSpy').should('not.have.been.called')
        })
      }
    }

    it('keeps the new config store when a vault update fails, because the vault may already use it', () => {
      cy.intercept('GET', `${konnectUrl}/core-entities/vaults/${vault.id}`, {
        body: { ...vault, name: 'konnect', config: {} },
      }).as('getVault')
      cy.intercept('POST', `${konnectUrl}/config-stores`, { statusCode: 201, body: { id: 'store-1' } }).as('createConfigStore')
      cy.intercept('PUT', `${konnectUrl}/core-entities/vaults/${vault.id}`, { statusCode: 504, body: {} }).as('updateVault')
      cy.intercept('DELETE', `${konnectUrl}/config-stores/**`, { statusCode: 204 }).as('deleteConfigStore')

      submit({ config: baseConfigKonnect, vaultId: vault.id })

      cy.wait(['@createConfigStore', '@updateVault'])
      cy.get('@onErrorSpy').should('have.been.calledOnce')
      cy.get('@deleteConfigStore.all').should('have.length', 0)
    })
  })

  describe('Kong AI Gateway', () => {
    const aiGatewayId = 'ai-gw-1234'
    const baseConfigAiGateway: KonnectVaultFormConfig = {
      ...baseConfigKonnect,
      apiType: 'aiGateway',
      aiGatewayId,
    }
    const aiVaultsUrl = `${baseConfigAiGateway.apiBaseUrl}/v1/ai-gateways/${aiGatewayId}/vaults`

    it('hides the tags input and excludes azure-certs / fs providers', () => {
      cy.mount(VaultForm, {
        props: { config: baseConfigAiGateway },
      })

      cy.getTestId('vault-form-prefix').should('be.visible')
      cy.getTestId('vault-form-tags').should('not.exist')

      cy.getTestId('provider-select').click({ force: true })
      cy.getTestId('vault-form-provider-konnect').should('exist')
      cy.getTestId('vault-form-provider-env').should('exist')
      cy.getTestId('vault-form-provider-aws').should('exist')
      cy.getTestId('vault-form-provider-gcp').should('exist')
      cy.getTestId('vault-form-provider-hcv').should('exist')
      cy.getTestId('vault-form-provider-azure').should('exist')
      cy.getTestId('vault-form-provider-conjur').should('exist')
      cy.getTestId('vault-form-provider-azure-certs').should('not.exist')
      cy.getTestId('vault-form-provider-fs').should('not.exist')
    })

    it('POSTs an AI Gateway-shaped body (type/name, no tags) on create', () => {
      cy.intercept(
        { method: 'POST', url: aiVaultsUrl },
        { statusCode: 201, body: { id: '1', type: 'env', name: 'prefix-1', config: { prefix: 'dev' } } },
      ).as('createAiVault')

      cy.mount(VaultForm, {
        props: { config: baseConfigAiGateway },
      })

      // Select env provider and fill required fields
      cy.getTestId('provider-select').click({ force: true })
      cy.getTestId('vault-form-provider-env').click({ force: true })
      cy.getTestId('vault-form-prefix').type('prefix-1')
      cy.getTestId('vault-form-config-kong-prefix').type('dev')
      cy.getTestId('vault-create-form-submit').click()

      cy.wait('@createAiVault').then(({ request }) => {
        expect(request.body).to.have.property('type', 'env')
        expect(request.body).to.have.property('name', 'prefix-1')
        expect(request.body).to.not.have.property('prefix')
        expect(request.body).to.not.have.property('tags')
        expect(request.body.config).to.have.property('prefix', 'dev')
      })
    })

    it('PUTs to the AI Gateway vault URL on edit', () => {
      cy.intercept(
        { method: 'GET', url: `${aiVaultsUrl}/*` },
        { statusCode: 200, body: { id: '1', type: 'env', name: 'prefix-1', config: { prefix: 'dev' } } },
      ).as('getAiVault')
      cy.intercept(
        { method: 'PUT', url: `${aiVaultsUrl}/*` },
        { statusCode: 200, body: { id: '1', type: 'env', name: 'prefix-1', config: { prefix: 'dev2' } } },
      ).as('updateAiVault')

      cy.mount(VaultForm, {
        props: { config: baseConfigAiGateway, vaultId: '1' },
      })

      cy.wait('@getAiVault')
      cy.getTestId('vault-form-config-kong-prefix').clear()
      cy.getTestId('vault-form-config-kong-prefix').type('dev2')
      cy.getTestId('vault-edit-form-submit').click()

      cy.wait('@updateAiVault').then(({ request }) => {
        expect(request.body).to.have.property('type', 'env')
        expect(request.body.config).to.have.property('prefix', 'dev2')
      })
    })

    it('omits blank write-only fields from PUT body when editing an AI Gateway vault', () => {
      // The server does not return write-only fields (e.g. Conjur api_key) on GET.
      // Submitting without filling them must not send an empty value that would clear the secret.
      cy.intercept(
        { method: 'GET', url: `${aiVaultsUrl}/*` },
        {
          statusCode: 200,
          body: {
            id: '1',
            type: 'conjur',
            name: 'conjur-vault',
            config: {
              endpoint_url: 'https://conjur.example.com',
              login: 'my-login',
              account: 'my-account',
              // api_key intentionally absent — write-only, not returned by server
            },
          },
        },
      ).as('getAiVault')
      cy.intercept(
        { method: 'PUT', url: `${aiVaultsUrl}/*` },
        {
          statusCode: 200,
          body: { id: '1', type: 'conjur', name: 'conjur-vault-edited', config: {} },
        },
      ).as('updateAiVault')

      cy.mount(VaultForm, {
        props: { config: baseConfigAiGateway, vaultId: '1' },
      })

      cy.wait('@getAiVault')
      // Make a non-write-only change to enable the submit button
      cy.getTestId('vault-form-prefix').clear()
      cy.getTestId('vault-form-prefix').type('conjur-vault-edited')
      cy.getTestId('vault-edit-form-submit').click()

      cy.wait('@updateAiVault').then(({ request }) => {
        expect(request.body).to.have.property('type', 'conjur')
        expect(request.body.config).to.not.have.property('api_key')
      })
    })

    describe('vault credentials', { viewportHeight: 1000 }, () => {
      const token = {
        method: 'token',
        config: {},
        field: 'token',
        inputs: { 'hcv-host': 'new.test', 'hcv-namespace': 'team' },
      } as const
      const awsIam = {
        method: 'aws_iam',
        config: { access_key_id: 'id', role: 'role', region: 'us-east-1' },
        field: 'secret_access_key',
        inputs: { 'hcv-aws_access_key_id': 'new-id', 'hcv-aws_sts_endpoint_url': 'https://sts.test' },
      } as const
      const credentials = [
        token,
        awsIam,
        {
          method: 'jwt',
          config: { client_id: 'id', token_endpoint: 'https://issuer.test', role: 'role' },
          field: 'client_secret',
          inputs: { 'hcv-oauth2_client_id': 'client', 'hcv-oauth2_token_endpoint': 'https://new.test' },
        },
        {
          method: 'cert',
          config: { cert: 'certificate' },
          field: 'key',
          inputs: { 'hcv-cert_auth_cert': 'new certificate' },
        },
        {
          method: 'conjur',
          config: { endpoint_url: 'https://conjur.test', account: 'account', login: 'login' },
          field: 'api_key',
          inputs: { 'conjur-login': 'new-user', 'conjur-account': 'team', 'conjur-endpoint_url': 'https://new.test' },
        },
      ] as const

      const createVault = ({ method, config }: typeof credentials[number]) => {
        const type = method === 'conjur' ? 'conjur' : 'hcv'
        const body = { type, name: 'vault', config: type === 'hcv' ? { auth_method: method, ...config } : config }
        cy.intercept('POST', aiVaultsUrl, { statusCode: 201, body }).as('create')
        cy.mount(() => h(VaultForm, { config: baseConfigAiGateway }))
        cy.getTestId('provider-select').click()
        cy.getTestId(`vault-form-provider-${type}`).click({ force: true })
        cy.getTestId('vault-form-prefix').type('vault')
        if (method !== 'token' && method !== 'conjur') pickAuth(method)
      }

      const editVault = ({ method, config }: { method: string, config: object }) => {
        const isConjur = method === 'conjur'
        const record = {
          id: '1',
          name: 'vault',
          type: isConjur ? 'conjur' : 'hcv',
          config: isConjur ? config : { host: 'vault.test', auth_method: method, ...config },
        }
        cy.intercept('GET', `${aiVaultsUrl}/1`, { body: record })
        cy.intercept('PUT', `${aiVaultsUrl}/1`, { body: record }).as('save')
        cy.mount(() => h(VaultForm, { config: baseConfigAiGateway, vaultId: '1' }))
      }

      credentials.forEach((credential) => {
        const { method, field, inputs } = credential
        const changeSettings = () => {
          Object.entries(inputs).forEach(([input, value]) => {
            cy.getTestId(`vault-form-config-${input}`).clear()
            cy.getTestId(`vault-form-config-${input}`).type(value)
          })
          if (method === 'token') {
            cy.getTestId('vault-form-config-hcv-protocol').click()
            cy.get('[data-testid="select-item-http"] button').click()
            cy.getTestId('vault-form-config-hcv-port').clear()
            cy.getTestId('vault-form-config-hcv-port').type('8300')
          }
        }

        it(`keeps ${field} entered before connection settings on create`, () => {
          createVault(credential)
          cy.getTestId('sensitive-input').type('secret')
          changeSettings()
          if (method === 'jwt') cy.getTestId('vault-form-config-hcv-jwt_role').type('role')
          if (method === 'aws_iam') {
            fillHcvField('aws_auth_role', 'role')
            fillHcvField('aws_auth_region', 'us-east-1')
          }
          cy.getTestId('sensitive-input').should('have.value', 'secret')
          cy.getTestId('vault-create-form-submit').click()
          cy.wait('@create').its('request.body.config').should('have.property', field, 'secret')
        })

        it(`keeps the stored ${field} when connection settings change`, () => {
          editVault(credential)
          changeSettings()
          cy.getTestId('sensitive-input-rotate').should('exist')
          cy.getTestId('vault-edit-form-submit').click()
          cy.wait('@save').its('request.body.config').should('not.have.property', field)
        })

        it(`omits a blank ${field} when editing the description`, () => {
          editVault(credential)
          cy.getTestId('sensitive-input-rotate').click()
          cy.getTestId('sensitive-input').type('temporary')
          cy.getTestId('sensitive-input').clear()
          cy.getTestId('vault-edit-form-submit').should('be.disabled')
          cy.getTestId('sensitive-input').type('   ')
          cy.getTestId('vault-edit-form-submit').should('be.disabled')
          cy.getTestId('vault-form-description').type('updated')
          cy.getTestId('vault-edit-form-submit').click()
          cy.wait('@save').then(({ request }) => {
            expect(request.body.config).not.to.have.property(field)
          })
        })

        it(`keeps the replacement ${field} when connection settings change`, () => {
          editVault(credential)
          cy.getTestId('sensitive-input-rotate').click()
          cy.getTestId('sensitive-input').type('  new  ')
          changeSettings()
          cy.getTestId('sensitive-input').should('have.value', '  new  ')
          cy.getTestId('vault-edit-form-submit').click()
          cy.wait('@save').then(({ request }) => {
            expect(request.body.config[field]).to.equal('  new  ')
          })
        })
      })

      it('keeps a failed rotation for retry and clears it after success', () => {
        editVault(token)
        cy.getTestId('sensitive-input-rotate').click()
        cy.intercept({ method: 'PUT', url: `${aiVaultsUrl}/1`, times: 1 }, { statusCode: 400, body: { message: 'Failed' } }).as('failed')
        cy.getTestId('sensitive-input').type('replacement')
        cy.getTestId('vault-form-config-hcv-mount').type('-new')
        cy.getTestId('vault-edit-form-submit').click()
        cy.wait('@failed').its('request.body.config.token').should('equal', 'replacement')
        cy.getTestId('sensitive-input').should('have.value', 'replacement')
        cy.getTestId('vault-edit-form-submit').click()
        cy.wait('@save').its('request.body.config.token').should('equal', 'replacement')
        cy.getTestId('vault-form-description').type('updated')
        cy.getTestId('vault-edit-form-submit').click()
        cy.wait('@save').its('request.body.config').should('not.have.property', 'token')
      })

      it('keeps a rotation when the host is changed and restored', () => {
        editVault(token)
        cy.getTestId('sensitive-input-rotate').click()
        cy.getTestId('sensitive-input').type('replacement')
        cy.getTestId('vault-form-config-hcv-host').type('-new')
        cy.getTestId('vault-form-config-hcv-host').type('{backspace}'.repeat('-new'.length))
        cy.getTestId('vault-form-config-hcv-host').should('have.value', 'vault.test')
        cy.getTestId('sensitive-input').should('have.value', 'replacement')
        cy.getTestId('vault-edit-form-submit').click()
        cy.wait('@save').its('request.body.config.token').should('equal', 'replacement')
      })

      it('resets the certificate key and rotation alert after a successful save', () => {
        editVault({ method: 'cert', config: { cert: 'certificate' } })
        cy.getTestId('sensitive-input-rotate').click()
        cy.getTestId('sensitive-input').type('replacement')
        cy.contains('Once saved, the cert key value will not be visible.').should('be.visible')
        cy.getTestId('vault-edit-form-submit').click()
        cy.wait('@save').its('request.body.config.key').should('equal', 'replacement')
        cy.contains('Once saved, the cert key value will not be visible.').should('not.exist')
        cy.getTestId('sensitive-input').should('have.value', '')
        cy.getTestId('vault-form-description').type('updated')
        cy.getTestId('vault-edit-form-submit').click()
        cy.wait('@save').its('request.body.config').should('not.have.property', 'key')
      })

      it('keeps credentials across auth changes on create and sends only the selected method', () => {
        createVault(token)
        cy.getTestId('sensitive-input').type('old')
        pickAuth('jwt')
        cy.getTestId('vault-form-config-hcv-oauth2_token_endpoint').type('https://issuer.test')
        cy.getTestId('vault-form-config-hcv-oauth2_client_id').type('client')
        cy.getTestId('vault-form-config-hcv-jwt_role').type('role')
        cy.getTestId('sensitive-input').should('have.value', '')
        checkSubmit(false)
        cy.getTestId('sensitive-input').type('secret')
        checkSubmit(true)
        pickAuth('kubernetes')
        pickAuth('jwt')
        cy.getTestId('vault-form-config-hcv-oauth2_client_id').should('have.value', 'client')
        cy.getTestId('sensitive-input').should('have.value', 'secret')
        checkSubmit(true)
        pickAuth('token')
        cy.getTestId('sensitive-input').should('have.value', 'old').clear()
        checkSubmit(false)
        pickAuth('jwt')
        pickAuth('token')
        cy.getTestId('sensitive-input').should('have.value', '')
        checkSubmit(false)
        cy.getTestId('sensitive-input').type('new')
        cy.getTestId('vault-create-form-submit').click()
        cy.wait('@create').then(({ request }) => {
          expect(request.body.config).to.include({ auth_method: 'token', token: 'new' })
          expect(request.body.config).not.to.have.property('client_id')
          expect(request.body.config).not.to.have.property('client_secret')
        })
      })

      it('allows the default AWS credential chain but rejects partial static credentials', () => {
        editVault(awsIam)
        cy.getTestId('sensitive-input-rotate').click()
        cy.getTestId('vault-form-config-hcv-aws_access_key_id').clear()
        cy.getTestId('sensitive-input').type('secret')
        cy.getTestId('vault-edit-form-submit').should('be.disabled')
        cy.getTestId('sensitive-input').clear()
        cy.getTestId('vault-edit-form-submit').click()
        cy.wait('@save').then(({ request }) => {
          expect(request.body.config).not.to.have.property('access_key_id')
          expect(request.body.config).not.to.have.property('secret_access_key')
        })
      })

      it('requires both static keys when switching from the default AWS credential chain', () => {
        editVault({ method: 'aws_iam', config: { role: 'role', region: 'us-east-1' } })
        fillHcvField('aws_access_key_id', 'id')
        cy.getTestId('vault-edit-form-submit').should('be.disabled')
        cy.getTestId('sensitive-input').type('secret')
        cy.getTestId('vault-edit-form-submit').click()
        cy.wait('@save').its('request.body.config').should('include', { access_key_id: 'id', secret_access_key: 'secret' })
      })

      it('keeps the fetched AppRole secret ID when the role changes', () => {
        editVault({ method: 'approle', config: { role_id: 'role', secret_id: 'saved' } })
        cy.getTestId('vault-form-config-hcv-approle_secret_id').should('have.value', 'saved')
        cy.getTestId('vault-form-config-hcv-approle_role_id').type('-other')
        cy.getTestId('vault-form-config-hcv-approle_secret_id').should('have.value', 'saved')
        cy.getTestId('vault-edit-form-submit').click()
        cy.wait('@save').then(({ request }) => {
          expect(request.body.config.role_id).to.equal('role-other')
          expect(request.body.config.secret_id).to.equal('saved')
          expect(request.body.config).not.to.have.property('token')
        })
      })

      it('keeps the fetched EC2 nonce when the login path changes', () => {
        editVault({ method: 'aws_ec2', config: { role: 'role', nonce: 'saved' } })
        cy.getTestId('vault-form-config-hcv-aws_login_path').type('login')
        cy.getTestId('vault-form-config-hcv-aws_auth_nonce').should('have.value', 'saved')
        cy.getTestId('vault-edit-form-submit').click()
        cy.wait('@save').its('request.body.config').should('include', { login_path: 'login', nonce: 'saved' })
      })

      it('keeps pending rotations isolated when AI Manager mounts another vault', () => {
        const vaultId = ref('1')
        const record = { name: 'vault', type: 'hcv', config: { auth_method: 'token' } }
        cy.intercept('GET', `${aiVaultsUrl}/1`, { body: { ...record, config: { ...record.config, namespace: 'first' } } })
        cy.intercept('GET', `${aiVaultsUrl}/2`, { body: record }).as('second')
        cy.intercept('PUT', `${aiVaultsUrl}/2`, { body: record }).as('save')
        cy.mount(() => h(VaultForm, { key: vaultId.value, config: baseConfigAiGateway, vaultId: vaultId.value }))
        cy.getTestId('sensitive-input-rotate').click()
        cy.getTestId('sensitive-input').type('first')
        cy.then(() => {
          vaultId.value = '2'
        })
        cy.wait('@second')
        cy.getTestId('sensitive-input-rotate').should('exist')
        cy.getTestId('vault-form-description').type('updated')
        cy.getTestId('vault-edit-form-submit').click()
        cy.wait('@save').then(({ request }) => {
          expect(request.body.config).not.to.have.property('token')
          expect(request.body.config).not.to.have.property('namespace')
        })
      })

      it('rejects blank tokens and keeps credentials separate across providers on create', () => {
        createVault(token)
        cy.getTestId('sensitive-input').type('   ')
        checkSubmit(false)
        cy.getTestId('form-content').submit()
        cy.get('@create.all').should('have.length', 0)
        cy.getTestId('sensitive-input').clear()
        cy.getTestId('sensitive-input').type('token')
        cy.getTestId('provider-select').click()
        cy.getTestId('vault-form-provider-conjur').click({ force: true })
        cy.getTestId('sensitive-input').should('have.value', '').type('api-key')
        cy.getTestId('provider-select').click()
        cy.getTestId('vault-form-provider-hcv').click()
        cy.getTestId('sensitive-input').should('have.value', 'token')
        cy.getTestId('vault-create-form-submit').click()
        cy.wait('@create').then(({ request }) => {
          expect(request.body.config.token).to.equal('token')
          expect(request.body.config).not.to.have.property('api_key')
        })
      })
    })

    describe('labels on edit', () => {
      const labelledVault = {
        id: '1',
        type: 'env',
        name: 'prefix-1',
        labels: { team: 'audit', env: 'prod' },
        config: { prefix: 'dev' },
      }

      const mountLabelledVault = () => {
        cy.intercept({ method: 'GET', url: `${aiVaultsUrl}/*` }, { statusCode: 200, body: labelledVault }).as('getAiVault')
        cy.intercept({ method: 'PUT', url: `${aiVaultsUrl}/*` }, { statusCode: 200, body: labelledVault }).as('updateAiVault')

        // The host app provides the labels UI through this slot.
        cy.mount(VaultForm, {
          props: { config: baseConfigAiGateway, vaultId: '1' },
          slots: {
            labels: ({ labelList, updateLabelList }: { labelList: VaultLabelItem[], updateLabelList: (list: VaultLabelItem[]) => void }) =>
              labelList.map((label, index) => h('div', { key: label.id }, [
                ...(['key', 'value'] as const).map(field => h('input', {
                  'data-testid': `label-${field}-${index}`,
                  value: label[field],
                  onInput: (event: Event) => updateLabelList(labelList.map(item => item === label
                    ? { ...label, [field]: (event.target as HTMLInputElement).value }
                    : item)),
                })),
                h('button', {
                  'data-testid': `label-remove-${index}`,
                  type: 'button',
                  onClick: () => updateLabelList(labelList.filter(item => item.id !== label.id)),
                }, 'x'),
              ])),
          },
        })

        cy.wait('@getAiVault')
      }

      it('keeps the labels when another field changes', () => {
        mountLabelledVault()

        cy.getTestId('label-key-0').should('have.value', 'team')
        cy.getTestId('label-value-0').should('have.value', 'audit')
        cy.getTestId('label-key-1').should('have.value', 'env')
        cy.getTestId('label-value-1').should('have.value', 'prod')

        cy.getTestId('vault-form-description').type('updated')
        cy.getTestId('vault-edit-form-submit').click()

        cy.wait('@updateAiVault').then(({ request }) => {
          expect(request.body.labels).to.deep.equal({ team: 'audit', env: 'prod' })
        })
      })

      it('blocks incomplete and duplicate labels until the row is fixed', () => {
        mountLabelledVault()
        const checkInvalid = (message: string) => {
          cy.getTestId('vault-label-error').should('be.visible').and('contain.text', message)
          cy.getTestId('vault-edit-form-submit').should('be.disabled')
          cy.getTestId('form-content').submit()
          cy.get('@updateAiVault.all').should('have.length', 0)
        }
        cy.getTestId('label-key-1').clear()
        checkInvalid('key')
        cy.getTestId('label-key-1').type('team')
        checkInvalid('already')
        cy.getTestId('label-key-1').type(' ')
        checkInvalid('already')
        cy.getTestId('label-key-1').clear()
        cy.getTestId('label-key-1').type(' region ')
        cy.getTestId('label-value-1').clear()
        cy.getTestId('label-value-1').type(' ')
        checkInvalid('value')
        cy.getTestId('label-value-1').clear()
        cy.getTestId('label-value-1').type(' east ')
        cy.getTestId('vault-label-error').should('not.exist')
        cy.getTestId('vault-edit-form-submit').click()
        cy.wait('@updateAiVault').its('request.body.labels').should('deep.equal', { team: 'audit', region: ' east ' })
      })

      it('omits labels when only a blank row remains', () => {
        mountLabelledVault()
        cy.getTestId('label-remove-0').click()
        cy.getTestId('label-key-0').clear()
        cy.getTestId('label-key-0').type(' ')
        cy.getTestId('label-value-0').clear()
        cy.getTestId('vault-edit-form-submit').click()
        cy.wait('@updateAiVault').its('request.body').should('not.have.property', 'labels')
      })

      it('saves the remaining labels after one is removed', () => {
        mountLabelledVault()

        cy.getTestId('label-remove-0').click()
        cy.getTestId('vault-edit-form-submit').click()

        cy.wait('@updateAiVault').then(({ request }) => {
          expect(request.body.labels).to.deep.equal({ env: 'prod' })
        })
      })
    })
  })

  describe('HashiCorp vault edit', () => {
    const aiGatewayUrl = `${baseConfigKonnect.apiBaseUrl}/v1/ai-gateways/ai-gw-1234`
    const ttls = { ttl: 0, neg_ttl: 0, resurrect_ttl: 0 }
    const hcvConfig = {
      protocol: 'https',
      host: 'vault.example.com',
      port: 8200,
      mount: 'secret',
      kv: 'v2',
      auth_method: 'token',
      ...ttls,
    }

    const testCases = [
      {
        name: 'Konnect gateway',
        config: baseConfigKonnect,
        vaultsUrl: `${baseConfigKonnect.apiBaseUrl}/v2/control-planes/${baseConfigKonnect.controlPlaneId}/core-entities/vaults`,
        // AI Gateway does not return the write-only token; the gateway API does
        body: { id: '1', name: 'hcv', prefix: 'prefix-1', config: { ...hcvConfig, token: 'vault-token' } },
        authMethodDisabled: false,
        emptyTtls: { ttl: null, neg_ttl: null, resurrect_ttl: null },
      },
      {
        name: 'AI Gateway',
        config: { ...baseConfigKonnect, apiType: 'aiGateway', aiGatewayId: 'ai-gw-1234' },
        vaultsUrl: `${aiGatewayUrl}/vaults`,
        body: { id: '1', type: 'hcv', name: 'prefix-1', config: hcvConfig },
        authMethodDisabled: true,
        // AI Gateway omits empty config values
        emptyTtls: {},
      },
    ]

    for (const { name, config, vaultsUrl, body, authMethodDisabled, emptyTtls } of testCases) {
      const mountHcvVault = () => {
        // The Konnect GET URL has a workspace segment only when a workspace is set
        cy.intercept('GET', `${vaultsUrl}/1`, { statusCode: 200, body }).as('getVault')
        cy.intercept('PUT', `${vaultsUrl}/1`, { statusCode: 200, body }).as('updateVault')

        cy.mount(VaultForm, {
          props: { config, vaultId: '1' },
        })

        cy.wait('@getVault')
        cy.getTestId('vault-form-config-hcv-host').should('have.value', 'vault.example.com')
      }

      it(`${name}: keeps zero TTL values on save`, () => {
        mountHcvVault()

        cy.getTestId('vault-form-description').type('updated')
        cy.getTestId('vault-edit-form-submit').click()

        cy.wait('@updateVault').then(({ request }) => {
          expect(request.body.config).to.include(ttls)
        })
      })

      it(`${name}: does not send a value for cleared TTL inputs`, () => {
        mountHcvVault()

        cy.getTestId('advanced-fields-collapse').findTestId('collapse-trigger-content').click()
        cy.getTestId('vault-ttl-input').clear()
        cy.getTestId('vault-neg-ttl-input').clear()
        cy.getTestId('vault-resurrect-ttl-input').clear()
        cy.getTestId('vault-edit-form-submit').click()

        cy.wait('@updateVault').then(({ request }) => {
          const { ttl, neg_ttl, resurrect_ttl } = request.body.config
          expect(JSON.parse(JSON.stringify({ ttl, neg_ttl, resurrect_ttl }))).to.deep.equal(emptyTtls)
        })
      })

      it(`${name}: ${authMethodDisabled ? 'disables' : 'enables'} the auth method select on edit`, () => {
        mountHcvVault()

        cy.getTestId('vault-form-config-hcv-auth_method').should(authMethodDisabled ? 'be.disabled' : 'be.enabled')
      })
    }

    it('AI Gateway: enables the auth method select on create', () => {
      cy.mount(VaultForm, {
        props: { config: { ...baseConfigKonnect, apiType: 'aiGateway', aiGatewayId: 'ai-gw-1234' } },
      })

      cy.getTestId('provider-select').click({ force: true })
      cy.getTestId('vault-form-provider-hcv').click({ force: true })
      cy.getTestId('vault-form-config-hcv-auth_method').should('be.enabled')
    })
  })
})
