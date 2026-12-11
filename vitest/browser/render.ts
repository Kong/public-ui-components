import Kongponents from '@kong/kongponents'
import '@kong/kongponents/dist/style.css'
import { provideSwrvCache } from 'swrv'
import { render } from 'vitest-browser-vue'
import type { App } from 'vue'
import type { Router } from 'vue-router'
import type { ComponentRenderOptions } from 'vitest-browser-vue'
// TODO: move this fixture here once the Cypress component tests are gone
import RouterLink from '../../cypress/fixtures/RouterLink.vue'
import { recordVueError } from './vue-errors'

export type RenderComponentOptions = ComponentRenderOptions<any, Record<string, any>> & {
  /** Install a real router. By default no router is installed and `<router-link>` is stubbed. */
  router?: Router
}

/**
 * Render a component in the browser with the same globals as the Cypress `cy.mount` command:
 * Kongponents, a stubbed `<router-link>` (or the given router), an isolated swrv cache, and no `<transition>`.
 *
 * Returns the `vitest-browser-vue` render result, whose locators (`getByTestId`, `getByRole`, ...)
 * retry until they match when used with `expect.element()`.
 */
export const renderComponent = <C>(component: C, options: RenderComponentOptions = {}) => {
  const { router, ...renderOptions } = options
  const global = renderOptions.global ?? {}
  const stubs = global.stubs ?? {}

  // The mount options are typed loosely, like the Cypress `cy.mount` command
  const mountOptions: ComponentRenderOptions<any, any> = {
    ...renderOptions,
    global: {
      ...global,
      stubs: Array.isArray(stubs) ? stubs : { transition: false, ...stubs },
      components: {
        ...(router ? {} : { RouterLink }),
        ...global.components,
      },
      plugins: [
        ...(global.plugins ?? []),
        {
          install(app: App) {
            if (router) {
              app.use(router)
            }
            app.use(Kongponents)
            // Give every rendered component its own swrv cache, so one test can't be served stale data left by another
            provideSwrvCache(app)
            app.config.errorHandler = (error, _instance, info) => {
              console.error(error)
              recordVueError(error, info)
            }
          },
        },
      ],
    },
  }

  return render(component, mountOptions)
}
