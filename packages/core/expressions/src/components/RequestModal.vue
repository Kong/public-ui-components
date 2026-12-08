<template>
  <KModal
    action-button-text="Add"
    text-align="left"
    :title="i18n.t('requestModal.title')"
    :visible="props.visible"
    @cancel="emit('dismiss', false)"
    @proceed="handleProceed"
  >
    <KInput
      v-model="url"
      class="url-input"
      data-testid="url-input"
      :error="urlHasError"
      :error-message="urlErrorMessage"
      :help="i18n.t('requestModal.help', { protocols: Array.from(supportedProtocols.values()).join(i18n.t('comma')) } )"
      label="URL"
      placeholder="URL"
    />

    <div class="request-form">
      <KSelect
        v-if="showMethod"
        v-model="method"
        data-testid="request-method"
        :items="methodItems"
        :label="i18n.t('request.Method')"
        :placeholder="i18n.t('requestModal.methodInputPlaceholder')"
        required
      />

      <div
        v-if="showHeaders"
        class="request-headers"
        data-testid="request-headers"
      >
        <KLabel>{{ i18n.t('request.Headers') }}</KLabel>

        <div
          v-for="name in headerNames"
          :key="name"
          class="header-row"
          :data-testid="`header-row-${name}`"
        >
          <span
            class="header-name"
            :title="name"
          >{{ name }}</span>
          <KInput
            v-model="headers[name]"
            class="header-value"
            :data-testid="`header-value-${name}`"
            :help="i18n.t('requestModal.headerValueHint')"
            :placeholder="i18n.t('requestModal.headerValueInputPlaceholder')"
          />
          <KButton
            appearance="tertiary"
            :aria-label="i18n.t('requestModal.removeHeader', { name })"
            :data-testid="`header-remove-${name}`"
            icon
            @click="removeHeader(name)"
          >
            <TrashIcon />
          </KButton>
        </div>

        <div class="header-add">
          <KInput
            v-model="newHeaderName"
            class="header-name-input"
            data-testid="header-name-input"
            :help="i18n.t('requestModal.headerHint')"
            :placeholder="i18n.t('requestModal.headersInputPlaceholder')"
            @keydown.enter.prevent="addHeader"
          />
          <KButton
            appearance="secondary"
            data-testid="header-add-button"
            :disabled="!newHeaderName.trim()"
            @click="addHeader"
          >
            {{ i18n.t('requestModal.addHeader') }}
          </KButton>
        </div>
      </div>

      <KInput
        v-if="showSni"
        v-model="sni"
        data-testid="request-sni"
        :label="i18n.t('request.SNI')"
        :placeholder="i18n.t('requestModal.sniPlaceholder')"
      />
    </div>

    <KAlert
      v-if="errorMessage"
      appearance="danger"
      data-testid="request-modal-error"
      :message="errorMessage"
    />
  </KModal>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { TrashIcon } from '@kong/icons'
import { HTTP_PROTOCOLS, SUPPORTED_PROTOCOLS, SECURED_PROTOCOLS, type Request } from '../definitions'
import { transformCheckRequest } from '../utils'
import composables from '../composables'

const { i18n } = composables.useI18n()

const HTTP_METHODS = ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS']
const methodItems = HTTP_METHODS.map((value) => ({ label: value, value }))

const supportedProtocols = new Set(['http', 'https', 'grpc', 'grpcs', 'ws', 'wss'])

const props = defineProps<{
  visible: boolean
}>()

const emit = defineEmits<{
  dismiss: [completed: boolean]
  addRequest: [request: Request]
}>()

const url = ref('')
const errorMessage = ref<string | undefined>(undefined)

/** Parsed from the URL input. */
const location = reactive<Partial<Pick<Request, 'protocol' | 'host' | 'port' | 'path'>>>({})

const method = ref<string>('GET')
/**
 * Header name -> raw value; comma separated values are split by `transformCheckRequest`.
 * Prototype-less, so names like `constructor` or `__proto__` are stored as plain keys.
 */
const headers = reactive<Record<string, string>>(Object.create(null))
const newHeaderName = ref('')
const sni = ref('')

const showMethod = computed(() => location.protocol !== undefined && HTTP_PROTOCOLS.has(location.protocol))
const showHeaders = computed(() => location.protocol !== undefined && SUPPORTED_PROTOCOLS.has(location.protocol))
const showSni = computed(() => location.protocol !== undefined && SECURED_PROTOCOLS.has(location.protocol))

const headerNames = computed(() => Object.keys(headers))

const urlHasError = ref<boolean>(false)
const urlErrorMessage = ref<string | undefined>(undefined)

const addHeader = () => {
  const name = newHeaderName.value.trim()
  if (!name) {
    return
  }

  if (!Object.hasOwn(headers, name)) {
    headers[name] = ''
  }
  newHeaderName.value = ''
}

const removeHeader = (name: string) => {
  delete headers[name]
}

const handleProceed = () => {
  try {
    // Fields that do not apply to the current protocol are left out of the request
    const request: Partial<Request> = {
      ...location,
      method: showMethod.value ? method.value : undefined,
      headers: showHeaders.value ? { ...headers } : undefined,
      sni: showSni.value && sni.value ? sni.value : undefined,
    }

    const err = transformCheckRequest(request)
    if (err !== undefined) {
      throw new Error(i18n.t('requestModal.invalidRequest', { err }))
    }

    emit('addRequest', request as Request)
    emit('dismiss', true)

  } catch (err: unknown) {
    errorMessage.value = (err as Error).message
  }
}

watch(url, (url) => {
  try {
    let u = new URL(url)
    const protocol = u.protocol.replace(/:$/g, '')
    if (!supportedProtocols.has(protocol)) {
      throw new Error(i18n.t('requestModal.unsupportedProtocol', { protocols: Array.from(supportedProtocols.values()).join(i18n.t('comma')) }))
    }

    // Handle URLs with grpc-protocol family specially
    if (['grpc', 'grpcs'].includes(protocol)) {
      u = new URL(`http:${u.pathname}`)
    }

    location.protocol = protocol
    location.host = u.hostname
    location.port = u.port ? Number.parseInt(u.port) : ['https', 'grpcs', 'wss'].includes(protocol) ? 443 : 80
    location.path = u.pathname

    urlHasError.value = false
    urlErrorMessage.value = undefined

  } catch (e: any) {
    location.protocol = undefined
    location.host = undefined
    location.port = undefined
    location.path = undefined

    urlErrorMessage.value = e.message
    urlHasError.value = true
  }
})
</script>

<style scoped lang="scss">
.url-input {
  margin-bottom: var(--kui-space-90, $kui-space-90);
  width: 100%;
}

.request-form {
  display: flex;
  flex-direction: column;
  gap: var(--kui-space-70, $kui-space-70);
  margin-bottom: var(--kui-space-70, $kui-space-70);
}

.request-headers {
  display: flex;
  flex-direction: column;
  gap: var(--kui-space-40, $kui-space-40);

  :deep(.k-label) {
    margin-bottom: 0;
  }
}

.header-row,
.header-add {
  align-items: flex-start;
  display: flex;
  gap: var(--kui-space-40, $kui-space-40);
}

.header-name {
  flex: 0 0 30%;
  font-weight: var(--kui-font-weight-semibold, $kui-font-weight-semibold);
  line-height: var(--kui-line-height-60, $kui-line-height-60);
  overflow: hidden;
  padding-top: var(--kui-space-20, $kui-space-20);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.header-value,
.header-name-input {
  flex: 1;
}
</style>
