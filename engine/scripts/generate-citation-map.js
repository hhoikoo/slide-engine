#!/usr/bin/env node
'use strict'

// generate-citation-map.js -- assign citation numbers to research references in section files.
//
// Scans sections/*.md for <sup>[research:{id}]</sup> markers, assigns [1], [2]...
// by order of first appearance, rewrites markers in-place, generates
// research/citation-map.md, and generates a references section file.
//
// Usage: node generate-citation-map.js <presentation-dir> [--no-references]
//
// A deck whose slides hold no citation (neither a [research:id] marker nor a
// rewritten [n] marker) is skipped: the script prints one line and writes nothing,
// even when an old research/citation-map.md still has rows.
// --no-references updates the markers and the map but never writes a references file.
//
// Idempotent, including across edits. Numbers already assigned on a previous run
// are recovered from research/citation-map.md and kept, so a citation added later
// gets the next free number instead of restarting at [1] and colliding with the
// markers already rewritten into the slides.

const fs = require('fs')
const path = require('path')

const args = process.argv.slice(2)
const noReferences = args.includes('--no-references')
const presDir = args.find(a => !a.startsWith('--'))
if (!presDir) {
  console.error('Usage: generate-citation-map.js <presentation-dir> [--no-references]')
  process.exit(1)
}

const sectionsDir = path.join(presDir, 'sections')
const researchDir = path.join(presDir, 'research')

if (!fs.existsSync(sectionsDir)) {
  console.error(`sections/ not found in ${presDir}`)
  process.exit(1)
}

// Parse research doc frontmatter to get id -> metadata mapping
function parseResearchDocs() {
  const docs = {}
  if (!fs.existsSync(researchDir)) return docs

  const files = fs.readdirSync(researchDir)
    .filter(f => f.endsWith('.md') && f !== 'citation-map.md')
    .sort()

  for (const file of files) {
    const content = fs.readFileSync(path.join(researchDir, file), 'utf-8')
    const fmMatch = content.match(/^---\n([\s\S]*?)\n---/)
    if (!fmMatch) continue

    const fm = fmMatch[1]
    // A blank or quoted-empty value (`url: ""`) counts as missing.
    const field = key => {
      const raw = fm.match(new RegExp(`^${key}:[ \\t]*(.*?)[ \\t]*$`, 'm'))?.[1]
      const value = raw?.replace(/^"(.*)"$/, '$1').trim()
      return value || undefined
    }
    const id = field('id')
    const title = field('title')
    const authors = field('authors')?.match(/^\[(.+)\]$/)?.[1]?.replace(/"/g, '')
    const year = field('year')?.match(/^\d+/)?.[0]
    const source = field('source')
    const url = field('url')

    if (id) {
      docs[id] = { title, authors, year, source, url, file }
    }
  }
  return docs
}

const MARKER_RE = /<sup>\[research:([A-Za-z0-9_-]+)\]<\/sup>/g

// A references slide holds this many entries before spilling onto the next one.
const REFS_PER_SLIDE = 12

const researchDocs = parseResearchDocs()
const citationMapPath = path.join(researchDir, 'citation-map.md')
const sectionFiles = fs.readdirSync(sectionsDir)
  .filter(f => f.endsWith('.md'))
  .sort()

const refSectionFile = sectionFiles.find(f => /references/i.test(f))

// A deck marks its closing section (for example a thank-you slide) with
// <!-- closing --> anywhere in that section file. References are placed before it.
const CLOSING_RE = /<!--\s*closing\s*-->/
const closingFiles = sectionFiles.filter(f =>
  f !== refSectionFile
  && CLOSING_RE.test(fs.readFileSync(path.join(sectionsDir, f), 'utf-8')))

// A previous run rewrote its markers from [research:id] to [n], so the slides no
// longer say which research doc a number belongs to. The map is the only record.
function parseCitationMap() {
  const idToCitation = {}
  const order = []
  if (!fs.existsSync(citationMapPath)) return { idToCitation, order }

  const rows = []
  for (const line of fs.readFileSync(citationMapPath, 'utf-8').split('\n')) {
    const m = line.match(/^\|\s*\[(\d+)\]\s*\|\s*([A-Za-z0-9_-]+)\s*\|/)
    if (m) rows.push({ n: parseInt(m[1], 10), id: m[2] })
  }
  rows.sort((a, b) => a.n - b.n)
  for (const row of rows) {
    if (idToCitation[row.id]) continue
    idToCitation[row.id] = row.n
    order.push(row.id)
  }
  return { idToCitation, order }
}

const prior = parseCitationMap()
const idToCitation = { ...prior.idToCitation }
const citationOrder = [...prior.order]
let nextCitation = citationOrder.length
  ? Math.max(...Object.values(idToCitation)) + 1
  : 1

const NUMBERED_RE = /<sup>\[\d+\]<\/sup>/
let slidesCite = false
for (const file of sectionFiles) {
  if (refSectionFile && file === refSectionFile) continue
  const content = fs.readFileSync(path.join(sectionsDir, file), 'utf-8')
  if (NUMBERED_RE.test(content)) slidesCite = true
  const re = new RegExp(MARKER_RE.source, 'g')
  let match
  while ((match = re.exec(content)) !== null) {
    slidesCite = true
    const id = match[1]
    if (idToCitation[id]) continue
    idToCitation[id] = nextCitation++
    citationOrder.push(id)
  }
}

if (!slidesCite) {
  console.log('No slide holds a citation. Nothing written.')
  process.exit(0)
}

// Second pass: rewrite markers in section files
for (const file of sectionFiles) {
  if (refSectionFile && file === refSectionFile) continue
  const filePath = path.join(sectionsDir, file)
  const original = fs.readFileSync(filePath, 'utf-8')
  const rewritten = original.replace(MARKER_RE, (_, id) => {
    const n = idToCitation[id]
    if (n) return `<sup>[${n}]</sup>`
    return `<sup>[research:${id}]</sup>`
  })
  if (rewritten !== original) {
    fs.writeFileSync(filePath, rewritten, 'utf-8')
    console.log(`Rewrote citations in ${file}`)
  }
}

// Generate citation-map.md
const mapLines = [
  '| Citation | Research ID | Title | First appears in |',
  '|----------|------------|-------|-----------------|',
]

// Re-scan to find first appearance file after rewriting
const firstAppearance = {}
for (const file of sectionFiles) {
  if (refSectionFile && file === refSectionFile) continue
  const content = fs.readFileSync(path.join(sectionsDir, file), 'utf-8')
  const re = /<sup>\[(\d+)\]<\/sup>/g
  let match
  while ((match = re.exec(content)) !== null) {
    const n = match[1]
    if (!firstAppearance[n]) {
      firstAppearance[n] = file
    }
  }
}

for (const id of citationOrder) {
  const n = idToCitation[id]
  const doc = researchDocs[id] || {}
  const title = doc.title || '(unknown)'
  const file = firstAppearance[String(n)]
  if (!file) {
    console.warn(`Warning: [${n}] (research:${id}) is no longer cited in any slide. `
      + 'Its number is kept so existing markers stay valid; remove the row from '
      + 'research/citation-map.md to retire it.')
  }
  mapLines.push(`| [${n}] | ${id} | ${title} | ${file || '?'} |`)
}

fs.writeFileSync(path.join(researchDir, 'citation-map.md'), mapLines.join('\n') + '\n', 'utf-8')
console.log(`Generated research/citation-map.md with ${citationOrder.length} citations`)

if (noReferences) {
  console.log('--no-references: references file not written')
  process.exit(0)
}

// Generate references section file. The references file takes the number after
// the highest content section and sits before any closing section. Neither the
// references file nor the closing sections count towards that number, so a rerun
// picks the same name.
const sectionNum = f => parseInt(f.match(/^(\d+)/)?.[1], 10)
const contentNums = sectionFiles
  .filter(f => f !== refSectionFile && !closingFiles.includes(f))
  .map(sectionNum)
  .filter(n => !isNaN(n))
const nextNum = contentNums.length ? Math.max(...contentNums) + 1 : 0
const refFileName = `${String(nextNum).padStart(2, '0')}-references.md`

const firstClosing = closingFiles.map(sectionNum).filter(n => !isNaN(n))
if (firstClosing.length && Math.min(...firstClosing) <= nextNum) {
  console.warn(`Warning: ${refFileName} sorts after the closing section `
    + `(${closingFiles.join(', ')}). Give the closing section a higher number.`)
}

if (refSectionFile && refSectionFile !== refFileName) {
  fs.unlinkSync(path.join(sectionsDir, refSectionFile))
  console.log(`Removed old references file: ${refSectionFile}`)
}

function entryFor(id) {
  const n = idToCitation[id]
  const doc = researchDocs[id] || {}
  const authors = doc.authors || 'Unknown'
  const title = doc.title || '(untitled)'

  let entry = `[${n}] ${authors}`
  if (doc.year) entry += ` (${doc.year})`
  entry += `. "${title}"`
  if (doc.source) entry += `. ${doc.source}`
  if (doc.url) entry += `. ${doc.url}`
  return entry
}

const slides = []
for (let i = 0; i < citationOrder.length; i += REFS_PER_SLIDE) {
  const chunk = citationOrder.slice(i, i + REFS_PER_SLIDE)
  slides.push([
    '<!-- _class: references -->',
    '',
    '## References',
    '',
    ...chunk.map(id => `- ${entryFor(id)}`),
  ].join('\n'))
}

fs.writeFileSync(
  path.join(sectionsDir, refFileName),
  slides.join('\n\n---\n\n') + '\n',
  'utf-8'
)
console.log(`Generated sections/${refFileName} (${slides.length} slide(s), `
  + `${citationOrder.length} citations)`)
