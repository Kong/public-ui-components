<template>
  <div class="kong-ui-entities-vault-form">
    <EntityBaseForm
      :can-submit="isFormValid && changesExist"
      :config="config"
      :edit-id="vaultId"
      :entity-type="SupportedEntityType.Vault"
      :error-message="form.errorMessage"
      :fetch-url="fetchUrl"
      :form-fields="getPayload"
      :is-readonly="form.isReadonly"
      :tabs-to-hide="config.apiType === 'aiGateway' ? ['terraform', 'deck'] : []"
      @cancel="cancelHandler"
      @fetch:error="fetchErrorHandler"
      @fetch:success="updateFormValues"
      @loading="loadingHandler"
      @submit="saveFormData"
    >
      <EntityFormSection
        :description="t('form.sections.config.description')"
        :title="t('form.sections.config.title')"
      >
        <div class="vault-form-provider-cards-container">
          <KSelect
            v-model="vaultProvider"
            data-testid="provider-select"
            :disabled="vaultProviderDisabled"
            dropdown-max-height="500"
            :items="providers"
            :readonly="form.isReadonly"
          >
            <template #selected-item-template="{ item }">
              <component
                :is="getProviderIcon(item!.value as VaultProviders)"
              />
              <span>{{ item?.label }}</span>
            </template>
            <template #item-template="{ item }">
              <KTooltip
                placement="top"
                :text="item.disabled ? t('form.unavailable') : ''"
              >
                <div
                  class="provider-item"
                  :data-testid="`vault-form-provider-${item.value}`"
                >
                  <component
                    :is="getProviderIcon(item.value as VaultProviders)"
                  />
                  <div class="provider-item-title-container">
                    <span class="provider-item-title">{{ item?.label }}</span>
                    <span class="provider-item-description">{{ getProviderDescription(item.value as VaultProviders) }}</span>
                  </div>
                </div>
              </KTooltip>
            </template>
          </KSelect>
        </div>

        <TransitionGroup name="appear">
          <!-- Kong Vault fields -->
          <div
            v-if="vaultProvider === VaultProviders.ENV"
            key="kong-vault-config-fields"
            class="vault-form-config-fields-container"
          >
            <KInput
              v-model.trim="configFields[VaultProviders.ENV].prefix"
              autocomplete="off"
              data-testid="vault-form-config-kong-prefix"
              :label="t('form.config.env.fields.prefix.label')"
              :label-attributes="{
                info: t('form.config.env.fields.prefix.tooltip'),
                tooltipAttributes: { maxWidth: '400' },
              }"
              :placeholder="t('form.config.env.fields.prefix.placeholder')"
              :readonly="form.isReadonly"
              required
              type="text"
            />
            <KCheckbox
              v-if="config.base64FieldAvailable"
              v-model="configFields[VaultProviders.ENV].base64_decode!"
              data-testid="vault-form-config-env-base64_decode"
              :label="t('form.config.commonFields.base64_decode.label')"
              :label-attributes="{
                info: t('form.config.commonFields.base64_decode.tooltip'),
                tooltipAttributes: { maxWidth: '400' },
              }"
              :readonly="form.isReadonly"
            />
          </div>

          <!-- AWS fields -->
          <div
            v-if="vaultProvider === VaultProviders.AWS"
            :key="`${VaultProviders.AWS}-vault-config-fields`"
            class="vault-form-config-fields-container"
          >
            <KSelect
              v-model="configFields[VaultProviders.AWS].region"
              data-testid="vault-form-config-aws-region"
              :items="awsRegions"
              :label="t('form.config.aws.fields.region.label')"
              :label-attributes="{ info: t('form.config.aws.fields.region.tooltip') }"
              :placeholder="t('form.config.aws.fields.region.placeholder')"
              :readonly="form.isReadonly"
              required
              width="100%"
            />
            <KInput
              v-model.trim="configFields[VaultProviders.AWS].endpoint_url"
              autocomplete="off"
              data-testid="vault-form-config-aws-endpoint_url"
              :label="t('form.config.aws.fields.endpoint_url.label')"
              :label-attributes="{
                info: t('form.config.aws.fields.endpoint_url.tooltip'),
                tooltipAttributes: { maxWidth: '400' },
              }"
              :readonly="form.isReadonly"
              type="text"
            />
            <KInput
              v-model.trim="configFields[VaultProviders.AWS].assume_role_arn"
              autocomplete="off"
              data-testid="vault-form-config-aws-assume_role_arn"
              :label="t('form.config.aws.fields.assume_role_arn.label')"
              :label-attributes="{
                info: t('form.config.aws.fields.assume_role_arn.tooltip'),
                tooltipAttributes: { maxWidth: '400' },
              }"
              :readonly="form.isReadonly"
              type="text"
            />
            <KInput
              v-model.trim="configFields[VaultProviders.AWS].role_session_name"
              autocomplete="off"
              data-testid="vault-form-config-aws-role_session_name"
              :label="t('form.config.aws.fields.role_session_name.label')"
              :label-attributes="{
                info: t('form.config.aws.fields.role_session_name.tooltip'),
                tooltipAttributes: { maxWidth: '400' },
              }"
              :readonly="form.isReadonly"
              required
              type="text"
            />
            <KInput
              v-if="config.awsStsEndpointUrlAvailable"
              v-model.trim="configFields[VaultProviders.AWS].sts_endpoint_url"
              autocomplete="off"
              data-testid="vault-form-config-aws-sts_endpoint_url"
              :label="t('form.config.aws.fields.sts_endpoint_url.label')"
              :label-attributes="{
                info: t('form.config.aws.fields.sts_endpoint_url.tooltip'),
                tooltipAttributes: { maxWidth: '400' },
              }"
              :readonly="form.isReadonly"
              type="text"
            />
            <KCheckbox
              v-if="config.base64FieldAvailable"
              v-model="configFields[VaultProviders.AWS].base64_decode!"
              data-testid="vault-form-config-aws-base64_decode"
              :label="t('form.config.commonFields.base64_decode.label')"
              :label-attributes="{
                info: t('form.config.commonFields.base64_decode.tooltip'),
                tooltipAttributes: { maxWidth: '400' },
              }"
              :readonly="form.isReadonly"
            />
          </div>

          <!-- GCP fields -->
          <div
            v-if="vaultProvider === VaultProviders.GCP"
            :key="`${VaultProviders.GCP}-vault-config-fields`"
            class="vault-form-config-fields-container"
          >
            <KInput
              v-model.trim="configFields[VaultProviders.GCP].project_id"
              autocomplete="off"
              data-testid="vault-form-config-gcp-project-id"
              :label="t('form.config.gcp.fields.project_id.label')"
              :placeholder="t('form.config.gcp.fields.project_id.placeholder')"
              :readonly="form.isReadonly"
              required
              type="text"
            >
              <template #label-tooltip>
                <i18nT
                  keypath="form.config.gcp.fields.project_id.tooltip.text"
                  scope="global"
                >
                  <template #italic-text>
                    <em>{{ t('form.config.gcp.fields.project_id.tooltip.italicText') }}</em>
                  </template>
                </i18nT>
              </template>
            </KInput>
            <KCheckbox
              v-if="config.base64FieldAvailable"
              v-model="configFields[VaultProviders.GCP].base64_decode!"
              data-testid="vault-form-config-gcp-base64_decode"
              :label="t('form.config.commonFields.base64_decode.label')"
              :label-attributes="{
                info: t('form.config.commonFields.base64_decode.tooltip'),
                tooltipAttributes: { maxWidth: '400' },
              }"
              :readonly="form.isReadonly"
            />
          </div>

          <!-- HashiCorp Vault fields -->
          <div
            v-if="vaultProvider === VaultProviders.HCV"
            :key="`${VaultProviders.HCV}-vault-config-fields`"
            class="vault-form-config-fields-container"
          >
            <KSelect
              v-model="configFields[VaultProviders.HCV].protocol"
              data-testid="vault-form-config-hcv-protocol"
              :items="protocols"
              :label="t('form.config.hcv.fields.protocol.label')"
              :readonly="form.isReadonly"
              required
              width="100%"
            />
            <KCheckbox
              v-if="config.hcvSslVerifyAvailable"
              v-model="configFields[VaultProviders.HCV].ssl_verify!"
              data-testid="vault-form-config-hcv-ssl_verify"
              :label="t('form.config.hcv.fields.ssl_verify.label')"
              :readonly="form.isReadonly"
            />
            <KInput
              v-model.trim="configFields[VaultProviders.HCV].host"
              autocomplete="off"
              data-testid="vault-form-config-hcv-host"
              :label="t('form.config.hcv.fields.host.label')"
              :readonly="form.isReadonly"
              required
              type="text"
            />
            <KInput
              v-model="configFields[VaultProviders.HCV].port"
              autocomplete="off"
              data-testid="vault-form-config-hcv-port"
              :label="t('form.config.hcv.fields.port.label')"
              min="0"
              :readonly="form.isReadonly"
              required
              type="number"
            />
            <KInput
              v-model.trim="configFields[VaultProviders.HCV].mount"
              autocomplete="off"
              data-testid="vault-form-config-hcv-mount"
              :label="t('form.config.hcv.fields.mount.label')"
              :readonly="form.isReadonly"
              required
              type="text"
            />
            <KSelect
              v-model="configFields[VaultProviders.HCV].kv"
              data-testid="vault-form-config-hcv-kv"
              :items="kvVersions"
              :label="t('form.config.hcv.fields.kv.label')"
              :readonly="form.isReadonly"
              required
              width="100%"
            />
            <KInput
              v-model.trim="configFields[VaultProviders.HCV].namespace"
              autocomplete="off"
              data-testid="vault-form-config-hcv-namespace"
              :label="t('form.config.hcv.fields.namespace.label')"
              :readonly="form.isReadonly"
              type="text"
            />
            <KSelect
              v-model="configFields[VaultProviders.HCV].auth_method"
              data-testid="vault-form-config-hcv-auth_method"
              :disabled="vaultAuthMethodDisabled"
              :items="[
                { label: VaultAuthMethods.TOKEN, value: VaultAuthMethods.TOKEN as string },
                { label: VaultAuthMethods.K8S, value: VaultAuthMethods.K8S as string },
                ...(config.hcvAppRoleMethodAvailable ? [{ label: VaultAuthMethods.APP_ROLE, value: VaultAuthMethods.APP_ROLE as string }] : []),
                ...(config.hcvCertMethodAvailable ? [{ label: VaultAuthMethods.CERT, value: VaultAuthMethods.CERT as string }] : []),
                ...(config.hcvJwtMethodAvailable ? [{ label: VaultAuthMethods.JWT, value: VaultAuthMethods.JWT as string }] : []),
                ...(config.hcvCspAuthMethodsAvailable
                  ? [
                    { label: VaultAuthMethods.AWS_IAM, value: VaultAuthMethods.AWS_IAM as string },
                    { label: VaultAuthMethods.AWS_EC2, value: VaultAuthMethods.AWS_EC2 as string },
                    { label: VaultAuthMethods.AZURE, value: VaultAuthMethods.AZURE as string },
                    { label: VaultAuthMethods.GCP_GCE, value: VaultAuthMethods.GCP_GCE as string },
                    { label: VaultAuthMethods.GCP_IAM, value: VaultAuthMethods.GCP_IAM as string },
                  ]
                  : []),
              ]"
              :label="t('form.config.hcv.fields.auth_method.label')"
              :readonly="form.isReadonly"
              required
              width="100%"
            />
            <div
              v-if="configFields[VaultProviders.HCV].auth_method === VaultAuthMethods.TOKEN"
              class="vault-form-config-auth-method-container"
            >
              <SecretInput
                v-if="!isAiGateway"
                v-model="configFields[VaultProviders.HCV].token"
                autocomplete="off"
                data-testid="vault-form-config-hcv-token"
                :label="t('form.config.hcv.fields.token.label')"
                :readonly="form.isReadonly"
                required
              />
              <SensitiveInput
                v-else
                :key="sensitiveInputMode"
                v-model="configFields[VaultProviders.HCV].token"
                data-testid="vault-form-config-hcv-token"
                :label="t('form.config.hcv.fields.token.label')"
                :mode="sensitiveInputMode"
                :readonly="form.isReadonly"
                :required="sensitiveInputMode === 'create'"
                use-secret-input
              />
            </div>
            <div
              v-else-if="configFields[VaultProviders.HCV].auth_method === VaultAuthMethods.K8S"
              class="vault-form-config-auth-method-container"
            >
              <KInput
                v-model.trim="configFields[VaultProviders.HCV].kube_role"
                autocomplete="off"
                data-testid="vault-form-config-hcv-kube_role"
                :label="t('form.config.hcv.fields.kube_role.label')"
                :readonly="form.isReadonly"
                type="text"
              />
              <KInput
                v-model.trim="configFields[VaultProviders.HCV].kube_auth_path"
                autocomplete="off"
                data-testid="vault-form-config-hcv-kube_auth_path"
                :label="t('form.config.hcv.fields.kube_auth_path.label')"
                :readonly="form.isReadonly"
                type="text"
              />
              <KInput
                v-model.trim="configFields[VaultProviders.HCV].kube_api_token_file"
                autocomplete="off"
                data-testid="vault-form-config-hcv-kube_api_token_file"
                :label="t('form.config.hcv.fields.kube_api_token_file.label')"
                :readonly="form.isReadonly"
                type="text"
              />
            </div>
            <div
              v-else-if="config.hcvCspAuthMethodsAvailable && configFields[VaultProviders.HCV].auth_method === VaultAuthMethods.AWS_IAM"
              class="vault-form-config-auth-method-container"
            >
              <KInput
                v-model.trim="configFields[VaultProviders.HCV].aws_auth_role"
                autocomplete="off"
                data-testid="vault-form-config-hcv-aws_auth_role"
                :label="t('form.config.hcv.fields.aws_auth_role.label')"
                :readonly="form.isReadonly"
                required
                type="text"
              />
              <KInput
                v-model.trim="configFields[VaultProviders.HCV].aws_auth_region"
                autocomplete="off"
                data-testid="vault-form-config-hcv-aws_auth_region"
                :label="t('form.config.hcv.fields.aws_auth_region.label')"
                :readonly="form.isReadonly"
                required
                type="text"
              />
              <KInput
                v-model.trim="configFields[VaultProviders.HCV].aws_login_path"
                autocomplete="off"
                data-testid="vault-form-config-hcv-aws_login_path"
                :label="t('form.config.hcv.fields.aws_login_path.label')"
                :readonly="form.isReadonly"
                type="text"
              />
              <KInput
                v-model.trim="configFields[VaultProviders.HCV].aws_sts_endpoint_url"
                autocomplete="off"
                data-testid="vault-form-config-hcv-aws_sts_endpoint_url"
                :label="t('form.config.hcv.fields.aws_sts_endpoint_url.label')"
                :readonly="form.isReadonly"
                type="text"
              />
              <SecretInput
                v-model.trim="configFields[VaultProviders.HCV].aws_access_key_id"
                autocomplete="off"
                data-testid="vault-form-config-hcv-aws_access_key_id"
                :label="t('form.config.hcv.fields.aws_access_key_id.label')"
                :readonly="form.isReadonly"
              />
              <SecretInput
                v-if="!isAiGateway"
                v-model="configFields[VaultProviders.HCV].aws_secret_access_key"
                autocomplete="off"
                data-testid="vault-form-config-hcv-aws_secret_access_key"
                :label="t('form.config.hcv.fields.aws_secret_access_key.label')"
                :readonly="form.isReadonly"
              />
              <SensitiveInput
                v-else
                :key="sensitiveInputMode"
                v-model="configFields[VaultProviders.HCV].aws_secret_access_key"
                data-testid="vault-form-config-hcv-aws_secret_access_key"
                :label="t('form.config.hcv.fields.aws_secret_access_key.label')"
                :mode="sensitiveInputMode"
                :readonly="form.isReadonly"
                :required="awsSecretRequired"
                use-secret-input
              />
              <KInput
                v-model.trim="configFields[VaultProviders.HCV].aws_assume_role_arn"
                autocomplete="off"
                data-testid="vault-form-config-hcv-aws_assume_role_arn"
                :label="t('form.config.hcv.fields.aws_assume_role_arn.label')"
                :readonly="form.isReadonly"
                type="text"
              />
              <KInput
                v-model.trim="configFields[VaultProviders.HCV].aws_role_session_name"
                autocomplete="off"
                data-testid="vault-form-config-hcv-aws_role_session_name"
                :label="t('form.config.hcv.fields.aws_role_session_name.label')"
                :readonly="form.isReadonly"
                type="text"
              />
            </div>
            <div
              v-else-if="config.hcvCspAuthMethodsAvailable && configFields[VaultProviders.HCV].auth_method === VaultAuthMethods.AWS_EC2"
              class="vault-form-config-auth-method-container"
            >
              <KInput
                v-model.trim="configFields[VaultProviders.HCV].aws_auth_role"
                autocomplete="off"
                data-testid="vault-form-config-hcv-aws_auth_role"
                :label="t('form.config.hcv.fields.aws_auth_role.label')"
                :readonly="form.isReadonly"
                required
                type="text"
              />
              <KInput
                v-model.trim="configFields[VaultProviders.HCV].aws_login_path"
                autocomplete="off"
                data-testid="vault-form-config-hcv-aws_login_path"
                :label="t('form.config.hcv.fields.aws_login_path.label')"
                :readonly="form.isReadonly"
                type="text"
              />
              <SecretInput
                v-model.trim="configFields[VaultProviders.HCV].aws_auth_nonce"
                autocomplete="off"
                data-testid="vault-form-config-hcv-aws_auth_nonce"
                :label="t('form.config.hcv.fields.aws_auth_nonce.label')"
                :readonly="form.isReadonly"
                required
              />
            </div>
            <div
              v-else-if="config.hcvCspAuthMethodsAvailable && configFields[VaultProviders.HCV].auth_method === VaultAuthMethods.AZURE"
              class="vault-form-config-auth-method-container"
            >
              <KInput
                v-model.trim="configFields[VaultProviders.HCV].azure_auth_role"
                autocomplete="off"
                data-testid="vault-form-config-hcv-azure_auth_role"
                :label="t('form.config.hcv.fields.azure_auth_role.label')"
                :readonly="form.isReadonly"
                required
                type="text"
              />
              <KInput
                v-model.trim="configFields[VaultProviders.HCV].azure_login_path"
                autocomplete="off"
                data-testid="vault-form-config-hcv-azure_login_path"
                :label="t('form.config.hcv.fields.azure_login_path.label')"
                :readonly="form.isReadonly"
                type="text"
              />
            </div>
            <div
              v-else-if="config.hcvCspAuthMethodsAvailable && configFields[VaultProviders.HCV].auth_method === VaultAuthMethods.GCP_GCE"
              class="vault-form-config-auth-method-container"
            >
              <KInput
                v-model.trim="configFields[VaultProviders.HCV].gcp_auth_role"
                autocomplete="off"
                data-testid="vault-form-config-hcv-gcp_auth_role"
                :label="t('form.config.hcv.fields.gcp_auth_role.label')"
                :readonly="form.isReadonly"
                required
                type="text"
              />
              <KInput
                v-model.trim="configFields[VaultProviders.HCV].gcp_login_path"
                autocomplete="off"
                data-testid="vault-form-config-hcv-gcp_login_path"
                :label="t('form.config.hcv.fields.gcp_login_path.label')"
                :readonly="form.isReadonly"
                type="text"
              />
            </div>
            <div
              v-else-if="config.hcvCspAuthMethodsAvailable && configFields[VaultProviders.HCV].auth_method === VaultAuthMethods.GCP_IAM"
              class="vault-form-config-auth-method-container"
            >
              <KInput
                v-model.trim="configFields[VaultProviders.HCV].gcp_auth_role"
                autocomplete="off"
                data-testid="vault-form-config-hcv-gcp_auth_role"
                :label="t('form.config.hcv.fields.gcp_auth_role.label')"
                :readonly="form.isReadonly"
                required
                type="text"
              />
              <KInput
                v-model.trim="configFields[VaultProviders.HCV].gcp_login_path"
                autocomplete="off"
                data-testid="vault-form-config-hcv-gcp_login_path"
                :label="t('form.config.hcv.fields.gcp_login_path.label')"
                :readonly="form.isReadonly"
                type="text"
              />
              <KInput
                v-model.trim="configFields[VaultProviders.HCV].gcp_service_account"
                autocomplete="off"
                data-testid="vault-form-config-hcv-gcp_service_account"
                :label="t('form.config.hcv.fields.gcp_service_account.label')"
                :readonly="form.isReadonly"
                required
                type="text"
              />
              <KInput
                v-model="configFields[VaultProviders.HCV].gcp_jwt_exp"
                autocomplete="off"
                data-testid="vault-form-config-hcv-gcp_jwt_exp"
                :label="t('form.config.hcv.fields.gcp_jwt_exp.label')"
                :readonly="form.isReadonly"
                required
                type="number"
              />
            </div>
            <div
              v-else-if="configFields[VaultProviders.HCV].auth_method === VaultAuthMethods.APP_ROLE"
              class="vault-form-config-auth-method-container"
            >
              <KInput
                v-model.trim="configFields[VaultProviders.HCV].approle_auth_path"
                autocomplete="off"
                data-testid="vault-form-config-hcv-approle_auth_path"
                :label="t('form.config.hcv.fields.approle_auth_path.label')"
                :readonly="form.isReadonly"
                type="text"
              />
              <KInput
                v-model.trim="configFields[VaultProviders.HCV].approle_role_id"
                autocomplete="off"
                data-testid="vault-form-config-hcv-approle_role_id"
                :label="t('form.config.hcv.fields.approle_role_id.label')"
                :readonly="form.isReadonly"
                required
                type="text"
              />
              <SecretInput
                v-model.trim="configFields[VaultProviders.HCV].approle_secret_id"
                autocomplete="off"
                data-testid="vault-form-config-hcv-approle_secret_id"
                :label="t('form.config.hcv.fields.approle_secret_id.label')"
                :readonly="form.isReadonly"
              />
              <KInput
                v-model.trim="configFields[VaultProviders.HCV].approle_secret_id_file"
                autocomplete="off"
                data-testid="vault-form-config-hcv-approle_secret_id_file"
                :label="t('form.config.hcv.fields.approle_secret_id_file.label')"
                :readonly="form.isReadonly"
                type="text"
              />
              <KCheckbox
                v-model="configFields[VaultProviders.HCV].approle_response_wrapping!"
                data-testid="vault-form-config-hcv-approle_response_wrapping"
                :label="t('form.config.hcv.fields.approle_response_wrapping.label')"
              />
            </div>
            <div
              v-else-if="configFields[VaultProviders.HCV].auth_method === VaultAuthMethods.CERT"
              class="vault-form-config-auth-method-container"
            >
              <KInput
                v-model.trim="configFields[VaultProviders.HCV].cert_auth_role_name"
                autocomplete="off"
                data-testid="vault-form-config-hcv-cert_auth_role_name"
                :label="t('form.config.hcv.fields.cert_auth_role_name.label')"
                :readonly="form.isReadonly"
              />
              <KTextArea
                v-model.trim="configFields[VaultProviders.HCV].cert_auth_cert"
                autocomplete="off"
                data-testid="vault-form-config-hcv-cert_auth_cert"
                :label="t('form.config.hcv.fields.cert_auth_cert.label')"
                :readonly="form.isReadonly"
                required
              />
              <KTextArea
                v-if="!isAiGateway"
                v-model="configFields[VaultProviders.HCV].cert_auth_cert_key"
                autocomplete="off"
                data-testid="vault-form-config-hcv-cert_auth_cert_key"
                :label="t('form.config.hcv.fields.cert_auth_cert_key.label')"
                :readonly="form.isReadonly"
                required
              />
              <SensitiveInput
                v-else
                :key="sensitiveInputMode"
                v-model="configFields[VaultProviders.HCV].cert_auth_cert_key"
                data-testid="vault-form-config-hcv-cert_auth_cert_key"
                :label="t('form.config.hcv.fields.cert_auth_cert_key.label')"
                :labels="{ rotateLabel: t('form.config.hcv.fields.cert_auth_cert_key.rotateLabel') }"
                :mode="sensitiveInputMode"
                multiline
                placeholder=""
                :readonly="form.isReadonly"
                :required="sensitiveInputMode === 'create'"
                @rotate="showCertKeyRotateAlert = true"
              >
                <template #alert>
                  <KAlert
                    v-if="showCertKeyRotateAlert"
                    :message="t('form.config.hcv.fields.cert_auth_cert_key.rotateAlert')"
                  />
                </template>
              </SensitiveInput>
            </div>
            <div
              v-else-if="configFields[VaultProviders.HCV].auth_method === VaultAuthMethods.JWT"
              class="vault-form-config-auth-method-container"
            >
              <KInput
                v-model.trim="configFields[VaultProviders.HCV].oauth2_token_endpoint"
                autocomplete="off"
                data-testid="vault-form-config-hcv-oauth2_token_endpoint"
                :label="t('form.config.hcv.fields.oauth2_token_endpoint.label')"
                :readonly="form.isReadonly"
                required
              />
              <KInput
                v-model.trim="configFields[VaultProviders.HCV].oauth2_client_id"
                autocomplete="off"
                data-testid="vault-form-config-hcv-oauth2_client_id"
                :label="t('form.config.hcv.fields.oauth2_client_id.label')"
                :readonly="form.isReadonly"
                required
              />
              <SecretInput
                v-if="!isAiGateway"
                v-model="configFields[VaultProviders.HCV].oauth2_client_secret"
                autocomplete="off"
                data-testid="vault-form-config-hcv-oauth2_client_secret"
                :label="t('form.config.hcv.fields.oauth2_client_secret.label')"
                :readonly="form.isReadonly"
                required
              />
              <SensitiveInput
                v-else
                :key="sensitiveInputMode"
                v-model="configFields[VaultProviders.HCV].oauth2_client_secret"
                data-testid="vault-form-config-hcv-oauth2_client_secret"
                :label="t('form.config.hcv.fields.oauth2_client_secret.label')"
                :mode="sensitiveInputMode"
                :readonly="form.isReadonly"
                :required="sensitiveInputMode === 'create'"
                use-secret-input
              />
              <KInput
                v-model.trim="configFields[VaultProviders.HCV].jwt_role"
                autocomplete="off"
                data-testid="vault-form-config-hcv-jwt_role"
                :label="t('form.config.hcv.fields.jwt_role.label')"
                :label-attributes="{
                  info: t('form.config.hcv.fields.jwt_role.tooltip'),
                  tooltipAttributes: { maxWidth: '400' },
                }"
                :readonly="form.isReadonly"
                required
              />
              <KInput
                v-model.trim="configFields[VaultProviders.HCV].oauth2_audiences"
                autocomplete="off"
                data-testid="vault-form-config-hcv-oauth2_audiences"
                :label="t('form.config.hcv.fields.oauth2_audiences.label')"
                :label-attributes="{
                  info: t('form.config.hcv.fields.oauth2_audiences.tooltip'),
                  tooltipAttributes: { maxWidth: '400' },
                }"
                :readonly="form.isReadonly"
              />
            </div>
            <KCheckbox
              v-if="config.base64FieldAvailable"
              v-model="configFields[VaultProviders.HCV].base64_decode!"
              data-testid="vault-form-config-hcv-base64_decode"
              :label="t('form.config.commonFields.base64_decode.label')"
              :label-attributes="{
                info: t('form.config.commonFields.base64_decode.tooltip'),
                tooltipAttributes: { maxWidth: '400' },
              }"
              :readonly="form.isReadonly"
            />
          </div>

          <!-- Azure fields -->
          <div
            v-if="vaultProvider === VaultProviders.AZURE"
            :key="`${VaultProviders.AZURE}-vault-config-fields`"
            class="vault-form-config-fields-container"
          >
            <KInput
              v-model.trim="configFields[VaultProviders.AZURE].location"
              autocomplete="off"
              data-testid="vault-form-config-azure-location"
              :label="t('form.config.azure.fields.location.label')"
              :readonly="form.isReadonly"
              required
              type="text"
            />
            <KInput
              v-model.trim="configFields[VaultProviders.AZURE].vault_uri"
              autocomplete="off"
              data-testid="vault-form-config-azure-uri"
              :label="t('form.config.azure.fields.vault_uri.label')"
              :readonly="form.isReadonly"
              required
              type="text"
            />
            <KInput
              v-model.trim="configFields[VaultProviders.AZURE].credentials_prefix"
              autocomplete="off"
              data-testid="vault-form-config-azure-prefix"
              :label="t('form.config.azure.fields.credential_prefix.label')"
              :readonly="form.isReadonly"
              required
              type="text"
            />
            <KSelect
              v-model="configFields[VaultProviders.AZURE].type"
              data-testid="vault-form-config-azure-type"
              :items="azureTypes"
              :label="t('form.config.azure.fields.type.label')"
              :placeholder="t('form.config.azure.fields.type.placeholder')"
              :readonly="form.isReadonly"
              required
              width="100%"
            />
            <KInput
              v-model.trim="configFields[VaultProviders.AZURE].client_id"
              autocomplete="off"
              data-testid="vault-form-config-azure-client-id"
              :label="t('form.config.azure.fields.client_id.label')"
              :readonly="form.isReadonly"
              type="text"
            />
            <KInput
              v-model.trim="configFields[VaultProviders.AZURE].tenant_id"
              autocomplete="off"
              data-testid="vault-form-config-azure-tenant-id"
              :label="t('form.config.azure.fields.tenant_id.label')"
              :readonly="form.isReadonly"
              type="text"
            />
            <KCheckbox
              v-if="config.base64FieldAvailable"
              v-model="configFields[VaultProviders.AZURE].base64_decode!"
              data-testid="vault-form-config-azure-base64_decode"
              :label="t('form.config.commonFields.base64_decode.label')"
              :label-attributes="{
                info: t('form.config.commonFields.base64_decode.tooltip'),
                tooltipAttributes: { maxWidth: '400' },
              }"
              :readonly="form.isReadonly"
            />
          </div>

          <!-- Azure Key Vault Certificates fields -->
          <div
            v-if="vaultProvider === VaultProviders.AZURE_CERTS"
            :key="`${VaultProviders.AZURE_CERTS}-vault-config-fields`"
            class="vault-form-config-fields-container"
          >
            <KInput
              v-model.trim="configFields[VaultProviders.AZURE_CERTS].vault_uri"
              autocomplete="off"
              data-testid="vault-form-config-azure-certs-vault-uri"
              :label="t('form.config.azure-certs.fields.vault_uri.label')"
              :readonly="form.isReadonly"
              required
              type="text"
            />
            <KInput
              v-model.trim="configFields[VaultProviders.AZURE_CERTS].credentials_prefix"
              autocomplete="off"
              data-testid="vault-form-config-azure-certs-credentials-prefix"
              :label="t('form.config.azure-certs.fields.credential_prefix.label')"
              :readonly="form.isReadonly"
              required
              type="text"
            />
            <KInput
              v-model.trim="configFields[VaultProviders.AZURE_CERTS].client_id"
              autocomplete="off"
              data-testid="vault-form-config-azure-certs-client-id"
              :label="t('form.config.azure-certs.fields.client_id.label')"
              :readonly="form.isReadonly"
              type="text"
            />
            <KInput
              v-model.trim="configFields[VaultProviders.AZURE_CERTS].tenant_id"
              autocomplete="off"
              data-testid="vault-form-config-azure-certs-tenant-id"
              :label="t('form.config.azure-certs.fields.tenant_id.label')"
              :readonly="form.isReadonly"
              type="text"
            />
          </div>

          <!-- Conjur fields -->
          <div
            v-if="vaultProvider === VaultProviders.CONJUR"
            :key="`${VaultProviders.CONJUR}-vault-config-fields`"
            class="vault-form-config-fields-container"
          >
            <KInput
              v-model.trim="configFields[VaultProviders.CONJUR].endpoint_url"
              autocomplete="off"
              data-testid="vault-form-config-conjur-endpoint_url"
              :label="t('form.config.conjur.fields.endpoint_url.label')"
              :label-attributes="{
                info: t('form.config.conjur.fields.endpoint_url.tooltip'),
                tooltipAttributes: { maxWidth: '400' },
              }"
              :readonly="form.isReadonly"
              required
              type="text"
            />
            <KInput
              v-model.trim="configFields[VaultProviders.CONJUR].login"
              autocomplete="off"
              data-testid="vault-form-config-conjur-login"
              :label="t('form.config.conjur.fields.login.label')"
              :label-attributes="{
                info: t('form.config.conjur.fields.login.tooltip'),
                tooltipAttributes: { maxWidth: '400' },
              }"
              :readonly="form.isReadonly"
              required
              type="text"
            />
            <KInput
              v-model.trim="configFields[VaultProviders.CONJUR].account"
              autocomplete="off"
              data-testid="vault-form-config-conjur-account"
              :label="t('form.config.conjur.fields.account.label')"
              :label-attributes="{
                info: t('form.config.conjur.fields.account.tooltip'),
                tooltipAttributes: { maxWidth: '400' },
              }"
              :readonly="form.isReadonly"
              required
              type="text"
            />
            <SecretInput
              v-if="!isAiGateway"
              v-model="configFields[VaultProviders.CONJUR].api_key"
              autocomplete="off"
              data-testid="vault-form-config-conjur-api_key"
              :label="t('form.config.conjur.fields.api_key.label')"
              :label-attributes="{
                info: t('form.config.conjur.fields.api_key.tooltip'),
                tooltipAttributes: { maxWidth: '400' },
              }"
              :readonly="form.isReadonly"
              required
            />
            <SensitiveInput
              v-else
              :key="sensitiveInputMode"
              v-model="configFields[VaultProviders.CONJUR].api_key"
              data-testid="vault-form-config-conjur-api_key"
              :label="t('form.config.conjur.fields.api_key.label')"
              :label-attributes="{
                info: t('form.config.conjur.fields.api_key.tooltip'),
                tooltipAttributes: { maxWidth: '400' },
              }"
              :mode="sensitiveInputMode"
              :readonly="form.isReadonly"
              :required="sensitiveInputMode === 'create'"
              use-secret-input
            />
            <KCheckbox
              v-if="config.base64FieldAvailable"
              v-model="configFields[VaultProviders.CONJUR].base64_decode!"
              data-testid="vault-form-config-env-base64_decode"
              :label="t('form.config.commonFields.base64_decode.label')"
              :label-attributes="{
                info: t('form.config.commonFields.base64_decode.tooltip'),
                tooltipAttributes: { maxWidth: '400' },
              }"
              :readonly="form.isReadonly"
            />
          </div>

          <!-- FS fields -->
          <div
            v-if="vaultProvider === VaultProviders.FS"
            :key="`${VaultProviders.FS}-vault-config-fields`"
            class="vault-form-config-fields-container"
          >
            <KInput
              v-model.trim="configFields[VaultProviders.FS].prefix"
              autocomplete="off"
              data-testid="vault-form-config-fs-prefix"
              :label="t('form.config.fs.fields.prefix.label')"
              :label-attributes="{
                info: t('form.config.fs.fields.prefix.tooltip'),
                tooltipAttributes: { maxWidth: '400' },
              }"
              :readonly="form.isReadonly"
              required
              type="text"
            />
            <KCheckbox
              v-if="config.base64FieldAvailable"
              v-model="configFields[VaultProviders.FS].base64_decode!"
              data-testid="vault-form-config-fs-base64_decode"
              :label="t('form.config.commonFields.base64_decode.label')"
              :label-attributes="{
                info: t('form.config.commonFields.base64_decode.tooltip'),
                tooltipAttributes: { maxWidth: '400' },
              }"
              :readonly="form.isReadonly"
            />
          </div>

          <div v-if="config.ttl">
            <KCollapse
              v-if="isAvailableTTLConfig"
              class="advanced-fields-collapse"
              data-testid="advanced-fields-collapse"
              trigger-alignment="leading"
              :trigger-label="t('form.config.advancedFields.title')"
            >
              <div class="wrapper">
                <div class="item-50">
                  <KInput
                    v-model="configFields[vaultProvider as VaultProviders.HCV | VaultProviders.GCP | VaultProviders.AWS | VaultProviders.AZURE | VaultProviders.CONJUR | VaultProviders.FS | VaultProviders.AZURE_CERTS].ttl"
                    data-testid="vault-ttl-input"
                    :label="t('form.config.advancedFields.ttl')"
                    :label-attributes="{
                      info: t('form.config.advancedFields.ttlTooltip'),
                      tooltipAttributes: { maxWidth: '400' },
                    }"
                    type="number"
                  />
                </div>

                <div class="item-50">
                  <KInput
                    v-model="configFields[vaultProvider as VaultProviders.HCV | VaultProviders.GCP | VaultProviders.AWS | VaultProviders.AZURE | VaultProviders.CONJUR | VaultProviders.FS | VaultProviders.AZURE_CERTS].neg_ttl"
                    data-testid="vault-neg-ttl-input"
                    :label="t('form.config.advancedFields.negTtl')"
                    :label-attributes="{
                      info: t('form.config.advancedFields.negTtlTooltip'),
                      tooltipAttributes: { maxWidth: '400' },
                    }"
                    type="number"
                  />
                </div>
              </div>

              <div class="wrapper">
                <div class="item-100">
                  <KInput
                    v-model="configFields[vaultProvider as VaultProviders.HCV | VaultProviders.GCP | VaultProviders.AWS | VaultProviders.AZURE | VaultProviders.CONJUR | VaultProviders.FS | VaultProviders.AZURE_CERTS].resurrect_ttl"
                    data-testid="vault-resurrect-ttl-input"
                    :label="t('form.config.advancedFields.resurrectTtl')"
                    :label-attributes="{
                      info: t('form.config.advancedFields.resurrectTtlTooltip'),
                      tooltipAttributes: { maxWidth: '400' },
                    }"
                    type="number"
                  />
                </div>
              </div>
            </KCollapse>
          </div>
        </TransitionGroup>
      </EntityFormSection>

      <EntityFormSection
        :description="t('form.sections.general.description')"
        :title="t('form.sections.general.title')"
      >
        <KInput
          v-model.trim="form.fields.prefix"
          autocomplete="off"
          data-testid="vault-form-prefix"
          :help="t(isAiGateway ? 'form.fields.prefix_ai_gateway.help' : 'form.fields.prefix.help')"
          :label="t(isAiGateway ? 'form.fields.prefix_ai_gateway.label' : 'form.fields.prefix.label')"
          :label-attributes="{
            info: t(isAiGateway ? 'form.fields.prefix_ai_gateway.tooltip' : 'form.fields.prefix.tooltip'),
            tooltipAttributes: { maxWidth: '400' },
          }"
          :placeholder="t(isAiGateway ? 'form.fields.prefix_ai_gateway.placeholder' : 'form.fields.prefix.placeholder')"
          :readonly="form.isReadonly"
          required
          type="text"
        />
        <KTextArea
          v-model.trim="form.fields.description"
          :character-limit="1000"
          class="vault-form-textarea"
          data-testid="vault-form-description"
          :label="t('form.fields.description.label')"
          :placeholder="t('form.fields.description.placeholder')"
          :readonly="form.isReadonly"
        />
        <KInput
          v-if="!isAiGateway"
          v-model.trim="form.fields.tags"
          autocomplete="off"
          data-testid="vault-form-tags"
          :help="t('form.fields.tags.help')"
          :label="t('form.fields.tags.label')"
          :placeholder="t('form.fields.tags.placeholder')"
          :readonly="form.isReadonly"
          type="text"
        />
        <slot
          v-if="isAiGateway"
          :disabled="form.isReadonly"
          :label-list="form.fields.labelList"
          name="labels"
          :update-label-list="updateLabelList"
        />
        <KAlert
          v-if="labelState.error"
          appearance="danger"
          data-testid="vault-label-error"
          :message="labelState.error"
          role="alert"
        />
      </EntityFormSection>
    </EntityBaseForm>
  </div>
</template>

<script lang="ts" setup>
import {
  useAxios,
  useErrors,
  useGatewayFeatureSupported,
  EntityFormSection,
  EntityBaseForm,
  EntityBaseFormType,
  SupportedEntityType,
  SensitiveInput,
} from '@kong-ui-public/entities-shared'
import { SecretInput } from '@kong-ui-public/misc-widgets'
import '@kong-ui-public/misc-widgets/dist/style.css'
import useI18n from '../composables/useI18n'
import '@kong-ui-public/entities-shared/dist/style.css'
import type { PropType } from 'vue'
import { computed, reactive, ref, watch } from 'vue'
import type {
  ConfigStoreConfig,
  KongVaultConfig,
  AWSVaultConfig,
  GCPVaultConfig,
  HCVVaultConfig,
  AzureVaultConfig,
  AzureCertsVaultConfig,
  VaultState,
  VaultStateFields,
  VaultLabelItem,
  KongManagerVaultFormConfig,
  KonnectVaultFormConfig,
  VaultPayload,
  ConjurVaultConfig,
  FSVaultConfig,
} from '../types'
import {
  VaultProviders,
  VaultAuthMethods,
  type KonnectConfigStore,
} from '../types'
import { useRouter } from 'vue-router'
import type { AxiosError, AxiosResponse } from 'axios'
import endpoints from '../vaults-endpoints'
import { toAiGatewayVaultPayload, fromAiGatewayVault } from '../ai-gateway-mappers'
import {
  KongIcon,
  CodeIcon,
  AwsIcon,
  HashicorpIcon,
  GoogleCloudIcon,
  AzureIcon,
  ConjourIcon,
  FolderIcon,
} from '@kong/icons'

interface ConfigFields {
  [VaultProviders.ENV]: KongVaultConfig
  [VaultProviders.AWS]: AWSVaultConfig
  [VaultProviders.GCP]: GCPVaultConfig
  [VaultProviders.HCV]: HCVVaultConfig
  [VaultProviders.AZURE]: AzureVaultConfig
  [VaultProviders.AZURE_CERTS]: AzureCertsVaultConfig
  [VaultProviders.KONNECT]: ConfigStoreConfig
  [VaultProviders.CONJUR]: ConjurVaultConfig
  [VaultProviders.FS]: FSVaultConfig
}

// Component props - This structure must exist in ALL entity components, with the exclusion of unneeded action props (e.g. if you don't need `canDelete`, just exclude it)
const props = defineProps({
  /** The base konnect or kongManger config. Pass additional config props in the shared entity component as needed. */
  config: {
    type: Object as PropType<KonnectVaultFormConfig | KongManagerVaultFormConfig>,
    required: true,
    validator: (config: KonnectVaultFormConfig | KongManagerVaultFormConfig): boolean => {
      if (!config || !['konnect', 'kongManager'].includes(config?.app)) return false
      if (config?.app === 'konnect' && config?.apiType !== 'aiGateway' && !config?.controlPlaneId) return false
      if (config?.app === 'kongManager' && typeof config?.workspace !== 'string') return false
      if (config?.apiType === 'aiGateway' && !config?.aiGatewayId) return false
      if (!config?.cancelRoute) return false
      return true
    },
  },
  /** If a valid vaultId is provided, it will put the form in Edit mode instead of Create */
  vaultId: {
    type: String as PropType<string | null>,
    required: false,
    default: null,
  },
})

const emit = defineEmits<{
  (e: 'update', data: VaultStateFields): void
  (e: 'error', error: AxiosError): void
  (e: 'loading', isLoading: boolean): void
}>()

defineSlots<{
  /**
   * AI Gateway only. The slot receives the current label list, the readonly state,
   * and a setter to write changes back into the form.
   */
  labels?(props: {
    labelList: VaultLabelItem[]
    disabled: boolean
    updateLabelList: (labelList: VaultLabelItem[]) => void
  }): any
}>()

const { i18nT, i18n: { t } } = useI18n()
const router = useRouter()
const { axiosInstance } = useAxios(props.config?.axiosRequestConfig)
const { getMessageFromError } = useErrors()

// AI Gateway runs on Konnect (app === 'konnect') but targets a different vault API.
const isAiGateway = computed((): boolean => props.config.apiType === 'aiGateway')
// Endpoint bucket to use: 'aiGateway' overrides the app-based key.
const endpointKey = computed<'konnect' | 'kongManager' | 'aiGateway'>(() => isAiGateway.value ? 'aiGateway' : props.config.app)
// entities-shared only substitutes {controlPlaneId}/{workspace}/{id}; the AI Gateway
// id placeholder must be replaced by us before any URL is used.
const withAiGatewayId = (url: string): string => url.replace(/{aiGatewayId}/gi, props.config.aiGatewayId || '')
// HashiCorp Vault `protocol` default: AI Gateway spec defaults to 'https'; the Kong API
// Gateway form keeps its historical 'http' default.
const defaultHcvProtocol = isAiGateway.value ? 'https' : 'http'

const form = reactive<VaultState>({
  fields: {
    prefix: '',
    description: '',
    tags: '',
    labelList: [],
  },
  isReadonly: false,
  errorMessage: '',
})

const originalFields = reactive<VaultStateFields>({
  prefix: '',
  description: '',
  tags: '',
  labelList: [],
})

const vaultProvider = ref<VaultProviders>(props.config.app === 'konnect' ? VaultProviders.KONNECT : VaultProviders.ENV)
const originalVaultProvider = ref<VaultProviders | null>(null)
const configStoreId = ref<string>()

// Ids only need to be unique within the list for the consuming labels UI to key rows.
let labelIdSeq = 0
const labelMapToList = (labels: Record<string, string>): VaultLabelItem[] =>
  Object.entries(labels).map(([key, value]) => ({ id: `label-${labelIdSeq++}`, key, value }))

const updateLabelList = (labelList: VaultLabelItem[]): void => {
  form.fields.labelList = labelList
}

const labelState = computed(() => {
  const entries = new Map<string, string>()
  for (const [index, label] of form.fields.labelList.entries()) {
    const key = label.key.trim()
    const hasValue = !!label.value.trim()
    if (!key && !hasValue) continue

    const row = index + 1
    if (!key) return { error: t('form.labels.missing_key', { row }) }
    if (entries.has(key)) return { error: t('form.labels.duplicate_key', { row }) }
    if (!hasValue) return { error: t('form.labels.missing_value', { row }) }
    entries.set(key, label.value)
  }
  return { labels: entries.size ? Object.fromEntries(entries) : undefined }
})

const isAvailableTTLConfig = computed(() => {
  return [VaultProviders.AWS, VaultProviders.GCP, VaultProviders.HCV, VaultProviders.AZURE, VaultProviders.CONJUR, VaultProviders.FS, VaultProviders.AZURE_CERTS].includes(vaultProvider.value)
})

const providers = computed<Array<{ label: string, value: VaultProviders }>>(() => {
  // AI Gateway supports a fixed provider set (no azure-certs / fs) and gates nothing
  // behind the gateway feature flags.
  if (isAiGateway.value) {
    return [
      { label: t('form.config.konnect.label'), value: VaultProviders.KONNECT },
      { label: t('form.config.env.label'), value: VaultProviders.ENV },
      { label: t('form.config.aws.label'), value: VaultProviders.AWS },
      { label: t('form.config.gcp.label'), value: VaultProviders.GCP },
      { label: t('form.config.hcv.label'), value: VaultProviders.HCV },
      { label: t('form.config.azure.label'), value: VaultProviders.AZURE },
      { label: t('form.config.conjur.label'), value: VaultProviders.CONJUR },
    ]
  }

  return [
    ...(
      props.config.app === 'konnect'
        ? [{
          label: t('form.config.konnect.label'),
          value: VaultProviders.KONNECT,
        }]
        : []
    ),
    {
      label: t('form.config.env.label'),
      value: VaultProviders.ENV,
    },
    {
      label: t('form.config.aws.label'),
      value: VaultProviders.AWS,
      disabled: !isOtherProvidersSupported.value,
    },
    {
      label: t('form.config.gcp.label'),
      value: VaultProviders.GCP,
      disabled: !isOtherProvidersSupported.value,
    },
    {
      label: t('form.config.hcv.label'),
      value: VaultProviders.HCV,
      disabled: !isOtherProvidersSupported.value,
    },
    ...(
      props.config.azureVaultProviderAvailable
        ? [{
          label: t('form.config.azure.label'),
          value: VaultProviders.AZURE,
          disabled: !isOtherProvidersSupported.value,
        }]
        : []
    ),
    ...(
      props.config.conjurVaultProviderAvailable
        ? [{
          label: t('form.config.conjur.label'),
          value: VaultProviders.CONJUR,
          disabled: !isOtherProvidersSupported.value,
        }]
        : []
    ),
    ...(
      props.config.fsVaultProviderAvailable
        ? [{
          label: t('form.config.fs.label'),
          value: VaultProviders.FS,
          disabled: !isOtherProvidersSupported.value,
        }]
        : []
    ),
    ...(
      props.config.azureCertsVaultProviderAvailable
        ? [{
          label: t('form.config.azure-certs.label'),
          value: VaultProviders.AZURE_CERTS,
          disabled: !isOtherProvidersSupported.value,
        }]
        : []
    ),
  ]
})

const base64FieldConfig = props.config.base64FieldAvailable ? { base64_decode: false } : {}

const configFields = reactive<ConfigFields>({
  [VaultProviders.KONNECT]: {},
  [VaultProviders.ENV]: {
    prefix: '',
    ...base64FieldConfig,
  } as KongVaultConfig,
  [VaultProviders.AWS]: {
    region: '',
    endpoint_url: '',
    assume_role_arn: '',
    role_session_name: 'KongVault',
    ...base64FieldConfig,
  } as AWSVaultConfig,
  [VaultProviders.GCP]: {
    project_id: '',
    ...base64FieldConfig,
  } as GCPVaultConfig,
  [VaultProviders.HCV]: {
    protocol: defaultHcvProtocol,
    host: '127.0.0.1',
    port: 8200,
    mount: 'secret',
    kv: 'v1',
    namespace: '',
    ssl_verify: true,
    auth_method: VaultAuthMethods.TOKEN,
    token: '',
    kube_role: '',
    kube_auth_path: '',
    kube_api_token_file: '',
    aws_auth_role: '',
    aws_auth_region: '',
    aws_auth_nonce: '',
    aws_login_path: '',
    aws_access_key_id: '',
    aws_secret_access_key: '',
    aws_sts_endpoint_url: '',
    aws_assume_role_arn: '',
    aws_role_session_name: '',
    azure_auth_role: '',
    azure_login_path: '',
    gcp_auth_role: '',
    gcp_login_path: '',
    gcp_service_account: '',
    gcp_jwt_exp: undefined,
    approle_auth_path: '',
    approle_role_id: '',
    approle_secret_id: '',
    approle_secret_id_file: '',
    approle_response_wrapping: false,
    cert_auth_cert: '',
    cert_auth_cert_key: '',
    cert_auth_role_name: '',
    oauth2_client_id: '',
    oauth2_client_secret: '',
    jwt_role: '',
    oauth2_token_endpoint: '',
    oauth2_audiences: '',
    ...base64FieldConfig,
  } as HCVVaultConfig,
  [VaultProviders.AZURE]: {
    location: '',
    vault_uri: '',
    type: 'secrets',
    credentials_prefix: 'AZURE',
    client_id: '',
    tenant_id: '',
    ...base64FieldConfig,
  } as AzureVaultConfig,
  [VaultProviders.AZURE_CERTS]: {
    vault_uri: '',
    credentials_prefix: 'AZURE',
    client_id: '',
    tenant_id: '',
    ttl: 3600,
  } as AzureCertsVaultConfig,
  [VaultProviders.CONJUR]: {
    endpoint_url: '',
    auth_method: 'api_key',
    ...base64FieldConfig,
  },
  [VaultProviders.FS]: {
    prefix: '',
    ...base64FieldConfig,
  } as FSVaultConfig,
})

const originalConfigFields = reactive<ConfigFields>({
  [VaultProviders.KONNECT]: {},
  [VaultProviders.ENV]: {
    prefix: '',
    ...base64FieldConfig,
  } as KongVaultConfig,
  [VaultProviders.AWS]: {
    region: '',
    endpoint_url: '',
    assume_role_arn: '',
    role_session_name: 'KongVault',
    ...base64FieldConfig,
  } as AWSVaultConfig,
  [VaultProviders.GCP]: {
    project_id: '',
    ...base64FieldConfig,
  } as GCPVaultConfig,
  [VaultProviders.HCV]: {
    protocol: defaultHcvProtocol,
    host: '127.0.0.1',
    port: 8200,
    mount: 'secret',
    kv: 'v1',
    namespace: '',
    ssl_verify: true,
    auth_method: VaultAuthMethods.TOKEN,
    token: '',
    kube_role: '',
    kube_auth_path: '',
    kube_api_token_file: '',
    aws_auth_role: '',
    aws_auth_region: '',
    aws_auth_nonce: '',
    aws_login_path: '',
    aws_access_key_id: '',
    aws_secret_access_key: '',
    aws_sts_endpoint_url: '',
    aws_assume_role_arn: '',
    aws_role_session_name: '',
    azure_auth_role: '',
    azure_login_path: '',
    gcp_auth_role: '',
    gcp_login_path: '',
    gcp_service_account: '',
    gcp_jwt_exp: undefined,
    approle_auth_path: '',
    approle_role_id: '',
    approle_secret_id: '',
    approle_secret_id_file: '',
    approle_response_wrapping: false,
    cert_auth_cert: '',
    cert_auth_cert_key: '',
    cert_auth_role_name: '',
    oauth2_client_id: '',
    oauth2_client_secret: '',
    jwt_role: '',
    oauth2_token_endpoint: '',
    oauth2_audiences: '',
    ...base64FieldConfig,
  } as HCVVaultConfig,
  [VaultProviders.AZURE]: {
    location: '',
    vault_uri: '',
    type: 'secrets',
    credentials_prefix: 'AZURE',
    client_id: '',
    tenant_id: '',
    ...base64FieldConfig,
  } as AzureVaultConfig,
  [VaultProviders.AZURE_CERTS]: {
    vault_uri: '',
    credentials_prefix: 'AZURE',
    client_id: '',
    tenant_id: '',
    ttl: 3600,
  } as AzureCertsVaultConfig,
  [VaultProviders.CONJUR]: {
    endpoint_url: '',
    auth_method: 'api_key',
    ...base64FieldConfig,
  },
  [VaultProviders.FS]: {
    prefix: '',
    ...base64FieldConfig,
  } as FSVaultConfig,
})

const awsRegions = [
  { label: `${t('form.config.aws.fields.region.locations.us-east-1.location')} (us-east-1)`, value: 'us-east-1' },
  { label: `${t('form.config.aws.fields.region.locations.us-east-2.location')} (us-east-2)`, value: 'us-east-2' },
  { label: `${t('form.config.aws.fields.region.locations.us-west-1.location')} (us-west-1)`, value: 'us-west-1' },
  { label: `${t('form.config.aws.fields.region.locations.us-west-2.location')} (us-west-2)`, value: 'us-west-2' },
  { label: `${t('form.config.aws.fields.region.locations.af-south-1.location')} (af-south-1)`, value: 'af-south-1' },
  { label: `${t('form.config.aws.fields.region.locations.ap-east-1.location')} (ap-east-1)`, value: 'ap-east-1' },
  { label: `${t('form.config.aws.fields.region.locations.ap-southeast-3.location')} (ap-southeast-3)`, value: 'ap-southeast-3' },
  { label: `${t('form.config.aws.fields.region.locations.ap-south-1.location')} (ap-south-1)`, value: 'ap-south-1' },
  { label: `${t('form.config.aws.fields.region.locations.ap-northeast-1.location')} (ap-northeast-1)`, value: 'ap-northeast-1' },
  { label: `${t('form.config.aws.fields.region.locations.ap-northeast-2.location')} (ap-northeast-2)`, value: 'ap-northeast-2' },
  { label: `${t('form.config.aws.fields.region.locations.ap-northeast-3.location')} (ap-northeast-3)`, value: 'ap-northeast-3' },
  { label: `${t('form.config.aws.fields.region.locations.ap-southeast-1.location')} (ap-southeast-1)`, value: 'ap-southeast-1' },
  { label: `${t('form.config.aws.fields.region.locations.ap-southeast-2.location')} (ap-southeast-2)`, value: 'ap-southeast-2' },
  { label: `${t('form.config.aws.fields.region.locations.ca-central-1.location')} (ca-central-1)`, value: 'ca-central-1' },
  { label: `${t('form.config.aws.fields.region.locations.eu-central-1.location')} (eu-central-1)`, value: 'eu-central-1' },
  { label: `${t('form.config.aws.fields.region.locations.eu-west-1.location')} (eu-west-1)`, value: 'eu-west-1' },
  { label: `${t('form.config.aws.fields.region.locations.eu-west-2.location')} (eu-west-2)`, value: 'eu-west-2' },
  { label: `${t('form.config.aws.fields.region.locations.eu-west-3.location')} (eu-west-3)`, value: 'eu-west-3' },
  { label: `${t('form.config.aws.fields.region.locations.eu-south-1.location')} (eu-south-1)`, value: 'eu-south-1' },
  { label: `${t('form.config.aws.fields.region.locations.eu-north-1.location')} (eu-north-1)`, value: 'eu-north-1' },
  { label: `${t('form.config.aws.fields.region.locations.me-south-1.location')} (me-south-1)`, value: 'me-south-1' },
  { label: `${t('form.config.aws.fields.region.locations.sa-east-1.location')} (sa-east-1)`, value: 'sa-east-1' },
  { label: `${t('form.config.aws.fields.region.locations.us-gov-east-1.location')} (us-gov-east-1)`, value: 'us-gov-east-1' },
  { label: `${t('form.config.aws.fields.region.locations.us-gov-west-1.location')} (us-gov-west-1)`, value: 'us-gov-west-1' },
]

const azureTypes = [{ label: 'secrets', value: 'secrets' }]

const protocols = [{ label: 'http', value: 'http' }, { label: 'https', value: 'https' }]

const kvVersions = [{ label: 'v1', value: 'v1' }, { label: 'v2', value: 'v2' }]

const formType = computed((): EntityBaseFormType => props.vaultId
  ? EntityBaseFormType.Edit
  : EntityBaseFormType.Create)

const showCertKeyRotateAlert = ref(false)

// Credentials belong to an authentication endpoint and identity, independent of
// the vault name, secret mount, cache settings, and other metadata.
const getCredential = (provider: VaultProviders | null, { hcv, conjur }: ConfigFields) => {
  if (provider === VaultProviders.CONJUR) {
    return { field: 'api_key', identity: JSON.stringify([provider, conjur.endpoint_url, conjur.account, conjur.login]) } as const
  }
  if (provider !== VaultProviders.HCV) return

  const identity = (...parts: Array<string | undefined>) =>
    JSON.stringify([provider, hcv.protocol, hcv.host, String(hcv.port), hcv.namespace || '', hcv.auth_method, ...parts])
  switch (hcv.auth_method) {
    case VaultAuthMethods.TOKEN:
      return { field: 'token', identity: identity() } as const
    case VaultAuthMethods.JWT:
      return { field: 'oauth2_client_secret', identity: identity(hcv.oauth2_token_endpoint, hcv.oauth2_client_id) } as const
    case VaultAuthMethods.CERT:
      return { field: 'cert_auth_cert_key', identity: identity(hcv.cert_auth_cert) } as const
    case VaultAuthMethods.AWS_IAM:
      return { field: 'aws_secret_access_key', identity: identity(hcv.aws_access_key_id, hcv.aws_sts_endpoint_url) } as const
    case VaultAuthMethods.AWS_EC2:
      return { field: 'aws_auth_nonce', identity: identity(hcv.aws_auth_role, hcv.aws_login_path) } as const
    case VaultAuthMethods.APP_ROLE:
      return { field: 'approle_secret_id', identity: identity(hcv.approle_auth_path, hcv.approle_role_id) } as const
  }
}

const credential = computed(() => getCredential(vaultProvider.value, configFields))
const writeOnlyCredential = computed(() => {
  const current = credential.value
  if (!isAiGateway.value || current?.field === 'approle_secret_id' || current?.field === 'aws_auth_nonce') return
  return current
})
const canKeepSecret = computed(() => {
  if (!writeOnlyCredential.value || formType.value !== EntityBaseFormType.Edit) return false
  return writeOnlyCredential.value.identity === getCredential(originalVaultProvider.value, originalConfigFields)?.identity
})
const sensitiveInputMode = computed(() => canKeepSecret.value ? 'edit' : 'create')
const awsSecretRequired = computed(() => !canKeepSecret.value && !!configFields.hcv.aws_access_key_id)

const clearCredential = (previous: NonNullable<typeof credential.value>) => {
  if (previous.field === 'api_key') configFields.conjur.api_key = ''
  else configFields.hcv[previous.field] = ''
  showCertKeyRotateAlert.value = false
}

watch(credential, (current, previous) => {
  if (previous && previous.identity !== current?.identity) clearCredential(previous)
})

const nonBlankSecret = (value?: string) => value?.trim() ? value : undefined

const fetchUrl = computed<string>(() => withAiGatewayId(endpoints.form[endpointKey.value]?.edit))

// On edit, the provider/type cannot be changed for Kong Manager or AI Gateway vaults.
const vaultProviderDisabled = computed<boolean>(() => formType.value === EntityBaseFormType.Edit && (props.config.app === 'kongManager' || isAiGateway.value))
// AI Gateway rejects an auth method update. Other gateways allow it.
const vaultAuthMethodDisabled = computed<boolean>(() => formType.value === EntityBaseFormType.Edit && isAiGateway.value)
const isOtherProvidersSupported = computed<boolean>(() => props.config.app === 'konnect' || useGatewayFeatureSupported({
  gatewayInfo: props.config.gatewayInfo,
  // vault name can only be `env` in Gateway Community Edition
  supportedRange: {
    enterprise: [],
  },
}))

const cancelHandler = (): void => {
  router.push(props.config?.cancelRoute || { name: 'vault-list' })
}

const loadingHandler = (val: boolean): void => {
  emit('loading', val)
}

const fetchErrorHandler = (err: AxiosError): void => {
  emit('error', err)
}

const getProviderIcon = (providerName: VaultProviders) => {
  switch (providerName) {
    case VaultProviders.KONNECT:
      return KongIcon
    case VaultProviders.ENV:
      return CodeIcon
    case VaultProviders.AWS:
      return AwsIcon
    case VaultProviders.GCP:
      return GoogleCloudIcon
    case VaultProviders.HCV:
      return HashicorpIcon
    case VaultProviders.AZURE:
      return AzureIcon
    case VaultProviders.AZURE_CERTS:
      return AzureIcon
    case VaultProviders.CONJUR:
      return ConjourIcon
    case VaultProviders.FS:
      return FolderIcon
  }
}

const getProviderDescription = (providerName: VaultProviders) => {
  switch (providerName) {
    case VaultProviders.KONNECT:
      return t('form.config.konnect.description')
    case VaultProviders.ENV:
      return t('form.config.env.description')
    case VaultProviders.AWS:
      return t('form.config.aws.description')
    case VaultProviders.GCP:
      return t('form.config.gcp.description')
    case VaultProviders.HCV:
      return t('form.config.hcv.description')
    case VaultProviders.AZURE:
      return t('form.config.azure.description')
    case VaultProviders.AZURE_CERTS:
      return t('form.config.azure-certs.description')
    case VaultProviders.CONJUR:
      return t('form.config.conjur.description')
    case VaultProviders.FS:
      return t('form.config.fs.description')
  }
}

const updateFormValues = (rawData: Record<string, any>): void => {
  // AI Gateway returns a different vault shape (type/name/renamed hcv fields);
  // normalize it to the gateway shape the rest of this function expects.
  const data = isAiGateway.value ? fromAiGatewayVault(rawData?.item ?? rawData) : rawData

  form.fields.prefix = data?.item?.prefix || data?.prefix || ''
  form.fields.description = data?.item?.description || data?.description || ''

  const tags = data?.item?.tags || data?.tags || []
  form.fields.tags = tags?.join(', ') || ''

  if (isAiGateway.value) {
    // Read the raw record. The mapper formats labels as strings for display.
    const labelsRecord: Record<string, string> = (rawData?.item ?? rawData)?.labels ?? {}
    form.fields.labelList = labelMapToList(labelsRecord)
  }

  Object.assign(originalFields, form.fields)
  originalFields.labelList = form.fields.labelList.map((l: VaultLabelItem) => ({ ...l }))

  const config = data?.item?.config || data?.config || null
  if (config && (Object.keys(config).length || data?.name === VaultProviders.KONNECT)) {
    vaultProvider.value = data?.item?.name || data?.name || ''
    originalVaultProvider.value = vaultProvider.value
    configStoreId.value = data?.config?.config_store_id || undefined
    Object.assign(configFields[vaultProvider.value], config)

    Object.assign(originalConfigFields[vaultProvider.value], config)
  } else {
    form.errorMessage = 'Error loading vault config'
  }
}

// return true if the value is one of '', undefined or null
const isEmpty = (v: unknown): boolean => v === '' || v == null

/**
 * Is the form submit button enabled?
 */
const isVaultConfigValid = computed((): boolean => {
  if (vaultProvider.value === VaultProviders.CONJUR) {
    const { endpoint_url, account, login, api_key } = configFields.conjur
    return !!(endpoint_url && account && login && (canKeepSecret.value || nonBlankSecret(api_key)))
  }
  // HashiCorp Vault fields logic
  if (vaultProvider.value === VaultProviders.HCV) {
    const hcv = configFields.hcv
    if (isAiGateway.value && hcv.auth_method === VaultAuthMethods.AWS_IAM) {
      const secret = nonBlankSecret(hcv.aws_secret_access_key)
      if (awsSecretRequired.value && !secret) return false
      if (secret && !hcv.aws_access_key_id) return false
    }
    return !Object.keys(configFields[VaultProviders.HCV]).filter(key => {
      // namespace and ttl fields are optional fields
      if (
        [
          'namespace',
          'ttl',
          'neg_ttl',
          'resurrect_ttl',
          'kube_role',
          'kube_api_token_file',
          'cert_auth_role_name',
          'kube_auth_path',
          'approle_auth_path',
          'approle_secret_id',
          'approle_secret_id_file',
          'oauth2_audiences',
          'aws_login_path',
          'aws_sts_endpoint_url',
          'aws_assume_role_arn',
          'aws_role_session_name',
          'azure_login_path',
          'gcp_login_path',
        ].includes(key)
      ) {
        return false
      }
      // Skip CSP auth fields entirely when the CSP auth-method feature flag is off.
      if (!props.config.hcvCspAuthMethodsAvailable && ['aws_auth_role', 'aws_auth_region', 'aws_auth_nonce', 'aws_access_key_id', 'aws_secret_access_key', 'aws_login_path', 'aws_sts_endpoint_url', 'aws_assume_role_arn', 'aws_role_session_name', 'azure_auth_role', 'azure_login_path', 'gcp_auth_role', 'gcp_login_path', 'gcp_service_account', 'gcp_jwt_exp'].includes(key)) {
        return false
      }
      if (![VaultAuthMethods.AWS_IAM, VaultAuthMethods.AWS_EC2].includes(configFields[VaultProviders.HCV].auth_method as VaultAuthMethods) && key === 'aws_auth_role') {
        return false
      }
      if (configFields[VaultProviders.HCV].auth_method !== VaultAuthMethods.AWS_IAM && ['aws_auth_region', 'aws_access_key_id', 'aws_secret_access_key'].includes(key)) {
        return false
      }
      if (configFields[VaultProviders.HCV].auth_method === VaultAuthMethods.AWS_IAM && ['aws_access_key_id', 'aws_secret_access_key'].includes(key)) {
        return false
      }
      if (configFields[VaultProviders.HCV].auth_method !== VaultAuthMethods.AWS_EC2 && key === 'aws_auth_nonce') {
        return false
      }
      if (configFields[VaultProviders.HCV].auth_method !== VaultAuthMethods.AZURE && key === 'azure_auth_role') {
        return false
      }
      if (![VaultAuthMethods.GCP_GCE, VaultAuthMethods.GCP_IAM].includes(configFields[VaultProviders.HCV].auth_method as VaultAuthMethods) && key === 'gcp_auth_role') {
        return false
      }
      if (configFields[VaultProviders.HCV].auth_method !== VaultAuthMethods.GCP_IAM && ['gcp_service_account', 'gcp_jwt_exp'].includes(key)) {
        return false
      }
      // token is not needed if auth method is not token
      if (configFields[VaultProviders.HCV].auth_method !== VaultAuthMethods.TOKEN && key === 'token') {
        return false
      }
      // approle_role_id and approle_response_wrapping don't need to be verified if auth method is not approle
      if (configFields[VaultProviders.HCV].auth_method !== VaultAuthMethods.APP_ROLE && (key === 'approle_role_id' || key === 'approle_response_wrapping')) {
        return false
      }
      if (configFields[VaultProviders.HCV].auth_method === VaultAuthMethods.APP_ROLE && key === 'approle_response_wrapping' && typeof (configFields[vaultProvider.value] as HCVVaultConfig)[key] === 'boolean') {
        return false
      }
      if (configFields[VaultProviders.HCV].auth_method !== VaultAuthMethods.CERT && ['cert_auth_cert', 'cert_auth_cert_key'].includes(key)) {
        return false
      }
      if (configFields[VaultProviders.HCV].auth_method !== VaultAuthMethods.JWT && ['oauth2_client_id', 'oauth2_client_secret', 'jwt_role', 'oauth2_token_endpoint'].includes(key)) {
        return false
      }
      if (key === 'token' || key === 'oauth2_client_secret' || key === 'cert_auth_cert_key') {
        return !canKeepSecret.value && !nonBlankSecret(hcv[key])
      }
      return isEmpty((configFields[vaultProvider.value] as HCVVaultConfig)[key as keyof HCVVaultConfig])
    }).length
  }

  // Azure Vault fields logic
  if (vaultProvider.value === VaultProviders.AZURE) {
    return !Object.keys(configFields[VaultProviders.AZURE]).filter(key => {
      // client_id, tenant_id and ttl fields are optional
      if (['client_id', 'tenant_id', 'ttl', 'neg_ttl', 'resurrect_ttl'].includes(key)) {
        return false
      }
      return isEmpty((configFields[vaultProvider.value] as AzureVaultConfig)[key as keyof AzureVaultConfig])
    }).length
  }

  // Azure Key Vault Certificates fields logic
  if (vaultProvider.value === VaultProviders.AZURE_CERTS) {
    return !Object.keys(configFields[VaultProviders.AZURE_CERTS]).filter(key => {
      // client_id, tenant_id and ttl fields are optional
      if (['client_id', 'tenant_id', 'ttl', 'neg_ttl', 'resurrect_ttl'].includes(key)) {
        return false
      }
      return isEmpty((configFields[vaultProvider.value] as AzureCertsVaultConfig)[key as keyof AzureCertsVaultConfig])
    }).length
  }

  // AWS Vault fields logic
  if (vaultProvider.value === VaultProviders.AWS) {
    return !Object.keys(configFields[VaultProviders.AWS]).filter(key => {
      // sts_endpoint_url, endpoint_url, assume_role_arn and ttl fields are optional
      if (['endpoint_url', 'assume_role_arn', 'ttl', 'neg_ttl', 'resurrect_ttl', 'sts_endpoint_url'].includes(key)) {
        return false
      }
      return isEmpty((configFields[vaultProvider.value] as AWSVaultConfig)[key as keyof AWSVaultConfig])
    }).length
  }

  return !Object.keys(configFields[vaultProvider.value]).filter(key => {
    // ttl fields are optional
    if (['ttl', 'neg_ttl', 'resurrect_ttl'].includes(key)) {
      return false
    }
    return isEmpty((configFields[vaultProvider.value] as KongVaultConfig | GCPVaultConfig | FSVaultConfig)[key as keyof (KongVaultConfig | GCPVaultConfig | FSVaultConfig)])
  }).length
})
const isFormValid = computed((): boolean => !!form.fields.prefix && isVaultConfigValid.value && !labelState.value.error)
const changesExist = computed(() => {
  if (vaultProvider.value !== originalVaultProvider.value || JSON.stringify(form.fields) !== JSON.stringify(originalFields)) return true

  const field = writeOnlyCredential.value?.field
  const serialize = (fields: ConfigFields) => JSON.stringify(fields[vaultProvider.value], (key, value) =>
    key === field ? nonBlankSecret(value) : value)
  return serialize(configFields) !== serialize(originalConfigFields)
})

/* ---------------
 * Saving
 * ---------------
 */

/**
 * Build the submit URL
 */
const submitUrl = computed<string>(() => {
  let url = `${props.config.apiBaseUrl}${endpoints.form[endpointKey.value][formType.value]}`

  if (props.config.app === 'konnect') {
    url = url.replace(/{controlPlaneId}/gi, props.config?.controlPlaneId || '')
  }

  return withAiGatewayId(url)
    .replace(/\/{workspace}/gi, props.config?.workspace ? `/${props.config.workspace}` : '')
    .replace(/{id}/gi, props.vaultId ?? '') // Always replace the id when editing
})

const getPayload = computed((): Record<string, any> => {
  const gcpJwtExp = parseInt(String((configFields[VaultProviders.HCV] as HCVVaultConfig).gcp_jwt_exp), 10)

  const hcvConfig = {
    protocol: configFields[VaultProviders.HCV].protocol,
    host: configFields[VaultProviders.HCV].host,
    port: parseInt(configFields[VaultProviders.HCV].port.toString()),
    mount: configFields[VaultProviders.HCV].mount,
    kv: configFields[VaultProviders.HCV].kv,
    namespace: configFields[VaultProviders.HCV].namespace || null,
    ...(props.config.hcvSslVerifyAvailable && { ssl_verify: configFields[VaultProviders.HCV].ssl_verify ?? true }),
    auth_method: configFields[VaultProviders.HCV].auth_method,
    ...(props.config.base64FieldAvailable && { base64_decode: configFields[VaultProviders.HCV].base64_decode }),
    ...(configFields[VaultProviders.HCV].auth_method === VaultAuthMethods.TOKEN && { token: nonBlankSecret(configFields.hcv.token) }),
    // For Kong Admin API, when auth_method is kubernetes, token must be in the request body and its value has to be null
    ...(configFields[VaultProviders.HCV].auth_method === VaultAuthMethods.K8S && {
      kube_role: configFields[VaultProviders.HCV].kube_role || undefined,
      kube_auth_path: configFields[VaultProviders.HCV].kube_auth_path || undefined,
      kube_api_token_file: configFields[VaultProviders.HCV].kube_api_token_file || undefined,
      token: null,
    }),
    ...(configFields[VaultProviders.HCV].auth_method === VaultAuthMethods.AWS_IAM && {
      aws_auth_role: (configFields[VaultProviders.HCV] as HCVVaultConfig).aws_auth_role || undefined,
      aws_auth_region: (configFields[VaultProviders.HCV] as HCVVaultConfig).aws_auth_region || undefined,
      aws_login_path: (configFields[VaultProviders.HCV] as HCVVaultConfig).aws_login_path || undefined,
      aws_access_key_id: (configFields[VaultProviders.HCV] as HCVVaultConfig).aws_access_key_id || undefined,
      aws_secret_access_key: nonBlankSecret(configFields.hcv.aws_secret_access_key),
      aws_sts_endpoint_url: (configFields[VaultProviders.HCV] as HCVVaultConfig).aws_sts_endpoint_url || undefined,
      aws_assume_role_arn: (configFields[VaultProviders.HCV] as HCVVaultConfig).aws_assume_role_arn || undefined,
      aws_role_session_name: (configFields[VaultProviders.HCV] as HCVVaultConfig).aws_role_session_name || undefined,
    }),
    ...(configFields[VaultProviders.HCV].auth_method === VaultAuthMethods.AWS_EC2 && {
      aws_auth_role: (configFields[VaultProviders.HCV] as HCVVaultConfig).aws_auth_role || undefined,
      aws_auth_nonce: (configFields[VaultProviders.HCV] as HCVVaultConfig).aws_auth_nonce || undefined,
      aws_login_path: (configFields[VaultProviders.HCV] as HCVVaultConfig).aws_login_path || undefined,
    }),
    ...(configFields[VaultProviders.HCV].auth_method === VaultAuthMethods.AZURE && {
      azure_auth_role: (configFields[VaultProviders.HCV] as HCVVaultConfig).azure_auth_role || undefined,
      azure_login_path: (configFields[VaultProviders.HCV] as HCVVaultConfig).azure_login_path || undefined,
    }),
    ...(configFields[VaultProviders.HCV].auth_method === VaultAuthMethods.GCP_GCE && {
      gcp_auth_role: (configFields[VaultProviders.HCV] as HCVVaultConfig).gcp_auth_role || undefined,
      gcp_login_path: (configFields[VaultProviders.HCV] as HCVVaultConfig).gcp_login_path || undefined,
    }),
    ...(configFields[VaultProviders.HCV].auth_method === VaultAuthMethods.GCP_IAM && {
      gcp_auth_role: (configFields[VaultProviders.HCV] as HCVVaultConfig).gcp_auth_role || undefined,
      gcp_login_path: (configFields[VaultProviders.HCV] as HCVVaultConfig).gcp_login_path || undefined,
      gcp_service_account: (configFields[VaultProviders.HCV] as HCVVaultConfig).gcp_service_account || undefined,
      gcp_jwt_exp: Number.isNaN(gcpJwtExp) ? undefined : gcpJwtExp,
    }),
    ...(configFields[VaultProviders.HCV].auth_method === VaultAuthMethods.APP_ROLE && {
      approle_auth_path: configFields[VaultProviders.HCV].approle_auth_path || undefined,
      approle_role_id: configFields[VaultProviders.HCV].approle_role_id,
      approle_secret_id: configFields[VaultProviders.HCV].approle_secret_id || undefined,
      approle_secret_id_file: configFields[VaultProviders.HCV].approle_secret_id_file || undefined,
      approle_response_wrapping: configFields[VaultProviders.HCV].approle_response_wrapping ?? false,
    }),
    ...(configFields[VaultProviders.HCV].auth_method === VaultAuthMethods.CERT && {
      cert_auth_role_name: configFields[VaultProviders.HCV].cert_auth_role_name || undefined,
      cert_auth_cert: configFields[VaultProviders.HCV].cert_auth_cert,
      cert_auth_cert_key: nonBlankSecret(configFields.hcv.cert_auth_cert_key),
    }),
    ...(configFields[VaultProviders.HCV].auth_method === VaultAuthMethods.JWT && {
      oauth2_audiences: (configFields[VaultProviders.HCV] as HCVVaultConfig).oauth2_audiences || null,
      oauth2_client_id: (configFields[VaultProviders.HCV] as HCVVaultConfig).oauth2_client_id,
      oauth2_client_secret: nonBlankSecret(configFields.hcv.oauth2_client_secret),
      jwt_role: (configFields[VaultProviders.HCV] as HCVVaultConfig).jwt_role,
      oauth2_token_endpoint: (configFields[VaultProviders.HCV] as HCVVaultConfig).oauth2_token_endpoint,
    }),
  }

  const azureConfig = {
    ...configFields[vaultProvider.value],
    client_id: (configFields[vaultProvider.value] as AzureVaultConfig).client_id || null,
    tenant_id: (configFields[vaultProvider.value] as AzureVaultConfig).tenant_id || null,
  }

  const azureCertsConfig = {
    ...configFields[vaultProvider.value],
    client_id: (configFields[vaultProvider.value] as AzureCertsVaultConfig).client_id || null,
    tenant_id: (configFields[vaultProvider.value] as AzureCertsVaultConfig).tenant_id || null,
  }

  const awsConfig = {
    ...configFields[vaultProvider.value],
    endpoint_url: (configFields[vaultProvider.value] as AWSVaultConfig).endpoint_url || null,
    assume_role_arn: (configFields[vaultProvider.value] as AWSVaultConfig).assume_role_arn || null,
    ...(props.config.awsStsEndpointUrlAvailable ? { sts_endpoint_url: (configFields[vaultProvider.value] as AWSVaultConfig).sts_endpoint_url || null } : {}),
  }

  let config: VaultPayload['config'] = configFields[vaultProvider.value]
  if (vaultProvider.value === VaultProviders.HCV) {
    config = hcvConfig
  } else if (vaultProvider.value === VaultProviders.CONJUR) {
    config = { ...configFields.conjur, api_key: nonBlankSecret(configFields.conjur.api_key) }
  } else if (vaultProvider.value === VaultProviders.AZURE) {
    config = azureConfig
  } else if (vaultProvider.value === VaultProviders.AZURE_CERTS) {
    config = azureCertsConfig
  } else if (vaultProvider.value === VaultProviders.AWS) {
    config = awsConfig
  }

  let ttlFields = {}
  if (![VaultProviders.KONNECT, VaultProviders.ENV].includes(vaultProvider.value)) {
    const fields = configFields[vaultProvider.value as VaultProviders.HCV | VaultProviders.GCP | VaultProviders.AWS | VaultProviders.AZURE | VaultProviders.CONJUR | VaultProviders.FS | VaultProviders.AZURE_CERTS]
    const ttl = fields.ttl
    const negTtl = fields.neg_ttl
    const resurrectTtl = fields.resurrect_ttl
    ttlFields = {
      ttl: isEmpty(ttl) ? null : parseInt(String(ttl), 10),
      neg_ttl: isEmpty(negTtl) ? null : parseInt(String(negTtl), 10),
      resurrect_ttl: isEmpty(resurrectTtl) ? null : parseInt(String(resurrectTtl), 10),
    }
  }

  const payload: VaultPayload = {
    prefix: form.fields.prefix,
    description: form.fields.description || null,
    tags: form.fields.tags.split(',')?.map((tag: string) => String(tag || '')
      .trim())?.filter((tag: string) => tag !== ''),
    name: vaultProvider.value,
    config: {
      ...config,
      ...ttlFields,
    },
  }

  // Remap the gateway-shaped payload to the AI Gateway request body at the boundary only.
  if (!isAiGateway.value) return payload
  const aiPayload = toAiGatewayVaultPayload(payload)
  if (labelState.value.labels) aiPayload.labels = labelState.value.labels
  return aiPayload
})

const payloadWithConfigStoreId = computed<Record<string, any>>(() => (
  {
    ...getPayload.value,
    config: {
      ...getPayload.value.config,
      config_store_id: configStoreId.value,
    },
  }
))

// Config stores only apply to the konnect provider flow (konnect / AI Gateway apps).
const configStoresUrl = computed<string>(() =>
  withAiGatewayId(`${props.config.apiBaseUrl}${endpoints.form[isAiGateway.value ? 'aiGateway' : 'konnect'].createConfigStore}`)
    .replace(/{controlPlaneId}/gi, (props.config as KonnectVaultFormConfig)?.controlPlaneId || '')
    .replace(/\/{workspace}/gi, props.config?.workspace ? `/${props.config.workspace}` : ''))

const createConfigStore = async (): Promise<string | undefined> => {
  const body = isAiGateway.value ? { name: form.fields.prefix } : undefined
  const response = await axiosInstance.post<KonnectConfigStore>(configStoresUrl.value, body)

  return response?.data.id
}

const createVaultWithConfigStore = async (): Promise<AxiosResponse> => {
  configStoreId.value = await createConfigStore()

  try {
    return await axiosInstance.post(submitUrl.value, payloadWithConfigStoreId.value)
  } catch (error) {
    // Do not leave an unused config store behind. In AI Gateway, its name would also block a retry.
    await axiosInstance.delete(`${configStoresUrl.value}/${configStoreId.value}`).catch(() => undefined)
    throw error
  }
}

const saveFormData = async (): Promise<void> => {
  try {
    form.isReadonly = true

    let response: AxiosResponse | undefined

    if (formType.value === 'create') {
      if (vaultProvider.value === VaultProviders.KONNECT) {
        response = await createVaultWithConfigStore()
      } else {
        response = await axiosInstance.post(submitUrl.value, getPayload.value)
      }
    } else if (formType.value === 'edit') {
      if (vaultProvider.value === VaultProviders.KONNECT && !configStoreId.value) {
        configStoreId.value = await createConfigStore()
        response = await axiosInstance.put(submitUrl.value, payloadWithConfigStoreId.value)
      } else {
        response = props.config?.app === 'konnect'
          ? await axiosInstance.put(submitUrl.value, payloadWithConfigStoreId.value)
          : await axiosInstance.patch(submitUrl.value, getPayload.value)
      }
    }

    // A successful AI Gateway response omits the write-only value. Do not
    // resubmit a previous rotation if the host keeps the form mounted.
    if (writeOnlyCredential.value) clearCredential(writeOnlyCredential.value)
    updateFormValues(response?.data)

    emit('update', response?.data)
  } catch (error: any) {
    form.errorMessage = getMessageFromError(error)
    emit('error', error as AxiosError)
  } finally {
    form.isReadonly = false
  }
}
</script>

<style lang="scss">
.appear-enter-active {
  transition: all 0.5s ease;
}

.appear-enter-from,
.appear-leave-to {
  opacity: 0;
  transform: translateX(30px);
}
</style>

<style lang="scss" scoped>
.kong-ui-entities-vault-form {
  width: 100%;

  .advanced-fields-collapse {
    margin-bottom: 24px;

    .wrapper {
      display: flex;
      gap: 24px;
      margin-bottom: 24px;

      .item-50 {
        width: 50%;
      }

      .item-100 {
        width: 100%;
      }
    }
  }

  .vault-form {
    &-textarea {
      width: 100%;
    }

    &-provider-cards-container {
      .provider-item {
        display: flex;
        flex-direction: row;
        gap: var(--kui-space-60, $kui-space-60);

        &-title-container {
          flex: 1;
        }

        &-title {
          display: block;
          font-weight: var(--kui-font-weight-bold, $kui-font-weight-bold);
        }

        &-description {
          display: block;
          font-size: var(--kui-font-size-20, $kui-font-size-20);
        }
      }

      button:not(:disabled) .provider-item {
        &-title {
          color: var(--kui-color-text-neutral-stronger, $kui-color-text-neutral-stronger);
        }

        &-description {
          color: var(--kui-color-text-neutral, $kui-color-text-neutral);
        }
      }

      :deep(.k-tooltip .popover-container) {
        padding: var(--kui-space-30, $kui-space-30) !important;
      }
    }

    &-config-fields-container {
      > *, .vault-form-config-auth-method-container > * {
        &:not(:first-child) {
          margin-top: var(--kui-space-80, $kui-space-80);
        }
      }
    }
  }
}
</style>
