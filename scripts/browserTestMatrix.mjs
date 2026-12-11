#!/usr/bin/env node
/**
 * Builds the GitHub Actions matrix for the Vitest Browser Mode component tests (`*.browser.spec.ts`).
 *
 * Each package runs in its own jobs, after the build, next to the Cypress component test jobs.
 * A package with more spec files than the budget is split into Vitest shards (`--shard=i/n`),
 * so a big package doesn't set the floor for the whole pipeline. A job is named after the package,
 * plus the shard when there are several.
 *
 * Usage: node scripts/browserTestMatrix.mjs <package-dir>... [--cap N]
 * Prints the matrix as JSON, or nothing for no package.
 */

import { readdirSync } from 'node:fs'
import { basename, join } from 'node:path'

// Spec files per job. CI runners have 4 cores, so a job runs only a few spec files at a time and
// its run grows with the number of files: around 14 files take 35-40 s in CI. Vitest shards by
// file, so a job also takes at least as long as its slowest spec: split a much slower spec into
// parts (see vitest/browser/MIGRATING.md) rather than lowering this.
const DEFAULT_CAP = 14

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

const countSpecs = (dir) => {
  let count = 0
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) {
        count += countSpecs(join(dir, entry.name))
      }
    } else if (entry.name.endsWith('.browser.spec.ts')) {
      count++
    }
  }
  return count
}

const matrix = []
for (const path of packages) {
  const specs = countSpecs(path)
  if (!specs) {
    continue
  }
  const shards = Math.ceil(specs / cap)
  for (let shard = 1; shard <= shards; shard++) {
    const name = shards > 1 ? `${basename(path)} ${shard}/${shards}` : basename(path)
    matrix.push({
      name,
      id: name.replace(/[^a-z0-9-]+/gi, '-'),
      path,
      shard: `${shard}/${shards}`,
    })
  }
}

if (matrix.length) {
  process.stdout.write(JSON.stringify(matrix))
}
