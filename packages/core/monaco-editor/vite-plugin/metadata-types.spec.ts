import { describe, it, expect } from 'vitest'
import { loadMonacoPackage } from './monaco-package'
import { EDITOR_FEATURES, EDITOR_LANGUAGES } from './metadata-types'

describe('metadata types', () => {
  const { metadata } = loadMonacoPackage()

  it('lists every language shipped with the installed monaco-editor', () => {
    const missing = metadata.languages.map(({ label }) => label).filter((label) => !(EDITOR_LANGUAGES as readonly string[]).includes(label))
    expect(missing).toEqual([])
  })

  it('lists every feature shipped with the installed monaco-editor', () => {
    const missing = metadata.features.map(({ label }) => label).filter((label) => !(EDITOR_FEATURES as readonly string[]).includes(label))
    expect(missing).toEqual([])
  })
})
