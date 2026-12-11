/// <reference types="vitest/config" />
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { playwright } from '@vitest/browser-playwright'
import { msw } from 'msw/vite'
import { mergeConfig } from 'vite'
import type { PluginOption, UserConfig } from 'vite'

const browserDir = path.dirname(fileURLToPath(import.meta.url))

/**
 * Component specs that run in Vitest Browser Mode. Every other `*.spec.ts` keeps running in jsdom.
 * Keep it in sync with the jsdom exclude in `vite.config.shared.ts` and the package scan in CI.
 */
export const BROWSER_SPEC_PATTERN = '**/*.browser.spec.ts'

// Plugins that only make sense for the dev server. Vue DevTools also registers a global devtools hook
// that @vue/test-utils wraps on every mount, which double-records `emitted()` events.
const excludedPluginNames = new Set([
  'vite-plugin-inspect',
  'vite-plugin-vue-inspector',
  'vite-plugin-vue-inspector:post',
  'vite-plugin-vue-devtools',
])

/**
 * Errors that don't mean a test is broken:
 * - Chromium reports `ResizeObserver loop ...` when a ResizeObserver callback changes layout.
 *   Cypress specs ignored it one by one with `cy.on('uncaught:exception', ...)`.
 * - Monaco rejects pending work with a `Canceled` error when an editor is disposed, e.g. at unmount.
 */
const isHarmlessError = (error: { name?: string, message?: string }): boolean =>
  /ResizeObserver loop/.test(error.message ?? '') || (error.name === 'Canceled' && error.message === 'Canceled')

const filterPlugins = (plugins: PluginOption[] = []): PluginOption[] => plugins
  .flat(Infinity as 1)
  .filter((plugin) => {
    if (!plugin || typeof plugin !== 'object' || !('name' in plugin)) {
      return !!plugin
    }
    return !excludedPluginNames.has(plugin.name)
  })

/**
 * Build the Vitest Browser Mode config of a package from the package's own Vite config,
 * so the specs get the same aliases and plugins as the package build.
 *
 * Usage, in `<package>/vitest.browser.config.ts`:
 *
 * ```ts
 * import { createBrowserTestConfig } from '../../../vitest/browser/config'
 * import viteConfig from './vite.config'
 *
 * export default createBrowserTestConfig(viteConfig)
 * ```
 */
export const createBrowserTestConfig = (packageViteConfig: UserConfig, overrides: UserConfig = {}): UserConfig => {
  const viteConfig: UserConfig = { ...packageViteConfig, plugins: filterPlugins(packageViteConfig.plugins) }
  // The jsdom `test` options, the library `build` options and the dev server proxies don't apply here
  delete viteConfig.test
  delete viteConfig.build
  delete viteConfig.server

  const browserConfig = mergeConfig(viteConfig, {
    plugins: [
      // Serves the MSW service worker script used by `network.ts`
      msw({ mode: 'worker-only' }),
    ],
    define: {
      // Same as the Cypress component test config
      'process.env.VSCODE_TEXTMATE_DEBUG': false,
    },
    resolve: {
      alias: {
        '@test-utils/browser': path.resolve(browserDir, 'index.ts'),
      },
    },
    test: {
      include: [BROWSER_SPEC_PATTERN],
      exclude: ['**/node_modules/**', '**/dist/**', '**/__template__/**'],
      setupFiles: [path.resolve(browserDir, 'setup.ts')],
      onUnhandledError: (error) => isHarmlessError(error) ? false : undefined,
      // How long `expect.element()` and `expect.poll()` retry: the Cypress `defaultCommandTimeout`.
      // Vitest's 1 s default is too short when many spec files run at the same time.
      expect: { poll: { timeout: 4000 } },
      // Keep failure screenshots and attachments out of `src/`, in an already ignored folder
      attachmentsDir: 'node_modules/.vitest/attachments',
      browser: {
        screenshotDirectory: 'node_modules/.vitest/screenshots',
        enabled: true,
        provider: playwright(),
        headless: process.env.VITEST_BROWSER_HEADLESS !== 'false',
        ui: process.env.VITEST_BROWSER_UI === 'true',
        // Same as the Cypress component test default, so migrated specs see the same layout
        viewport: { width: 500, height: 500 },
        instances: [{ browser: 'chromium' }],
      },
    },
  } satisfies UserConfig)

  return mergeConfig(browserConfig, overrides)
}
