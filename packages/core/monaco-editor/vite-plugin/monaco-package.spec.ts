import { describe, it, expect } from 'vitest'
import { createSpecifierResolver } from './monaco-package'

// `exports` as published by each generation of monaco-editor
const EXPORTS_0_55 = {
  '.': { types: './esm/vs/editor/editor.main.d.ts', import: './esm/vs/editor/editor.main.js', require: './min/vs/editor/editor.main.js' },
  './*': './*',
}
const EXPORTS_0_56_PLUS = {
  '.': { types: './esm/vs/index.d.ts', import: './esm/vs/index.js', require: './min/vs/index.js' },
  './*.js': './esm/vs/*.js',
  './*': './esm/vs/*.js',
}

const ROOT = '/fake/node_modules/monaco-editor'
// `join` returns backslashes on Windows, so compare with normalized separators
const existing = (...files: string[]) => (path: string) =>
  files.map((f) => `${ROOT}/${f}`).includes(path.replace(/\\/g, '/'))

describe('createSpecifierResolver', () => {
  describe('monaco-editor without `exports` (<= 0.54)', () => {
    const specifier = createSpecifierResolver(ROOT, undefined, () => true)

    it('addresses files under esm/ directly', () => {
      expect(specifier('vs/editor/editor.api')).toBe('monaco-editor/esm/vs/editor/editor.api')
      expect(specifier('vs/editor/editor.worker')).toBe('monaco-editor/esm/vs/editor/editor.worker')
    })
  })

  describe('monaco-editor with `"./*": "./*"` (0.55)', () => {
    const specifier = createSpecifierResolver(ROOT, EXPORTS_0_55, () => true)

    it('addresses files under esm/ directly', () => {
      expect(specifier('vs/editor/editor.api')).toBe('monaco-editor/esm/vs/editor/editor.api')
    })

    it('keeps non-JavaScript entries as they are', () => {
      expect(specifier('vs/base/browser/ui/codicons/codicon/codicon.css'))
        .toBe('monaco-editor/esm/vs/base/browser/ui/codicons/codicon/codicon.css')
    })
  })

  describe('monaco-editor that rewrites `./*` to `./esm/vs/*.js` (>= 0.56)', () => {
    const specifier = createSpecifierResolver(
      ROOT,
      EXPORTS_0_56_PLUS,
      existing('esm/vs/editor/editor.api.js', 'esm/vs/features/find/register.js'),
    )

    it('uses the subpath the `exports` map points at the file', () => {
      expect(specifier('vs/editor/editor.api')).toBe('monaco-editor/editor/editor.api.js')
      expect(specifier('vs/features/find/register')).toBe('monaco-editor/features/find/register.js')
    })

    it('never produces the `esm/` form that `exports` rewrites to a missing file', () => {
      expect(specifier('vs/editor/editor.api')).not.toContain('esm/')
    })

    it('falls back to the absolute path when no `exports` pattern reaches the file', () => {
      // outside of `esm/vs/`, e.g. a file living directly under `esm/`
      expect(specifier('metadata')).toBe(`${ROOT}/esm/metadata`)
    })

    it('escapes apostrophes in the fallback path so it stays valid inside a single-quoted import', () => {
      const quotedRoot = "/Users/o'brien/node_modules/monaco-editor"
      const quotedSpecifier = createSpecifierResolver(quotedRoot, EXPORTS_0_56_PLUS, () => false)
      expect(quotedSpecifier('vs/base/codicon.css')).toBe("/Users/o\\'brien/node_modules/monaco-editor/esm/vs/base/codicon.css")
    })

    it('uses forward slashes in the fallback path so it stays valid inside a quoted import on Windows', () => {
      const windowsRoot = 'C:\\project\\node_modules\\monaco-editor'
      const windowsSpecifier = createSpecifierResolver(windowsRoot, EXPORTS_0_56_PLUS, () => false)
      expect(windowsSpecifier('vs/base/codicon.css')).not.toContain('\\')
    })
  })

  it('ignores `exports` entries that are not single-wildcard string patterns', () => {
    const specifier = createSpecifierResolver(
      ROOT,
      { '.': './index.js', './a/*/b/*': './x/*/y/*.js', './conditional/*': { import: './esm/vs/*.js' } },
      () => true,
    )
    expect(specifier('vs/editor/editor.api')).toBe(`${ROOT}/esm/vs/editor/editor.api.js`)
  })
})
