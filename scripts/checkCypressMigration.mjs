#!/usr/bin/env node
/**
 * Checks that Cypress component specs migrated to Vitest Browser Mode kept their tests.
 *
 * For every `*.cy.ts` deleted since the base ref, the `*.browser.spec.ts` with the same
 * directory and file stem must have been added. A big spec may be split into parts named
 * `<stem>.<part>.browser.spec.ts` in the same directory: they are checked together. For each pair,
 * it compares:
 *
 *   - test titles: every `it('...')` title of the Cypress spec must still exist (error)
 *   - test count: the number of `it(` calls must not drop (error)
 *   - focus/skip: no `.only`, `.skip` or `.todo` in the new spec, and no `cy.` left (error)
 *   - assertion count: `.should('...')` / `.and('...')` / `expect(` against `expect(` / `expect.element(` /
 *     `expect.poll(` (warning when it drops: explain it in the PR, or restore the assertions)
 *
 * A `*.cy.ts` whose whole directory is gone at HEAD is not checked, as it was likely removed with
 * the code it tested. The script can't tell that from a directory moved elsewhere, so it is a
 * warning: say in the PR where those tests went.
 *
 * Usage: node scripts/checkCypressMigration.mjs [--base <ref>]   (default base: origin/main)
 * Exits with 1 when there's an error.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'

const args = process.argv.slice(2)
const baseIndex = args.indexOf('--base')
const base = baseIndex >= 0 ? args[baseIndex + 1] : 'origin/main'

const git = (...gitArgs) => execFileSync('git', gitArgs, { encoding: 'utf8' })

const mergeBase = git('merge-base', base, 'HEAD').trim()
const changes = git('diff', '--name-status', '--no-renames', mergeBase, '--', '*.cy.ts', '*.browser.spec.ts')
  .split('\n')
  .filter(Boolean)
  .map((line) => line.split('\t'))

const deletedCy = changes.filter(([status, path]) => status === 'D' && path.endsWith('.cy.ts')).map(([, path]) => path)

const countMatches = (source, regExp) => (source.match(regExp) ?? []).length

// The first string argument of each `it(` / `it.each(...)(` call
const testTitles = (source) => {
  const titles = []
  const regExp = /\bit(?:\.each\s*\([\s\S]*?\)\s*)?\(\s*(['"`])((?:\\.|(?!\1)[\s\S])*?)\1/g
  for (const match of source.matchAll(regExp)) {
    titles.push(match[2].replace(/\s+/g, ' ').trim())
  }
  return titles
}

const testCount = (source) => countMatches(source, /\bit(?:\.each\s*\([\s\S]*?\))?\s*\(/g)
// `.should(callback)` only wraps the `expect` calls inside it, so only chainer strings count
const cypressAssertions = (source) => countMatches(source, /\.(?:should|and)\(\s*['"`]|\bexpect\(/g)
const vitestAssertions = (source) => countMatches(source, /\bexpect(?:\.element|\.poll)?\(/g)

let errors = 0
let warnings = 0
const rows = []
const removed = []

// `<stem>.browser.spec.ts`, or its parts `<stem>.<part>.browser.spec.ts`, next to `<stem>.cy.ts`
const migratedSpecs = (cyPath) => {
  const dir = dirname(cyPath)
  const stem = basename(cyPath, '.cy.ts')
  if (!existsSync(dir)) {
    return []
  }
  return readdirSync(dir)
    .filter((name) => name === `${stem}.browser.spec.ts` || (name.startsWith(`${stem}.`) && name.endsWith('.browser.spec.ts')))
    .sort()
    .map((name) => join(dir, name))
}

// No file left in the spec's directory at HEAD
const isDirectoryRemoved = (cyPath) => !git('ls-tree', '--name-only', 'HEAD', '--', `${dirname(cyPath)}/`).trim()

for (const cyPath of deletedCy) {
  if (isDirectoryRemoved(cyPath)) {
    removed.push(cyPath)
    warnings++
    continue
  }

  const specPaths = migratedSpecs(cyPath)
  const specPath = specPaths.length > 1
    ? join(dirname(cyPath), `${basename(cyPath, '.cy.ts')}.*.browser.spec.ts`)
    : specPaths[0] ?? cyPath.replace(/\.cy\.ts$/, '.browser.spec.ts')
  if (!specPaths.length) {
    console.error(`✖ ${cyPath} was deleted, but ${specPath} does not exist`)
    errors++
    continue
  }

  const before = git('show', `${mergeBase}:${cyPath}`)
  const after = specPaths.map((path) => readFileSync(path, 'utf8')).join('\n')
  const problems = []

  const afterTitles = new Set(testTitles(after))
  const missingTitles = testTitles(before).filter((title) => !afterTitles.has(title))
  if (missingTitles.length) {
    problems.push(`error: missing test titles:\n${missingTitles.map((title) => `      - ${title}`).join('\n')}`)
  }

  const [testsBefore, testsAfter] = [testCount(before), testCount(after)]
  if (testsAfter < testsBefore) {
    problems.push(`error: ${testsBefore} tests before, ${testsAfter} after`)
  }

  for (const [label, regExp] of [['.only', /\b(?:it|describe|test)\.only\b/], ['.skip', /\b(?:it|describe|test)\.skip\b/], ['.todo', /\b(?:it|describe|test)\.todo\b/], ['cy.', /\bcy\./]]) {
    if (regExp.test(after)) {
      problems.push(`error: contains \`${label}\``)
    }
  }

  const [assertionsBefore, assertionsAfter] = [cypressAssertions(before), vitestAssertions(after)]
  const assertionNote = assertionsAfter < assertionsBefore ? ' ⚠' : ''
  if (assertionNote) {
    problems.push(`warning: ${assertionsBefore} assertions before, ${assertionsAfter} after`)
  }

  errors += problems.filter((problem) => problem.startsWith('error')).length
  warnings += problems.filter((problem) => problem.startsWith('warning')).length
  rows.push({ specPath, testsBefore, testsAfter, assertionsBefore, assertionsAfter, assertionNote, problems })
}

for (const row of rows) {
  const mark = row.problems.some((problem) => problem.startsWith('error')) ? '✖' : row.problems.length ? '⚠' : '✔'
  console.log(`${mark} ${row.specPath}  tests ${row.testsBefore} → ${row.testsAfter}  assertions ${row.assertionsBefore} → ${row.assertionsAfter}${row.assertionNote}`)
  for (const problem of row.problems) {
    console.log(`    ${problem}`)
  }
}

for (const cyPath of removed) {
  console.log(`⚠ ${cyPath}  removed with its directory, not checked`)
}

console.log(`\n${rows.length} migrated spec(s), ${removed.length} removed, ${errors} error(s), ${warnings} warning(s) (base ${base} @ ${mergeBase.slice(0, 9)})`)
process.exit(errors ? 1 : 0)
