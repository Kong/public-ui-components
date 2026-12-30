# public-ui-components

Monorepo for **open-source** Kong UI components and utilities.

[![Commitizen friendly](https://img.shields.io/badge/commitizen-friendly-brightgreen.svg)](http://commitizen.github.io/cz-cli/)

- [What goes here](#what-goes-here)
- [Creating a package](#creating-a-package)
- [Package Publishing](#package-publishing)
- [Development](#development)
  - [Requirements](#requirements)
  - [Setup](#setup)
  - [Dev Server](#dev-server)
  - [Stylelint](#stylelint)
  - [ESLint](#eslint)
  - [Type Checking](#type-checking)
  - [Testing](#testing)
  - [Preview sandbox build](#preview-sandbox-build)
  - [Build for production](#build-for-production)
  - [Committing Changes](#committing-changes)
  - [Agentic Reviewer](#agentic-reviewer)
  - [Generating type interface documentation](#generating-type-interface-documentation)
  - [Preview components](#preview-components)
  - [Running consuming application with local copy of the package](#running-consuming-application-with-local-copy-of-the-package)
- [Moving packages to the public/private repo](#moving-packages-to-the-publicprivate-repo)
- [Host App Troubleshooting](#host-app-troubleshooting)
  - [Analytics Packages are blocked by some ad-blockers](#analytics-packages-are-blocked-by-some-ad-blockers)

## What goes here

Here are some criteria to help figure out if your code belongs to this mono-repository. If all of the following are true, you are welcome to create a new package:

- Your code is open-source and/or at a minimum available to the public, and UI-related. If you are writing the code to be used privately at Kong, then [shared-ui-components](https://github.com/Kong/shared-ui-components) is the better choice.

## Creating a package

[View the guide on creating a new package within the monorepo here](./docs/creating-a-package.md)

## Package Publishing

[View the reference on how packages are versioned and published independently within the monorepo here](./docs/package-publishing.md)

## Development

All packages must be created utilizing the `pnpm run create-package` CLI. [See here for more details.](./docs/creating-a-package.md#required-use-the-provided-cli-to-scaffold-your-new-package)

Be sure to familiarize yourself with the [Component Requirements](./docs/creating-a-package.md#component-requirements), including style rules.

If you need to bump a version of a dependency for ALL consuming packages in this repo, use this command:

```sh
pnpm --recursive update {package-name}@{version}
```

**Note** that it will bump version of said dependency ONLY for those packages that have it as a `dependency` or `devDependency`, it won't add said dependency to package dependencies if it doesn't already have it.

### Requirements

- [NodeJS >= 18.x](https://nodejs.org/en/download/)
- [pnpm 8.x](https://pnpm.io/installation) ([_Why pnpm?_](./docs/why-pnpm.md)). We recommend installing via the command shown here, substituting `8.6.12` with the version listed in the [`package.json > volta.pnpm` field](https://github.com/Kong/public-ui-components/blob/main/package.json). For example, for version `8.6.12` you would use the command `curl -fsSL https://get.pnpm.io/install.sh | env PNPM_VERSION=8.8.0 sh -`

It is recommended to also _globally_ install [`lerna`](https://lerna.js.org/) with `pnpm` (though not absolutely required)

### Setup

To get started, install dependencies

```sh
pnpm install
```

Next, make sure all dependent packages (from the monorepo itself) are built and available

```sh
pnpm run build
```

You can also run `pnpm install-completion` to integrate `pnpm` autocompletion into your command line tools.

### Dev Server

Create .env.development.local with the required backend environment variables, run the dev server in your `packages/{workspace}/{package-name}/sandbox/` directory with hot-module reload

```sh
pnpm --filter "@kong-ui-public/{package-name}" run dev
```

### Stylelint

Stylelint package files

```sh
# Lint only
pnpm --filter "@kong-ui-public/{package-name}" run stylelint

# Lint and fix
pnpm --filter "@kong-ui-public/{package-name}" run stylelint:fix
```

### ESLint

Lint package files

```sh
# Lint only
pnpm --filter "@kong-ui-public/{package-name}" run lint

# Lint and fix
pnpm --filter "@kong-ui-public/{package-name}" run lint:fix
```

### Type Checking

Type check your package

```sh
pnpm --filter "@kong-ui-public/{package-name}" run typecheck
```

### Testing

Run Component or Unit tests.

#### File naming conventions

- Unit test files should be named `*.spec.ts` and will be run with Vitest
- Component test files should be named `*.browser.spec.ts` and will be run with [Vitest Browser Mode](#vitest-browser-mode-component-tests) in Chromium. New component tests should use this.
- Legacy component test files are named `*.cy.ts` and are run with the Cypress component test runner. They are being migrated to Vitest Browser Mode.

```sh
# Component tests (Vitest Browser Mode)
pnpm --filter "@kong-ui-public/{package-name}" run test:browser

# Component tests (Vitest Browser Mode, headed with UI)
pnpm --filter "@kong-ui-public/{package-name}" run test:browser:open

# Legacy component tests (Cypress)
pnpm --filter "@kong-ui-public/{package-name}" run test:component

# Legacy component tests (Cypress, with UI)
pnpm --filter "@kong-ui-public/{package-name}" run test:open

# Unit tests
pnpm --filter "@kong-ui-public/{package-name}" run test:unit

# Unit tests (with UI)
pnpm --filter "@kong-ui-public/{package-name}" run test:unit:open
```

#### Test Helpers

A global `getTestId` helper is available in all Vitest unit tests via `vitest.setup.ts`. It lets you find elements by `data-testid` without the verbose attribute selector:

```ts
// Before
wrapper.find('[data-testid="my-component"]')

// After
wrapper.getTestId('my-component')
```

The helper is added to both `VueWrapper` and `DOMWrapper` prototypes, so it also works on nested results:

```ts
wrapper.getTestId('parent').getTestId('child')
```

#### Vitest Browser Mode component tests

`*.browser.spec.ts` files run in headless Chromium through Vitest Browser Mode, with the package's own Vite config. They are excluded from the jsdom `test:unit` run. The shared config and helpers live in [`vitest/browser/`](./vitest/browser/).

To enable them in a package:

1. Add a `vitest.browser.config.ts` to the package:

    ```ts
    import { createBrowserTestConfig } from '../../../vitest/browser/config'
    import viteConfig from './vite.config'

    export default createBrowserTestConfig(viteConfig)
    ```

2. Add the scripts to the package's `package.json`:

    ```json
    "test:browser": "cross-env FORCE_COLOR=1 vitest run -c vitest.browser.config.ts",
    "test:browser:open": "cross-env FORCE_COLOR=1 VITEST_BROWSER_HEADLESS=false VITEST_BROWSER_UI=true vitest -c vitest.browser.config.ts"
    ```

3. Map `@test-utils/browser` in the package's `tsconfig.json`:

    ```json
    "paths": {
      "@test-utils/browser": ["../../../vitest/browser/index.ts"]
    }
    ```

Render components with `renderComponent` from `@test-utils/browser`. It installs the same globals as the Cypress `cy.mount` command (Kongponents, a stubbed router, an isolated swrv cache, no transitions), and fails the test if a component throws. Query elements with locators and assert with `expect.element()`, which retries until the assertion passes:

```ts
import { expect, it, vi } from 'vitest'
import { renderComponent } from '@test-utils/browser'
import MyComponent from './MyComponent.vue'

it('emits change', async () => {
  const onChange = vi.fn()
  const screen = await renderComponent(MyComponent, { props: { onChange } })

  await screen.getByTestId('my-toggle').click()
  await expect.element(screen.getByTestId('my-toggle')).toBeChecked()
  await expect.poll(() => onChange.mock.lastCall?.[0]).toBe(true)
})
```

Mock API requests with `mockRequest`, which replaces `cy.intercept`: it answers with a static or computed JSON response, or only records the requests with `passthrough: true`. Its `url` is matched like a Cypress URL glob. It uses an [MSW](https://mswjs.io/) service worker, and the mocks only last for the current test. It returns the requests it handled, so you can wait for them or check what was sent:

```ts
import { expect, it } from 'vitest'
import { mockRequest, renderComponent, waitForRequests } from '@test-utils/browser'

it('creates the entity', async () => {
  const requests = await mockRequest({ method: 'post', url: '/us/kong-api/v2/entities', body: { id: 'entity-1' } })
  const screen = await renderComponent(MyForm)

  await screen.getByTestId('name-input').fill('kai')
  await screen.getByTestId('submit').click()

  await waitForRequests(requests)
  expect(requests[0].body).toMatchObject({ name: 'kai' })
})
```

For anything else, use the MSW worker directly. Start it first, or the handlers never run: `await startNetwork()`, then `network.use(http.get(url, resolver))`.

To migrate a Cypress spec, follow [`vitest/browser/MIGRATING.md`](./vitest/browser/MIGRATING.md), and check the result with `node scripts/checkCypressMigration.mjs`.

Install Chromium once before the first run:

```sh
pnpm exec playwright install chromium
```

### Preview sandbox build

Build your `packages/{package-name}/sandbox/` directory for production and serve locally

```sh
pnpm --filter "@kong-ui-public/{package-name}" run build:sandbox

pnpm --filter "@kong-ui-public/{package-name}" run preview
```

### Build for production

```sh
pnpm --filter "@kong-ui-public/{package-name}" run build
```

### Committing Changes

This repo uses [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/). [Commitizen](https://github.com/commitizen/cz-cli) and [Commitlint](https://github.com/conventional-changelog/commitlint) are used to help build and enforce commit messages.

It is **highly recommended** to use the following command in order to create your commits:

```sh
pnpm commit
```

For more information on different components that compose our commit messages, please reference the [Package Publishing docs](./docs/package-publishing.md#conventional-commits)

#### Enforcing Commit Format

[Lefthook](https://github.com/evilmartians/lefthook) is used to manage Git Hooks within the repo.

- A `commit-msg` hook is automatically setup that enforces commit message stands with `commitlint`, see [`lefthook.yml`](./lefthook.yaml)
- A `pre-push` hook is used that runs `stylelint` and `eslint` before allowing you to push your changes to the repository

Additionally, CI will use `commitlint` to validate the commits associated with a PR in the `Lint and Validate` job.

### Agentic reviewer

[View the reference for the `/muthur` agentic reviewer](./docs/agentic-reviewer.md)

### Generating type interface documentation

**This only applies to TypeScript-only packages**

If your package generates **types**, then add a `build:docs` script to your `package.json` file similar to the one in [@kong-ui-public/analytics-utilities](https://github.com/Kong/public-ui-components/blob/main/packages/analytics/analytics-utilties/package.json#L12)

```json
"scripts": {
  ... other scripts
  "build:docs": "{your command for generating docs}"
}
```

Please run the `build:docs` command manually to generate the docs and then commit them to your PR.

### Preview components

You are working on the PR and changing component project. Let's say `@kong-ui-public/i18n`. You want to try to deploy consuming application (`khcp-ui` for example) that uses your changed code without merging your changes to main and publishing new version of `@kong-ui-public/i18n`. Here are the steps:

1. Look at your PR where your changes for `@kong-ui-public/i18n`. Every time PR is getting built, NPM  preview of package is getting deployed, and there is an updated PR comment created:

```text
Preview components from this PR in consuming application

In consuming application project install preview versions of shared packages generated by this PR:

// we are adding the version tagged on npm with your PR number
@kong-ui-public/i18n@pr-456

```

Install the preview version of the package in consuming application, let that PR be deployed, and see PR preview of consuming application utilizing `@kong-ui-public/i18n` code from your shared-ui-components PR branch.

_Never merge consuming application code that uses preview version of the package. PR versions will be deprecated and unpublished when your PR is closed._

### Running consuming application with local copy of the package

You are developing shared component (let's say `@kong-ui-public/freeform`) and you need to run consuming application with the current version of the code you have locally in your `public-ui-components/packages/{workspace}/freeform` branch. Here is how to do it:

1. in the folder `public-ui-components/packages/{workspace}/freeform` run

    ```sh
    pnpm link -g
    ```

2. make sure your package is getting build in watch mode, for this in the folder `public-ui-components/packages/{workspace}/freeform` run:

    ```sh
    pnpm build:package --watch
    ```

3. In the root folder of the host application/package run:

    ```sh
    pnpm link -g @kong-ui-public/freeform
    ```

4. Run your consuming application as usual and enjoy your freeform code changes visible in your local env immediately.

    ```sh
    yarn run dev
    ```

In some cases HMR (hot module reloading) is not working out of the box in this configuration, to force it you might need following changes in `vite.config.ts` of consuming application:

1. add `watch: ignored` into the `server` config:

    ```ts
    server: {
        watch: {
          ignored: ['!**/node_modules/@kong-ui-public/freeform/**']
        }
    }
    ```

2. add `optimizeDeps` into the root of the config:

    ```ts
    optimizeDeps: {
      exclude: ['@kong-ui-public/freeform']
    }
    ```

    _Please do not commit these changes_

    And finally, when you done working with local (linked copy) of your `public-ui-components` package, unlink it:

3. In the folder `public-ui-components/packages/{workspace}/freeform` run

    ```sh
    pnpm remove -g @kong-ui-public/freeform
    ```

4. In the root folder of the host application/package run:

    ```sh
    pnpm unlink -g @kong-ui-public/freeform
    pnpm install
    ```

## Moving packages to the public/private repo

Sometimes packages are initially created in [`Kong/shared-ui-components`](https://github.com/Kong/shared-ui-components) where they are **privately** published, but need to be moved into the **public** [`Kong/public-ui-components`](https://github.com/Kong/public-ui-components) OSS repository so that the source code and npm package can be consumed by anyone.

[View the docs on how to move packages between the private/public repositories here](./docs/moving-packages.md)

## Host App Troubleshooting

### Analytics Packages are blocked by some ad-blockers

Some ad blockers inadvertently block build files with the string `analytics` in the name. As a proactive measure, the `vite.config.ts` files in our packages utilize a `sanitizePackageName` utility that replaces instances of the string `analytics` with `vitals` in generated filenames and global variables.

If your host application _still_ has issues with ad blockers, you can try adding `build` rules to your host application's `vite.config.js` (or similar) to replace instances of the strings in components and packages:

```ts
// vite.config.ts
import { defineConfig } from 'vite'

// Replace any variation of string 'Analytics' in assets and chunks. Replacements are in order to preserve capitalization.
// The third replacement is a catch-all in case a string like `ANALYTICS` is present
const replaceAnalytics = (str: string) => str.replace(/Analytics/g, 'Vitals').replace(/analytics/gi, 'vitals')

export default defineConfig({
  // ...
  build: {
    rollupOptions: {
      output: {
        chunkFileNames: (chunkInfo) => {
          const name = replaceAnalytics(chunkInfo.name || '')

          return `${name}.[hash].js`
        },
        assetFileNames: (assetInfo) => {
          // Replace any instances of `analytics` in the external package name
          const filename = replaceAnalytics(assetInfo.name || '').split('.')[0]

          return `assets/${filename}.[hash].[ext]`
        },
      },
    },
  },
})
```
