#!/usr/bin/env node
/**
 * Builds the GitHub Actions matrix for the Vitest Browser Mode component tests (`*.browser.spec.ts`).
 *
 * Each package runs in its own jobs, after the build, next to the Cypress component test jobs.
 * A package with more spec files than the cap is split into several jobs, and this script picks
 * the files of each job itself rather than using `vitest --shard`, which splits by file path and
 * can put all the slow specs in one job. It balances the jobs by an estimate of each spec's run
 * time: its number of `await`s, which follows the run time closely enough (correlation 0.8 in
 * entities-plugins).
 *
 * A job is named after the package, plus its part when there are several.
 *
 * Usage: node scripts/browserTestMatrix.mjs <package-dir>... [--cap N]
 * Prints the matrix as JSON, or nothing for no package.
 */

import { readdirSync, readFileSync } from 'node:fs'
import { basename, join, relative } from 'node:path'

// Spec files per job. CI runners have 4 cores, so a job runs only a few spec files at a time and
// its run grows with its files: around 10 files of entities-plugins take about 30 s in CI. A job
// also takes at least as long as its slowest spec: split a much slower spec into several spec
// files rather than lowering this.
const DEFAULT_CAP = 10

const SKIP_DIRS = new Set(['node_modules', 'dist', '__template__'])

const args = process.argv.slice(2)
const packages = []
let cap = Number(process.env.BROWSER_TEST_MAX_SPECS ?? DEFAULT_CAP)
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--cap') {
    cap = Number(args[++i])
  } else {
    packages.push(args[i])
  }
}

if (!Number.isInteger(cap) || cap < 1) {
  process.stderr.write(`The cap must be a positive integer, got ${JSON.stringify(cap)}\n`)
  process.exit(1)
}

/** The spec files of a package, relative to it, with their estimated run time */
const findSpecs = (packageDir, dir = packageDir) => {
  const specs = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) {
        specs.push(...findSpecs(packageDir, path))
      }
    } else if (entry.name.endsWith('.browser.spec.ts')) {
      const weight = Math.max(1, readFileSync(path, 'utf8').split('await ').length - 1)
      specs.push({ file: relative(packageDir, path), weight })
    }
  }
  return specs
}

const matrix = []
for (const path of packages) {
  const specs = findSpecs(path)
  if (!specs.length) {
    continue
  }

  // Longest first, each into the lightest job that still has room. There are enough jobs for every
  // file, so one always has room.
  const parts = Array.from({ length: Math.ceil(specs.length / cap) }, () => ({ weight: 0, files: [] }))
  for (const spec of specs.sort((a, b) => b.weight - a.weight || a.file.localeCompare(b.file))) {
    const lightest = parts
      .filter((part) => part.files.length < cap)
      .reduce((min, part) => part.weight < min.weight ? part : min)
    lightest.weight += spec.weight
    lightest.files.push(spec.file)
  }

  parts.forEach((part, index) => {
    const name = parts.length > 1 ? `${basename(path)} ${index + 1}/${parts.length}` : basename(path)
    matrix.push({
      name,
      id: name.replace(/[^a-z0-9-]+/gi, '-'),
      path,
      files: part.files.sort().join(' '),
    })
  })
}

if (matrix.length) {
  process.stdout.write(JSON.stringify(matrix))
}
