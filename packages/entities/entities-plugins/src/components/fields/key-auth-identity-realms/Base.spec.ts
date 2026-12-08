import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent } from 'vue'
import { FORMS_CONFIG } from '../../free-form/const'
import Base from './Base.vue'

import type { KonnectBaseFormConfig, KongManagerBaseFormConfig } from '@kong-ui-public/entities-shared'
import type { IdentityRealmItem } from './types'

const REALM_ID = '11111111-1111-1111-1111-111111111111'

const KMultiselectStub = defineComponent({
  name: 'KMultiselect',
  props: {
    items: { type: Array, default: () => [] },
    loading: { type: Boolean, default: false },
    modelValue: { type: Array, default: () => [] },
  },
  emits: ['update:model-value'],
  template: '<div data-testid="k-multiselect" />',
})

const mountBase = (formConfig: Partial<KonnectBaseFormConfig | KongManagerBaseFormConfig>) => {
  return mount(Base, {
    props: {
      // A single pre-fetched realm option; passing a defined array skips the
      // component's own `/v1/realms` fetch so the test doesn't need to mock axios.
      realms: [{ value: REALM_ID, label: 'Realm One' }],
    },
    global: {
      provide: { [FORMS_CONFIG]: formConfig },
      stubs: { KMultiselect: KMultiselectStub },
    },
  })
}

// Selects `REALM_ID` in the stubbed multiselect and returns the realm entry
// `resolveRegion()` produced for it.
const selectRealm = async (wrapper: ReturnType<typeof mountBase>) => {
  wrapper.findComponent(KMultiselectStub).vm.$emit('update:model-value', [REALM_ID])
  await wrapper.vm.$nextTick()

  const emitted = wrapper.emitted('update:modelValue')
  const realms = emitted?.at(-1)?.[0] as IdentityRealmItem[]
  return realms.find((realm) => realm.scope === 'realm')
}

describe('KeyAuthIdentityRealmsBase region', () => {
  it('uses formConfig.activeRegion as the realm region', async () => {
    const wrapper = mountBase({
      app: 'konnect',
      apiBaseUrl: 'https://uk.api.konghq.tech',
      activeRegion: 'uk',
    })

    expect(await selectRealm(wrapper)).toMatchObject({ scope: 'realm', id: REALM_ID, region: 'uk' })
  })

  it('omits region when the host app does not provide activeRegion', async () => {
    const wrapper = mountBase({
      app: 'konnect',
      apiBaseUrl: 'https://sg.api.konghq.com',
    })

    const realm = await selectRealm(wrapper)
    expect(realm).toEqual({ scope: 'realm', id: REALM_ID })
    expect(realm).not.toHaveProperty('region')
  })

  it('does not set a region outside of Konnect (e.g. Kong Manager)', async () => {
    const wrapper = mountBase({
      app: 'kongManager',
      apiBaseUrl: 'https://us.api.konghq.com',
      workspace: 'default',
    })

    const realm = await selectRealm(wrapper)
    expect(realm).toEqual({ scope: 'realm', id: REALM_ID })
    expect(realm).not.toHaveProperty('region')
  })
})
