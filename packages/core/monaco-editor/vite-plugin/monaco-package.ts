import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import type { IFeatureDefinition } from 'monaco-editor/esm/metadata.js'

type ExportsMap = Record<string, unknown>

type MonacoPackageJson = {
  exports?: ExportsMap
}

export type MonacoMetadata = {
  features: IFeatureDefinition[]
  languages: IFeatureDefinition[]
}

export type MonacoPackage = {
  /** Metadata describing the features and languages shipped with the installed `monaco-editor` */
  metadata: MonacoMetadata
  /**
   * Turn a metadata entry such as `vs/editor/editor.api` into a module specifier that Vite can
   * resolve with the installed `monaco-editor`.
   */
  specifier: (entry: string) => string
}

/**
 * Build the specifier resolver for a `monaco-editor` package.
 *
 * The layout and `exports` of `monaco-editor` changed across versions:
 *
 * - <= 0.54 has no `exports`, and >= 0.55 has `"./*": "./*"`. Everything under the package
 *   is reachable, so `monaco-editor/esm/<entry>` works.
 * - >= 0.56 has `"./*": "./esm/vs/*.js"`. `monaco-editor/esm/<entry>` is rewritten to
 *   `esm/vs/esm/<entry>.js`, which does not exist, and `esm/metadata.js` can't be reached at all.
 *   The file has to be addressed by the subpath that the `exports` map points at it.
 *
 * Rather than hard-coding versions, the `exports` map of the installed package is inverted:
 * find the subpath that maps to `esm/<entry>`. If none does, fall back to the absolute file path,
 * which is never subject to `exports`.
 *
 * Exported for tests; use `loadMonacoPackage` in the plugin.
 */
export function createSpecifierResolver(
  root: string,
  exportsMap: ExportsMap | undefined,
  fileExists: (path: string) => boolean = existsSync,
): (entry: string) => string {
  // Package with no `exports`, or an `exports` that exposes every file as is
  const exposesEverything = !exportsMap || exportsMap['./*'] === './*'

  // `./<key prefix>*<key suffix>` -> `./<target prefix>*<target suffix>`, e.g. `./*` -> `./esm/vs/*.js`
  const patterns = Object.entries(exportsMap ?? {}).flatMap(([key, target]) => {
    if (typeof target !== 'string' || key.split('*').length !== 2 || target.split('*').length !== 2) {
      return []
    }
    const [keyPrefix, keySuffix] = key.split('*')
    const [targetPrefix, targetSuffix] = target.split('*')
    return [{ keyPrefix, keySuffix, targetPrefix, targetSuffix }]
  })

  return (entry) => {
    if (exposesEverything) {
      return `monaco-editor/esm/${entry}`
    }

    // Metadata entries omit the extension of JavaScript files, but keep it for others (e.g. css)
    const relativePath = fileExists(join(root, 'esm', `${entry}.js`)) ? `./esm/${entry}.js` : `./esm/${entry}`

    for (const { keyPrefix, keySuffix, targetPrefix, targetSuffix } of patterns) {
      if (
        relativePath.startsWith(targetPrefix)
        && relativePath.endsWith(targetSuffix)
        && relativePath.length >= targetPrefix.length + targetSuffix.length
      ) {
        const wildcard = relativePath.slice(targetPrefix.length, relativePath.length - targetSuffix.length)
        return `monaco-editor/${(keyPrefix + wildcard + keySuffix).replace(/^\.\//, '')}`
      }
    }

    // The path ends up inside a single-quoted import in generated code: backslashes (Windows) and
    // apostrophes (e.g. a home directory like `/Users/o'brien`) would otherwise be escapes or end the string
    return join(root, relativePath).replace(/\\/g, '/').replace(/'/g, "\\'")
  }
}

// Find the directory of the `monaco-editor` package that Node would resolve from here.
// `require.resolve('monaco-editor/package.json')` can't be used because newer versions don't export it.
function findMonacoRoot(): string {
  const require = createRequire(import.meta.url)
  for (const dir of require.resolve.paths('monaco-editor') ?? []) {
    const candidate = join(dir, 'monaco-editor')
    if (existsSync(join(candidate, 'package.json'))) {
      return realpathSync(candidate)
    }
  }
  throw new Error('[vite-plugin-monaco] Unable to find the `monaco-editor` package. Is it installed?')
}

export function loadMonacoPackage(): MonacoPackage {
  const root = findMonacoRoot()
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf-8')) as MonacoPackageJson

  // `esm/metadata.js` is a CommonJS file. Requiring it by absolute path bypasses `exports`.
  const metadata = createRequire(join(root, 'package.json'))(join(root, 'esm', 'metadata.js')) as MonacoMetadata

  return {
    metadata,
    specifier: createSpecifierResolver(root, pkg.exports),
  }
}
