import { describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import FlowPanels from './FlowPanels.vue'
import { goldenFixtures } from '../test-utils/fixtures'
import { mountWithStore } from '../test-utils/mount'

describe('<FlowPanels />', () => {
  it('renders every node of an existing config in preview mode', async () => {
    const { pluginData } = goldenFixtures.find(({ id }) => id === 'conditionally-store-cached-items')!

    await page.viewport(1280, 800)
    const { screen } = await mountWithStore(FlowPanels, { pluginData, props: { mode: 'preview' } })

    for (const { name } of pluginData.config!.nodes!) {
      await expect.element(screen.getByCss('.vue-flow__node').filter({ hasText: name }).first()).toBeInTheDocument()
    }
  })
})
