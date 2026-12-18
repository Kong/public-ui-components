import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AxiosInstance } from 'axios'
import { isConfigStoreShared } from './config-stores'

const get = vi.fn()
const vaultsUrl = '/vaults'
const vault = (id: string, configStoreId?: string) => ({ id, config: { config_store_id: configStoreId } })

const isShared = (isAiGateway: boolean) => isConfigStoreShared({
  axiosInstance: { get } as unknown as AxiosInstance,
  vaultsUrl,
  isAiGateway,
  vaultId: 'vault-1',
  configStoreId: 'store-1',
})

describe('isConfigStoreShared', () => {
  beforeEach(() => {
    get.mockReset()
  })

  it('ignores the given vault and vaults that do not use the store', async () => {
    get.mockResolvedValue({ data: { data: [vault('vault-1', 'store-1'), vault('vault-2', 'store-2'), { id: 'vault-3' }] } })

    await expect(isShared(false)).resolves.toBe(false)
    expect(get).toHaveBeenCalledOnce()
  })

  it('follows the offset cursor of a control plane', async () => {
    get
      .mockResolvedValueOnce({ data: { data: [vault('vault-1', 'store-1')], offset: 'page-2' } })
      .mockResolvedValueOnce({ data: { data: [vault('vault-2', 'store-1')], offset: null } })

    await expect(isShared(false)).resolves.toBe(true)
    expect(get).toHaveBeenLastCalledWith(vaultsUrl, { params: { size: 1000, offset: 'page-2' } })
  })

  it('follows the page[after] cursor of an AI Gateway', async () => {
    get
      .mockResolvedValueOnce({
        data: {
          data: [vault('vault-1', 'store-1')],
          meta: { page: { next: '/v1/ai-gateways/1/vaults?page%5Bafter%5D=page-2&page%5Bsize%5D=1000' } },
        },
      })
      .mockResolvedValueOnce({ data: { data: [vault('vault-2', 'store-1')], meta: { page: { next: null } } } })

    await expect(isShared(true)).resolves.toBe(true)
    expect(get).toHaveBeenLastCalledWith(vaultsUrl, { params: { 'page[size]': 1000, 'page[after]': 'page-2' } })
  })
})
