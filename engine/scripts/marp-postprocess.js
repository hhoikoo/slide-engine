#!/usr/bin/env node
'use strict'

/**
 * Marp slide HTML post-processing script
 *
 * Post-processes the final HTML output from Marp CLI:
 * 1. Inlines CSS url() referenced theme assets (images) as data URIs.
 * 2. Inlines <img src="..."> local file paths as data URIs.
 * 3. Copies videos and their posters (engine/motion.js) to media/ (media-wl/ for the
 *    whitelabel page) next to the HTML file and points the page at the copies. Deploy copies media/ too.
 *
 * 4. Copies every remaining absolute local url() target (fonts to fonts/, other
 *    assets to assets/) next to the HTML file and points the page at the copy, so
 *    the built page carries no builder path. merge-theme.js resolves theme urls to
 *    absolute paths because the PDF build needs them; only the HTML is rewritten.
 *    Deploy copies fonts/ and assets/ too.
 *
 * This makes built HTML files self-contained apart from media/, fonts/ and assets/.
 *
 * NOTE: SVG <img> -> inline <svg> conversion is handled at the engine level
 *       in marp.config.js. This script inlines raster images the engine missed.
 *
 * Usage:
 *   node scripts/marp-postprocess.js <html-file> [--theme-dir <dir>]
 *
 * --theme-dir: theme assets directory (default: themes/minimal)
 */

const fs = require('fs')
const path = require('path')

const MIME_TYPES = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
}

function parseArgs() {
  const args = process.argv.slice(2)
  const result = { htmlFile: null, themeDir: path.resolve(__dirname, '../../themes/minimal') }
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--theme-dir' && args[i + 1]) {
      result.themeDir = path.resolve(args[++i])
    } else if (!args[i].startsWith('-')) {
      result.htmlFile = path.resolve(args[i])
    }
  }
  return result
}

/**
 * Inlines CSS url() referenced raster images (JPG/PNG/GIF/WebP) as data URIs.
 * SVG is inlined as data URI in CSS backgrounds.
 */
function inlineCssAssets(html, themeDir) {
  return html.replace(
    /url\("([^"]+\.(png|jpe?g|gif|svg|webp))"\)/gi,
    (match, filename) => {
      if (filename.startsWith('data:') || filename.includes('://')) return match
      const filePath = path.resolve(themeDir, filename)
      if (!fs.existsSync(filePath)) return match
      const ext = path.extname(filename).toLowerCase()
      if (ext === '.svg') {
        const svgContent = fs.readFileSync(filePath, 'utf8')
        const encoded = encodeURIComponent(svgContent)
          .replace(/'/g, '%27')
          .replace(/"/g, '%22')
        return `url("data:image/svg+xml,${encoded}")`
      }
      const mime = MIME_TYPES[ext]
      if (!mime) return match
      const data = fs.readFileSync(filePath).toString('base64')
      return `url("data:${mime};base64,${data}")`
    }
  )
}

/**
 * Inlines <img src="..."> local file paths as data URIs.
 * Absolute-path local files only (relative -> absolute conversion already done
 * by marp.config.js). Raster images only (SVGs already inlined by engine).
 */
function inlineImgSrc(html) {
  return html.replace(
    /(<img\s[^>]*\bsrc=")([^"]+)("[^>]*\/?>)/gi,
    (match, prefix, src, suffix) => {
      if (src.startsWith('data:') || src.includes('://')) return match
      if (!src.startsWith('/')) return match
      const filePath = decodeURIComponent(src)
      if (!fs.existsSync(filePath)) return match
      const ext = path.extname(filePath).toLowerCase()
      const mime = MIME_TYPES[ext]
      if (!mime) return match
      const data = fs.readFileSync(filePath).toString('base64')
      return `${prefix}data:${mime};base64,${data}${suffix}`
    }
  )
}

/**
 * Copies every remaining absolute local url() target next to the HTML file and
 * points the page at the copy: fonts go to fonts/, anything else to assets/.
 * Deploy copies these folders with the page, so the built page carries no
 * builder path and does not depend on where the deck sits. Skips data: URIs,
 * other protocols and paths that do not exist.
 */
function localizeUrls(html, htmlFile) {
  const base = path.dirname(htmlFile)
  const copied = new Map()
  return html.replace(/url\("(?:file:\/\/)?(\/[^"]+)"\)/g, (match, abs) => {
    const filePath = decodeURIComponent(abs)
    if (!fs.existsSync(filePath)) return match
    const dir = path.extname(filePath).toLowerCase() === '.woff2' ? 'fonts' : 'assets'
    if (!copied.has(filePath)) {
      fs.mkdirSync(path.join(base, dir), { recursive: true })
      let name = path.basename(filePath)
      const taken = new Set(copied.values())
      for (let i = 2; taken.has(`${dir}/${name}`); i++) {
        name = path.basename(filePath).replace(/(\.[^.]+)$/, `-${i}$1`)
      }
      fs.copyFileSync(filePath, path.join(base, dir, name))
      copied.set(filePath, `${dir}/${name}`)
    }
    return `url("${copied.get(filePath).split('/').map(encodeURIComponent).join('/')}")`
  })
}

/**
 * Copies local video files and their stills to <html dir>/media/ (media-wl/
 * for slides-wl.html, so the two variants never empty each other's folder),
 * which it empties first, and rewrites the video src, poster and print still to the
 * relative copies.
 */
function copyMedia(html, htmlFile) {
  const mediaName = path.basename(htmlFile, '.html').replace(/^slides/, 'media')
  const mediaDir = path.join(path.dirname(htmlFile), mediaName)
  // Start empty, so a video the deck no longer uses is not left behind.
  fs.rmSync(mediaDir, { recursive: true, force: true })
  const copied = new Map()
  const copy = (src) => {
    const filePath = decodeURIComponent(src)
    if (copied.has(filePath)) return copied.get(filePath)
    if (!src.startsWith('/') || !fs.existsSync(filePath)) return null
    fs.mkdirSync(mediaDir, { recursive: true })
    let name = path.basename(filePath)
    const taken = new Set(copied.values())
    for (let i = 2; taken.has(`${mediaName}/${name}`); i++) {
      name = path.basename(filePath).replace(/(\.[^.]+)$/, `-${i}$1`)
    }
    fs.copyFileSync(filePath, path.join(mediaDir, name))
    copied.set(filePath, `${mediaName}/${name}`)
    return `${mediaName}/${name}`
  }
  const rewrite = (tag) =>
    tag.replace(/\b(src|poster)="([^"]+)"/g, (m, attr, src) => {
      const rel = copy(src)
      return rel ? `${attr}="${rel}"` : m
    })
  html = html.replace(/<video\b[^>]*\bdata-motion-video\b[^>]*>/g, rewrite)
  html = html.replace(/<img\b[^>]*\bclass="motion-poster"[^>]*>/g, rewrite)
  return html
}

function main() {
  const { htmlFile, themeDir } = parseArgs()
  if (!htmlFile) {
    console.error('Usage: node scripts/marp-postprocess.js <html-file> [--theme-dir <dir>]')
    process.exit(1)
  }
  if (!fs.existsSync(htmlFile)) {
    console.error(`File not found: ${htmlFile}`)
    process.exit(1)
  }

  let html = fs.readFileSync(htmlFile, 'utf8')
  const origLen = html.length

  html = copyMedia(html, htmlFile)
  html = inlineCssAssets(html, themeDir)
  html = inlineImgSrc(html)
  html = localizeUrls(html, htmlFile)

  fs.writeFileSync(htmlFile, html, 'utf8')

  const delta = html.length - origLen
  const sign = delta >= 0 ? '+' : ''
  console.error(`[marp-postprocess] ${path.basename(htmlFile)}: ${sign}${(delta / 1024).toFixed(0)}KB (assets inlined)`)
}

main()
