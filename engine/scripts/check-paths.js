#!/usr/bin/env node
'use strict'

/**
 * Build output gate: fails when a built file carries a local absolute path.
 *
 * Flags the builder's home folder, the repo folder, any file:// URL and any
 * /Users/ or /home/ path. A page with such a path breaks on every other machine
 * and shows the builder's folder names to its readers.
 *
 * A failing file is renamed to <file>.rejected, so a later deploy cannot publish it.
 *
 * Usage: node check-paths.js <file>...
 */

const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFileSync } = require('child_process')

const repoRoot = path.resolve(__dirname, '../..')
const literals = [os.homedir(), repoRoot].filter((p) => p && p.length > 1)
// A /Users/ or /home/ segment is flagged after a slash too, so a relative climb such
// as ../../Users/name/x fails like an absolute path.
const patterns = [/file:\/\//, /(^|[^\w-])\/(Users|home)\/[\w.-]/]

// A PDF keeps its text in compressed streams, so read the extracted text and the
// raw bytes (document info, links).
function readText(file) {
  const raw = fs.readFileSync(file, 'latin1')
  if (path.extname(file).toLowerCase() !== '.pdf') return raw
  const script = path.join(__dirname, 'pdf-text.py')
  const extracted = execFileSync('uv', ['run', '--quiet', '--with', 'pymupdf', 'python', '-I', script, file], {
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
  })
  return raw + '\n' + extracted
}

function scan(file) {
  const text = readText(file)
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
  let hits
  try {
    hits = scan(file)
  } catch (e) {
    hits = [`could not read the file's text: ${e.message.split('\n')[0]}`]
  }
  for (const h of hits) console.error(`check-paths: ${file}: ${h}`)
  if (hits.length) {
    // Move the output aside so a later deploy cannot publish it.
    fs.renameSync(file, `${file}.rejected`)
    console.error(`check-paths: moved ${file} to ${file}.rejected`)
    failed++
  }
}
if (failed) {
  console.error('check-paths: FAILED, the build output contains a local absolute path')
  process.exit(1)
}
console.log(`check-paths: ok (${files.length} file${files.length === 1 ? '' : 's'})`)
