#!/usr/bin/env node
'use strict'

// Drives the built test deck in headless Chrome and checks the motion engine.
// Usage (from the repo root, after make html DIR=engine/test/steps):
//   node engine/test/steps/check.js
// Screenshots go to engine/test/steps/output/shots/. Exits 1 on a failed check.

const path = require('path')
const fs = require('fs')
const puppeteer = require('puppeteer')

const deck = __dirname
const html = path.join(deck, 'output', 'slides.html')
const shots = path.join(deck, 'output', 'shots')
fs.mkdirSync(shots, { recursive: true })

let failed = 0
function check(name, ok, detail) {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`)
  if (!ok) failed++
}

async function state(page) {
  return page.evaluate(() => {
    const slide = document.querySelector('svg.bespoke-marp-active')
    const section = slide.querySelector('section')
    const shown = [...section.querySelectorAll('[data-at], [data-until]')].map((e) => getComputedStyle(e).opacity)
    return { id: section.id, step: section.getAttribute('data-step'), shown: shown.join(',') }
  })
}

;(async () => {
  // 'shell': screenshots under headless 'new' hung on 2026-12-10 (macOS, puppeteer from mermaid-cli).
  const browser = await puppeteer.launch({ headless: 'shell', args: ['--autoplay-policy=no-user-gesture-required'] })
  const page = await browser.newPage()
  await page.setViewport({ width: 1280, height: 720 })
  await page.goto('file://' + html)
  await page.evaluate(() => document.fonts.ready)

  // Forward through the deck: slide 1, slide 2 steps 0..3, slide 3 steps 0..2, slide 4.
  const expected = [
    ['1', null, ''],
    ['2', '0', '0,0'], ['2', '1', '1,0'], ['2', '2', '1,1'], ['2', '3', '1,1'],
    ['3', '0', '0,0'], ['3', '1', '1,0'], ['3', '2', '1,1'],
    ['4', null, ''],
  ]
  for (let i = 0; i < expected.length; i++) {
    if (i > 0) await page.keyboard.press('ArrowRight')
    await new Promise((r) => setTimeout(r, 1000))
    const s = await state(page)
    const [id, step, shown] = expected[i]
    check(`forward press ${i}`, s.id === id && s.step === step && s.shown === shown, JSON.stringify(s))
    await page.screenshot({ path: path.join(shots, `fwd-${String(i).padStart(2, '0')}-s${s.id}-step${s.step}.png`) })
  }

  // The move keyed on data-step="3" took effect.
  await page.keyboard.press('Home')
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight')
  await new Promise((r) => setTimeout(r, 1200))
  const moved = await page.evaluate(() => {
    const g = document.querySelector('svg.bespoke-marp-active .f00-box')
    return getComputedStyle(g).transform
  })
  check('step 3 restyle (transform)', moved !== 'none', moved)

  // Backwards from slide 4 enters slide 3 at its last step, then steps back.
  await page.keyboard.press('Home')
  for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowRight') // to slide 4
  await page.keyboard.press('ArrowLeft') // 4 -> 3
  await new Promise((r) => setTimeout(r, 300))
  let s = await state(page)
  check('backward into slide 3 lands on last step', s.id === '3' && s.step === '2', JSON.stringify(s))
  await page.keyboard.press('ArrowLeft')
  await new Promise((r) => setTimeout(r, 300))
  s = await state(page)
  check('backward step within slide 3', s.id === '3' && s.step === '1', JSON.stringify(s))

  // data-until: slide 7 hides elements again from their until step.
  // Entered from the end at step 3, then backwards to step 0, then forward.
  const untilExpected = { 3: '0,0,1', 2: '0,1,0', 1: '1,1,0', 0: '1,0,0' }
  await page.keyboard.press('End') // slide 8 at step 1
  await page.keyboard.press('ArrowLeft') // slide 8 step 0
  await page.keyboard.press('ArrowLeft') // slide 7 step 3
  for (let step = 3; step >= 0; step--) {
    if (step < 3) await page.keyboard.press('ArrowLeft')
    await new Promise((r) => setTimeout(r, 800))
    const u = await state(page)
    check(`until backward step ${step}`, u.id === '7' && u.step === String(step) && u.shown === untilExpected[step], JSON.stringify(u))
    await page.screenshot({ path: path.join(shots, `until-step${step}.png`) })
  }
  for (let step = 1; step <= 3; step++) {
    await page.keyboard.press('ArrowRight')
    await new Promise((r) => setTimeout(r, 800))
    const u = await state(page)
    check(`until forward step ${step}`, u.id === '7' && u.step === String(step) && u.shown === untilExpected[step], JSON.stringify(u))
  }

  // Theme motion on a figure merged by engine/motion-tools/merge_steps.py
  // (slide 8): tokens reach the slide, the link draws, its target waits for it.
  await page.keyboard.press('End')
  await page.keyboard.press('ArrowLeft')
  await new Promise((r) => setTimeout(r, 1500))
  const m0 = await page.evaluate(() => {
    const s = document.querySelector('svg.bespoke-marp-active section')
    const op = (sel) => getComputedStyle(s.querySelector(sel)).opacity
    return { id: s.id, step: s.dataset.step, fade: getComputedStyle(s).getPropertyValue('--m-fade').trim(),
      link: op('.st.link'), target: op('.st.obj[data-tier="1"]'), old: op('[data-until="1"]') }
  })
  check('theme tokens reach a minimal-dark slide', m0.fade === '.45s', JSON.stringify(m0))
  check('merged figure step 0', m0.id === '8' && m0.step === '0' && m0.link === '0' && m0.target === '0' && m0.old === '1', JSON.stringify(m0))
  await page.keyboard.press('ArrowRight')
  await new Promise((r) => setTimeout(r, 100))
  const m1 = await page.evaluate(() => {
    const s = document.querySelector('svg.bespoke-marp-active section')
    const path = getComputedStyle(s.querySelector('.draw'))
    const target = getComputedStyle(s.querySelector('.st.obj[data-tier="1"]'))
    return { step: s.dataset.step, anim: path.animationName, dash: path.strokeDasharray, delay: target.transitionDelay, targetOp: target.opacity }
  })
  check('link draws on its step (m-draw)', m1.step === '1' && m1.anim === 'm-draw', JSON.stringify(m1))
  check('target waits for the link (tier 1 delay)', m1.delay === '0.45s' && Number(m1.targetOp) < 0.2, JSON.stringify(m1))
  await page.screenshot({ path: path.join(shots, 'merged-mid.png') })
  await new Promise((r) => setTimeout(r, 1500))
  const m2 = await page.evaluate(() => {
    const s = document.querySelector('svg.bespoke-marp-active section')
    const op = (sel) => getComputedStyle(s.querySelector(sel)).opacity
    return { link: op('.st.link'), target: op('.st.obj[data-tier="1"]'), old: op('[data-until="1"]') }
  })
  check('merged figure step 1 settled', m2.link === '1' && m2.target === '1' && m2.old === '0', JSON.stringify(m2))
  await page.screenshot({ path: path.join(shots, 'merged-end.png') })

  // Video: plays on entry from the start, pauses on exit.
  await page.keyboard.press('Home')
  await page.evaluate(() => { location.hash = '#5' })
  await new Promise((r) => setTimeout(r, 1200))
  const v1 = await page.evaluate(() => {
    const v = document.querySelector('video[data-motion-video]')
    return { paused: v.paused, t: v.currentTime, src: v.getAttribute('src') }
  })
  check('video plays on slide entry', !v1.paused && v1.t > 0.3, JSON.stringify(v1))
  await page.screenshot({ path: path.join(shots, 'video.png') })
  await page.keyboard.press('ArrowRight')
  await new Promise((r) => setTimeout(r, 300))
  const v2 = await page.evaluate(() => document.querySelector('video[data-motion-video]').paused)
  check('video pauses on slide exit', v2 === true)
  await page.keyboard.press('ArrowLeft')
  await new Promise((r) => setTimeout(r, 200))
  const v3 = await page.evaluate(() => document.querySelector('video[data-motion-video]').currentTime)
  check('video restarts on re-entry', v3 < 0.6, String(v3))

  // Mermaid: the classDef fill reaches the node after id scoping.
  const fill = await page.evaluate(() => {
    const svg = document.querySelector('svg[id$="my-svg"]')
    const fills = [...svg.querySelectorAll('g[class*="node"] rect, g[class*="node"] path')].map((e) => getComputedStyle(e).fill)
    return fills.join(' | ')
  })
  check('mermaid classDef fill applied', fill.includes('rgb(204, 51, 51)'), fill)
  await page.evaluate(() => { location.hash = '#6' })
  await new Promise((r) => setTimeout(r, 500))
  await page.screenshot({ path: path.join(shots, 'mermaid.png') })

  // Print media: every stepped slide at its last step, video swapped for its still.
  await page.emulateMediaType('print')
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
  const pr = await page.evaluate(() => ({
    steps: [...document.querySelectorAll('section[data-steps]')].map((s) => s.dataset.step + '/' + s.dataset.steps).join(' '),
    video: getComputedStyle(document.querySelector('video[data-motion-video]')).display,
    still: getComputedStyle(document.querySelector('img.motion-poster')).display,
  }))
  check('beforeprint sets last step', pr.steps === '3/3 2/2 3/3 1/1', pr.steps)
  const untilPrint = await page.evaluate(() =>
    [...document.querySelectorAll('section[id="7"] [data-at], section[id="7"] [data-until]')].map((e) => getComputedStyle(e).opacity).join(','))
  check('print final state applies data-until', untilPrint === '0,0,1', untilPrint)
  check('print swaps video for still', pr.video === 'none' && pr.still === 'block', JSON.stringify(pr))

  await browser.close()
  console.log(failed ? `${failed} failed` : 'all passed')
  process.exit(failed ? 1 : 0)
})()
