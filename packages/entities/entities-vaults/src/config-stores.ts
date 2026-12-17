import type { AxiosInstance } from 'axios'

const VAULTS_PAGE_SIZE = 1000

interface ConfigStoreUsageParams {
  axiosInstance: AxiosInstance
  vaultsUrl: string
  /** AI Gateway pages with a `page[after]` cursor, Konnect control planes with an `offset` cursor */
  isAiGateway: boolean
  vaultId: string
  configStoreId: string
}

/** Checks if any vault other than the given one uses the config store */
export const isConfigStoreShared = async ({
  axiosInstance,
  vaultsUrl,
  isAiGateway,
  vaultId,
  configStoreId,
}: ConfigStoreUsageParams): Promise<boolean> => {
  let cursor: string | undefined

  do {
    const { data: page } = await axiosInstance.get(vaultsUrl, {
      params: isAiGateway
        ? { 'page[size]': VAULTS_PAGE_SIZE, 'page[after]': cursor }
        : { size: VAULTS_PAGE_SIZE, offset: cursor },
    })

    const isShared = page.data.some((vault: { id: string, config?: { config_store_id?: string } }) =>
      vault.id !== vaultId && vault.config?.config_store_id === configStoreId)
    if (isShared) {
      return true
    }

    cursor = isAiGateway ? getPageAfter(page.meta?.page?.next) : page.offset
  } while (cursor)

  return false
}

const getPageAfter = (nextUrl?: string | null): string | undefined =>
  nextUrl ? new URL(nextUrl, window.location.origin).searchParams.get('page[after]') || undefined : undefined
