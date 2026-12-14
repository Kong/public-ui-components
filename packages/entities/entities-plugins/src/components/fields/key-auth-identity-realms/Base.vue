<template>
  <KMultiselect
    :items="realmItems"
    :loading="isLoadingRealms"
    :model-value="selectedRealms"
    @update:model-value="onRealmsUpdate"
  />
</template>

<script lang="ts" setup>
import { computed, inject, onMounted, ref, watch } from 'vue'
import { useAxios } from '@kong-ui-public/entities-shared'
import { FORMS_CONFIG } from '../../free-form/const'
import composables from '../../../composables'

import type { MultiselectItem } from '@kong/kongponents'
import type { KongManagerBaseFormConfig, KonnectBaseFormConfig } from '@kong-ui-public/entities-shared'
import type { AxiosResponse } from 'axios'
import type { IdentityRealmItem } from './types'

type KonnectRealmItem = { id: string, name: string }
type KonnectRealmResponse = { data: KonnectRealmItem[], meta: { next: string | null } }

defineOptions({ name: 'KeyAuthIdentityRealmsBase' })

const props = defineProps<{
  realms?: MultiselectItem[]
}>()

const model = defineModel<IdentityRealmItem[]>({
  default: () => [{ scope: 'cp', id: null, region: null }],
})

const { i18n } = composables.useI18n()
const { t } = i18n

const kCurrentCPSelectItem = {
  value: 'current-cp',
  label: t('custom_field.key_auth_identity_realms.cp_label'),
  group: t('custom_field.key_auth_identity_realms.cp_group_label'),
} as const

const formConfig = inject<KonnectBaseFormConfig | KongManagerBaseFormConfig | undefined>(FORMS_CONFIG)
const { axiosInstance } = useAxios(formConfig?.axiosRequestConfig)

// workaround for data planes that still reject `region: null` for realm-scoped identity realms.
// `activeRegion` is the host app's own current region (e.g. from the Konnect App Shell), so
// there is nothing to infer here; omitted entirely when the host app hasn't provided one.
const resolveRegion = () => {
  if (formConfig?.app === 'konnect') {
    const activeRegion = (formConfig as KonnectBaseFormConfig).activeRegion
    if (activeRegion) {
      return { region: activeRegion }
    }
  }
  return {}
}

const isLoadingRealms = ref<boolean>(true)
const realmItems = ref<MultiselectItem[]>([kCurrentCPSelectItem])

const fetchRealms = async (): Promise<void> => {
  if (formConfig?.app !== 'konnect') {
    return
  }

  try {
    isLoadingRealms.value = true
    let nextUrl: string | null = `${formConfig?.apiBaseUrl}/v1/realms`
    const items: MultiselectItem[] = []

    do {
      const resp: AxiosResponse<KonnectRealmResponse> = await axiosInstance.get(nextUrl)
      if (resp && resp.data && resp.data.data) {
        items.push(...resp.data.data.map((realm) => ({
          value: realm.id,
          label: realm.name,
          group: t('custom_field.key_auth_identity_realms.realm_group_label'),
        })))
      }
      nextUrl = resp.data.meta.next ? `${formConfig?.apiBaseUrl}${resp.data.meta.next}` : null
    } while (nextUrl)

    realmItems.value = [kCurrentCPSelectItem, ...items]
  } catch (e) {
    console.error('Failed to fetch Konnect realms', e)
  } finally {
    isLoadingRealms.value = false
  }
}

const selectedRealms = computed(() => model.value.map((realm) => realm.id || 'current-cp'))

const onRealmsUpdate = (currentSelected: string[]) => {

  const nextCPSlice = currentSelected.includes('current-cp')
    ? [{ scope: 'cp', id: null, region: null } as const] : []

  const prevKonnectRealmSelection = model.value
    .filter(({ scope }) => scope !== 'cp')
    .map(({ id }) => id!)

  const currentKonnectRealmSelection = currentSelected.filter(id => id !== 'current-cp')

  const konnectRealmHasChange = prevKonnectRealmSelection.length !== currentKonnectRealmSelection.length
    || prevKonnectRealmSelection.some((id) => !currentKonnectRealmSelection.includes(id))

  const nextKonnectRealmId = konnectRealmHasChange
    ? currentKonnectRealmSelection.filter((realmId) => !prevKonnectRealmSelection.includes(realmId))
    : currentKonnectRealmSelection

  const nextKonnectRealms = nextKonnectRealmId.map((id) => ({ ...resolveRegion(), scope: 'realm', id } as const))

  model.value = [
    ...nextCPSlice,
    ...nextKonnectRealms,
  ]
}

onMounted(() => {
  if (props.realms === undefined) {
    fetchRealms()
  }
})

watch(() => props.realms, (realms) => {
  if (realms) {
    realmItems.value = [kCurrentCPSelectItem, ...realms.map(item => ({
      ...item,
      group: t('custom_field.key_auth_identity_realms.realm_group_label'),
    }))]
    isLoadingRealms.value = false
  }
}, { immediate: true })
</script>
