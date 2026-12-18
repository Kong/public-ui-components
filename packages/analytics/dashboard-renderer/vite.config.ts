import sharedViteConfig, { sanitizePackageName } from '../../../vite.config.shared'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, mergeConfig } from 'vite'

// Package name MUST always match the kebab-case package name inside the component's package.json file and the name of your `/packages/{package-name}` directory
const packageName = 'dashboard-renderer'
const sanitizedPackageName = sanitizePackageName(packageName)

// Merge the shared Vite config with the local one defined below
const config = mergeConfig(sharedViteConfig, defineConfig({
  test: {
    setupFiles: ['swrv/testing'],
  },
  build: {
    lib: {
      // The kebab-case name of the exposed global variable. MUST be in the format `kong-ui-public-{package-name}`
      // Example: name: 'kong-ui-public-demo-component'
      name: `kong-ui-public-${sanitizedPackageName}`,
      entry: resolve(dirname(fileURLToPath(import.meta.url)), './src/index.ts'),
      fileName: (format) => `${sanitizedPackageName}.${format}.js`,
      cssFileName: 'style',
    },
    rollupOptions: {
      // Make sure to externalize deps that shouldn't be bundled into your library
      external: [
        '@kong-ui-public/analytics-chart',
        '@kong-ui-public/analytics-config-store',
        '@kong-ui-public/analytics-metric-provider',
        '@kong-ui-public/analytics-utilities',
        '@kong-ui-public/analytics-geo-map',
        'ag-grid-community',
        'ag-grid-vue3',
        /^echarts(\/|$)/,
        'vue-echarts',
        /^@kong\/markdown(\/|$)/,
        'swrv',
        '@zumer/snapdom',
        'jspdf',
      ],
      output: {
        // Provide global variables to use in the UMD build for externalized deps
        globals: {
          '@kong-ui-public/analytics-chart': 'kong-ui-public-analytics-chart',
          '@kong-ui-public/analytics-config-store': 'kong-ui-public-analytics-config-store',
          '@kong-ui-public/analytics-metric-provider': 'kong-ui-public-analytics-metric-provider',
          '@kong-ui-public/analytics-utilities': 'kong-ui-public-analytics-utilities',
          '@kong-ui-public/analytics-geo-map': 'kong-ui-public-analytics-geo-map',
          'ag-grid-community': 'agGridCommunity',
          'ag-grid-vue3': 'AgGridVue',
          'echarts/core': 'echarts',
          'echarts/charts': 'echarts',
          'echarts/components': 'echarts',
          'echarts/renderers': 'echarts',
          'vue-echarts': 'VueECharts',
          '@kong/markdown': 'KongMarkdown',
          swrv: 'swrv',
          '@zumer/snapdom': 'snapdom',
          jspdf: 'jspdf',
        },
      },
    },
  },
}))

// If we are trying to preview a build of the local `package/dashboard-renderer/sandbox` directory,
// unset the lib, rollupOptions.external and rollupOptions.output.globals properties
if (process.env.USE_SANDBOX) {
  config.build.lib = undefined
  config.build.rollupOptions.external = undefined
  config.build.rollupOptions.output.global = undefined
}

export default config
