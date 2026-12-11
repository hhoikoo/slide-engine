#!/usr/bin/env node
'use strict'

/**
 * Build output gate: fails when a built file carries a local absolute path.
 *
 * Flags the builder's home folder, the repo folder, any file:// URL and any
 * /Users/ or /home/ path. A page with such a path breaks on every other machine
 * and shows the builder's folder names to its readers.
 *
 * Usage: node check-paths.js <file>...
 */

const fs = require('fs')
const os = require('os')
const path = require('path')

const repoRoot = path.resolve(__dirname, '../..')
const literals = [os.homedir(), repoRoot].filter((p) => p && p.length > 1)
const patterns = [/file:\/\//, /(^|[^\w.])\/Users\/[\w.-]/, /(^|[^\w.])\/home\/[\w.-]/]

function scan(file) {
  const text = fs.readFileSync(file, 'latin1')
  const hits = []
  for (const lit of literals) {
    const i = text.indexOf(lit)
    if (i >= 0) hits.push(`builder path ${JSON.stringify(text.slice(i, i + 60))}`)
  }
  for (const re of patterns) {
    const m = re.exec(text)
    if (m) hits.push(`${re} near ${JSON.stringify(text.slice(m.index, m.index + 60))}`)
  }
  return hits
}

const files = process.argv.slice(2)
if (!files.length) {
  console.error('Usage: node check-paths.js <file>...')
  process.exit(2)
}
let failed = 0
for (const file of files) {
  if (!fs.existsSync(file)) {
    console.error(`check-paths: no such file: ${file}`)
    failed++
    continue
  }
  const hits = scan(file)
  for (const h of hits) console.error(`check-paths: ${file}: ${h}`)
  if (hits.length) failed++
}
if (failed) {
  console.error('check-paths: FAILED, the build output contains a local absolute path')
  process.exit(1)
}
console.log(`check-paths: ok (${files.length} file${files.length === 1 ? '' : 's'})`)
