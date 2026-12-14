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

// Slide 10 has 7 steps; End plus SLIDES_AFTER_10 ArrowLeft presses land on
// its last step.
const LAST_SLIDE_STEPS = 7
const SLIDES_AFTER_10 = 34 // slides 12, 13 and 15 to 27 have one step each, slide 14 has two

async function wait(ms) {
  await new Promise((r) => setTimeout(r, ms))
}

// Slide 9 (chain and replacement) has 1 step.
const CHAIN_SLIDE_STEPS = 1

// Slide 8 at its last step (1), entered backwards from slide 9.
async function toSlide8End(page) {
  await page.keyboard.press('End')
  for (let i = 0; i < SLIDES_AFTER_10; i++) await page.keyboard.press('ArrowLeft')
  for (let i = 0; i < LAST_SLIDE_STEPS + 1 + CHAIN_SLIDE_STEPS + 1; i++) await page.keyboard.press('ArrowLeft')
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
  const pageErrors = []
  page.on('pageerror', (e) => pageErrors.push(String(e)))
  page.on('console', (m) => { if (m.type() === 'error') pageErrors.push(m.text()) })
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
    // Forward entry at step 0, and every forward step, is not "back".
    if (s.step !== null) {
      const dir = await page.evaluate(() => document.querySelector('svg.bespoke-marp-active section').dataset.motionDir || '')
      check(`forward press ${i} is not back`, dir !== 'back', dir)
    }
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
  await toSlide8End(page) // slide 8 at step 1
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
  // (slide 8): tokens reach the slide, the target arrives, the link waits for it and draws.
  // Entered backwards on its last step, the link shows drawn, not replayed.
  await toSlide8End(page)
  await wait(100)
  const mb = await page.evaluate(() => {
    const s = document.querySelector('svg.bespoke-marp-active section')
    return { id: s.id, step: s.dataset.step, dir: s.dataset.motionDir, anim: getComputedStyle(s.querySelector('.draw')).animationName }
  })
  check('entering backwards does not replay the draw', mb.id === '8' && mb.step === '1' && mb.dir === 'back' && mb.anim === 'none', JSON.stringify(mb))
  await page.keyboard.press('ArrowLeft')
  await new Promise((r) => setTimeout(r, 1500))
  const m0 = await page.evaluate(() => {
    const s = document.querySelector('svg.bespoke-marp-active section')
    const op = (sel) => getComputedStyle(s.querySelector(sel)).opacity
    return { id: s.id, step: s.dataset.step, fade: getComputedStyle(s).getPropertyValue('--m-fade').trim(),
      link: op('.st.link'), target: op('.st.obj[data-at="1"]'), old: op('[data-until="1"]') }
  })
  check('theme tokens reach a minimal-dark slide', m0.fade === '.45s', JSON.stringify(m0))
  check('merged figure step 0', m0.id === '8' && m0.step === '0' && m0.link === '0' && m0.target === '0' && m0.old === '1', JSON.stringify(m0))
  await page.keyboard.press('ArrowRight')
  await new Promise((r) => setTimeout(r, 100))
  const m1 = await page.evaluate(() => {
    const s = document.querySelector('svg.bespoke-marp-active section')
    const path = getComputedStyle(s.querySelector('.draw'))
    const target = getComputedStyle(s.querySelector('.st.obj[data-at="1"]'))
    return { step: s.dataset.step, anim: path.animationName, dash: path.strokeDasharray, delay: target.transitionDelay, linkDelay: path.animationDelay, targetOp: target.opacity }
  })
  check('link draws on its step (m-draw)', m1.step === '1' && m1.anim === 'm-draw', JSON.stringify(m1))
  check('the link draws at once and its target starts fading while it draws (draw minus fade)', m1.delay === '0.25s' && m1.linkDelay === '0s', JSON.stringify(m1))
  await page.screenshot({ path: path.join(shots, 'merged-mid.png') })
  await new Promise((r) => setTimeout(r, 1500))
  const m2 = await page.evaluate(() => {
    const s = document.querySelector('svg.bespoke-marp-active section')
    const op = (sel) => getComputedStyle(s.querySelector(sel)).opacity
    return { link: op('.st.link'), target: op('.st.obj[data-at="1"]'), old: op('[data-until="1"]') }
  })
  check('merged figure step 1 settled', m2.link === '1' && m2.target === '1' && m2.old === '0', JSON.stringify(m2))
  await page.screenshot({ path: path.join(shots, 'merged-end.png') })

  // Chain slide (9): each tier waits for the draw of the link before it; a
  // replaced caption leaves before its replacement arrives; a repainted box
  // holds the old paint underneath until the new one has faded in.
  await page.evaluate(() => { location.hash = '#9' })
  await wait(1200)
  const chain = () => page.evaluate(() => {
    const s = document.querySelector('svg.bespoke-marp-active section')
    const cs = (e) => getComputedStyle(e)
    const sec = (v) => parseFloat(v)
    const links = [...s.querySelectorAll('g.st.link')].map((g) => ({ delay: sec(cs(g.querySelector('.draw')).animationDelay), dur: sec(cs(g.querySelector('.draw')).animationDuration) }))
    const objs = [...s.querySelectorAll('g.st.obj[data-at="1"]:not([data-wait]):not([data-until]):not([data-tier="0"])')].map((g) => ({ tier: g.dataset.tier, delay: sec(cs(g).transitionDelay), op: Number(cs(g).opacity) }))
    const g1 = (sel) => s.querySelector(sel)
    const oldCap = g1('g.st[data-until="1"]:not([data-hold])')
    const newCap = g1('g.st[data-wait]')
    const oldBox = g1('g.st[data-hold]')
    const newBox = g1('g.st[data-at="1"]:not([data-until]):has(rect[fill="#c97b2a"])')
    const htmlCap = g1('p.cap[data-at="1"]')
    return {
      step: s.dataset.step, links, objs,
      oldCap: { op: Number(cs(oldCap).opacity), delay: sec(cs(oldCap).transitionDelay), dur: sec(cs(oldCap).transitionDuration) },
      newCap: { op: Number(cs(newCap).opacity), delay: sec(cs(newCap).transitionDelay) },
      oldBox: { op: Number(cs(oldBox).opacity), delay: sec(cs(oldBox).transitionDelay) },
      newBox: newBox ? { op: Number(cs(newBox).opacity), delay: sec(cs(newBox).transitionDelay), tier: newBox.dataset.tier } : null,
      oldBoxExit: sec(cs(oldBox).transitionDelay),
      htmlCap: sec(cs(htmlCap).transitionDelay),
    }
  })
  let c = await chain()
  check('chain step 0 shows only the start state', c.step === '0' && c.oldCap.op === 1 && c.oldBox.op === 1 && c.newCap.op === 0, JSON.stringify(c))
  await page.keyboard.press('ArrowRight')
  await wait(250)
  c = await chain()
  const draws = c.links.map((l) => l.delay + l.dur)
  const delays = c.objs.map((o) => o.delay).sort((a, b) => a - b)
  check('the first link, from a shown box, draws at once', c.links.length === 3 && c.links[0].delay === 0, JSON.stringify(c.links))
  check('a new box starts fading as the link into it draws, so it is solid when the head lands', delays.length === 3 && Math.abs(delays[0] - (c.links[0].delay + c.links[0].dur - 0.45)) < 0.01 && Math.abs(delays[1] - (c.links[1].delay + c.links[1].dur - 0.45)) < 0.01, JSON.stringify({ links: c.links, delays }))
  check('each link starts while the box it leaves fades in, before the link before it has landed', c.links[1].delay > delays[0] && c.links[1].delay < c.links[0].delay + c.links[0].dur && c.links[2].delay > delays[1] && c.links[2].delay < c.links[1].delay + c.links[1].dur, JSON.stringify({ links: c.links, delays }))
  check('a repainted box waits for the link that points at it', delays[2] >= draws[2] - 0.001, JSON.stringify({ draws, delays }))
  check('the old caption leaves at once and fast', c.oldCap.delay === 0 && c.oldCap.dur < 0.3, JSON.stringify(c.oldCap))
  check('the new caption waits until the old one has left', c.newCap.delay >= c.oldCap.dur && c.newCap.op === 0, JSON.stringify({ o: c.oldCap, n: c.newCap }))
  check('a repainted box holds the old paint while the new fades in', c.oldBox.op === 1 && c.newBox && c.newBox.op < 1 && c.newBox.tier === '3' && Math.abs(c.newBox.delay - (3 * 0.4 + 2 * 0.15 + 2)) < 0.01, JSON.stringify({ o: c.oldBox, n: c.newBox }))
  check('the repainted old box leaves after the new one has faded in', c.oldBox.delay >= c.newBox.delay + 0.45 - 0.01, JSON.stringify({ o: c.oldBox, n: c.newBox }))
  check('the replaced caption arrives one tier plus an exit after the step starts, as before', Math.abs(c.newCap.delay - (0.7 + 0.27)) < 0.01, JSON.stringify(c.newCap))
  check('an HTML caption has a default delay', Math.abs(c.htmlCap - 0.27) < 0.01, String(c.htmlCap))
  await page.screenshot({ path: path.join(shots, 'chain-mid.png') })
  await wait(8200)
  c = await chain()
  check('chain settled: old gone, new shown', c.oldCap.op === 0 && c.oldBox.op === 0 && c.newCap.op === 1 && c.newBox.op === 1 && c.objs.every((o) => o.op === 1), JSON.stringify(c))
  await page.screenshot({ path: path.join(shots, 'chain-end.png') })

  // A step back swaps the two captions: the later step's caption leaves at
  // once and the earlier step's returns once it has gone. Sampled every frame,
  // they are never both visible.
  await page.evaluate(() => {
    const s = document.querySelector('svg.bespoke-marp-active section')
    const op = (e) => Number(getComputedStyle(e).opacity)
    const outgoing = s.querySelector('g.st[data-wait]')
    const incoming = s.querySelector('g.st[data-until="1"]:not([data-hold])')
    window.__capBack = []
    const t0 = performance.now()
    const tick = () => {
      window.__capBack.push({ t: performance.now() - t0, out: op(outgoing), inc: op(incoming), dir: s.getAttribute('data-motion-dir') })
      if (performance.now() - t0 < 1500) requestAnimationFrame(tick)
    }
    tick()
  })
  await page.keyboard.press('ArrowLeft')
  await wait(1700)
  const cb = await page.evaluate(() => window.__capBack)
  const cbStart = cb.findIndex((f) => f.dir === 'back')
  const cbFrames = cbStart < 0 ? [] : cb.slice(cbStart)
  const cbBoth = Math.max(...cbFrames.map((f) => Math.min(f.out, f.inc)))
  const cbOutGone = cbFrames.find((f) => f.out < 0.02)
  const cbOutMove = cbFrames.find((f) => f.out < 0.9)
  const cbIncShown = cbFrames[cbFrames.length - 1]
  check('stepping back: the two captions are never both visible', cbFrames.length > 30 && cbBoth < 0.02, `${cbFrames.length} frames, most overlap ${cbBoth.toFixed(2)}`)
  check('stepping back: the later caption starts leaving at once', cbOutMove && cbOutMove.t - cbFrames[0].t < 150, cbOutMove ? `${(cbOutMove.t - cbFrames[0].t).toFixed(0)} ms` : 'never')
  check('stepping back: the earlier caption has returned', cbOutGone && cbIncShown.inc > 0.98 && cbIncShown.out < 0.02, JSON.stringify(cbIncShown))

  // A repainted box that a link points at, and whose deck gives it a late delay (data-d), must not blink: from the first
  // frame to the last, the old and the new copy together cover the spot.
  await wait(1)
  await page.evaluate(() => {
    const s = document.querySelector('svg.bespoke-marp-active section')
    const op = (e) => Number(getComputedStyle(e).opacity)
    const o = s.querySelector('g.st[data-hold]')
    const n = s.querySelector('g.st[data-at="1"]:not([data-until]):has(rect[fill="#c97b2a"])')
    window.__blink = []
    const t0 = performance.now()
    const tick = () => {
      window.__blink.push([performance.now() - t0, op(o), op(n)])
      if (performance.now() - t0 < 9000) requestAnimationFrame(tick)
    }
    tick()
  })
  await page.keyboard.press('ArrowRight')
  await wait(9300)
  const blink = await page.evaluate(() => window.__blink)
  const cover = blink.map(([t, o, n]) => 1 - (1 - o) * (1 - n))
  const low = Math.min(...cover)
  check('a repainted box with an incoming link does not blink', blink.length > 100 && low > 0.9, `lowest cover ${low.toFixed(2)} over ${blink.length} frames`)
  check('the repainted box ends on the new paint', blink[blink.length - 1][1] < 0.01 && blink[blink.length - 1][2] > 0.99, JSON.stringify(blink[blink.length - 1]))

  // An older figure that has data-tier but no --t still delays by its tier.
  const legacy = await page.evaluate(() => {
    const s = document.querySelector('svg.bespoke-marp-active section')
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g')
    g.setAttribute('data-at', '1')
    g.setAttribute('data-tier', '2')
    s.querySelector('svg').appendChild(g)
    const d = parseFloat(getComputedStyle(g).transitionDelay)
    g.remove()
    return d
  })
  check('data-tier without --t still sets the delay', Math.abs(legacy - 1.4) < 0.01, String(legacy))

  // A deck adds its own delay with --d-extra: it comes on top of the tier and
  // wait delays instead of replacing them.
  const extra = await page.evaluate(() => {
    const s = document.querySelector('svg.bespoke-marp-active section')
    const mk = (attrs) => {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g')
      g.setAttribute('data-at', '1')
      for (const [k, v] of Object.entries(attrs)) g.setAttribute(k, v)
      s.querySelector('svg').appendChild(g)
      return g
    }
    const delay = (g) => parseFloat(getComputedStyle(g).transitionDelay)
    const out = {}
    for (const [name, attrs] of [['tier', { 'data-tier': '2' }], ['wait', { 'data-tier': '1', 'data-wait': '1' }]]) {
      const g = mk(attrs)
      const before = delay(g)
      g.style.setProperty('--d-extra', '1s')
      out[name] = { before, after: delay(g) }
      g.remove()
    }
    return out
  })
  check('--d-extra adds to a tier delay', Math.abs(extra.tier.after - extra.tier.before - 1) < 0.01, JSON.stringify(extra.tier))
  check('--d-extra adds to a wait delay and keeps the wait', Math.abs(extra.wait.after - extra.wait.before - 1) < 0.01 && extra.wait.before > 0.7, JSON.stringify(extra.wait))

  // A held connector that a replay draws again leaves after the draw, not after a fade.
  const replay = await page.evaluate(() => {
    const s = document.querySelector('svg.bespoke-marp-active section')
    const mk = (style) => {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g')
      g.setAttribute('data-at', '0')
      g.setAttribute('data-until', '1')
      g.setAttribute('data-hold', '1')
      g.setAttribute('style', style)
      s.querySelector('svg').appendChild(g)
      const d = parseFloat(getComputedStyle(g).transitionDelay)
      g.remove()
      return d
    }
    return { fade: mk('--to:2'), draw: mk('--to:2;--to-dur:var(--m-draw)') }
  })
  check('a held part leaves after a fade by default', Math.abs(replay.fade - (2 * 0.7 + 0.45)) < 0.01, JSON.stringify(replay))
  check('a held connector leaves after the draw of its replay', Math.abs(replay.draw - (2 * 0.7 + 0.7)) < 0.01, JSON.stringify(replay))

  // Stagger slide (10): plain data-at items still step; g.st groups fade
  // element by element, also above step 6; stepping back does not replay.
  const st = () => page.evaluate(() => {
    const s = document.querySelector('svg.bespoke-marp-active section')
    const op = (e) => getComputedStyle(e).opacity
    const d = s.querySelector('.draw')
    return {
      id: s.id, step: s.dataset.step, dir: s.dataset.motionDir || '',
      items: [...s.querySelectorAll('li[data-at]')].map(op).join(','),
      groups: [...s.querySelectorAll('g.st')].map((g) => [...g.children].map(op).join('/')).join(','),
      anim: getComputedStyle(d).animationName, cls: d.getAttribute('class'),
    }
  })
  await page.keyboard.press('End')
  for (let i = 0; i < SLIDES_AFTER_10; i++) await page.keyboard.press('ArrowLeft')
  for (let i = 0; i < LAST_SLIDE_STEPS; i++) await page.keyboard.press('ArrowLeft')
  await wait(1200)
  let g = await st()
  check('stagger step 0 hides plain items and groups', g.id === '10' && g.step === '0' && g.items === '0,0' && g.groups === '0/0,0,0,0', JSON.stringify(g))
  check('draw joins the scoped figure class', /^\S+_wire draw$/.test(g.cls), g.cls)
  await page.keyboard.press('ArrowRight')
  await wait(1200)
  g = await st()
  check('stagger step 1', g.step === '1' && g.items === '1,0' && g.groups === '1/1,0,0,0', JSON.stringify(g))
  await page.keyboard.press('ArrowRight')
  await wait(100)
  g = await st()
  check('stagger step 2 draws its link', g.step === '2' && g.dir === 'fwd' && g.anim === 'm-draw', JSON.stringify(g))
  await page.screenshot({ path: path.join(shots, 'stagger-mid.png') })
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight')
  await wait(1200)
  g = await st()
  check('stagger step 6 keeps the step 7 group and item hidden', g.step === '6' && g.items === '1,0' && g.groups === '1/1,1,1,0', JSON.stringify(g))
  await page.keyboard.press('ArrowRight')
  await wait(1200)
  g = await st()
  check('stagger step 7', g.step === '7' && g.items === '1,1' && g.groups === '1/1,1,1,1', JSON.stringify(g))
  await page.screenshot({ path: path.join(shots, 'stagger-end.png') })
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowLeft')
  await wait(100)
  g = await st()
  check('stepping back to step 2 does not replay its draw', g.step === '2' && g.dir === 'back' && g.anim === 'none', JSON.stringify(g))
  await wait(1200)
  g = await st()
  check('stepping back to step 2 hides later steps', g.items === '1,0' && g.groups === '1/1,1,1,0', JSON.stringify(g))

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

  // Interactive slides (11: a dial with a poster, 12: a counter without one).
  const ix = () => page.evaluate(() => {
    const sec = document.querySelector('svg.bespoke-marp-active section')
    const root = document.querySelector('[data-interactive="dial"]')
    const cv = root.querySelector('canvas')
    return { slide: sec.id, ...root.dataset, angle: Number(cv.dataset.angle), lastDx: cv.dataset.lastDx, dirAttr: root.closest('section').dataset.motionDir || '' }
  })
  const gotoSlide = async (n) => { await page.evaluate((k) => { location.hash = '#' + k }, n); await wait(500) }
  const canvasRect = () => page.evaluate(() => { const r = document.querySelector('[data-interactive="dial"] canvas').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })
  const dragBy = async (fx0, fx1) => {
    const r = await canvasRect()
    const y = r.y + r.h / 2
    await page.mouse.move(r.x + r.w * fx0, y)
    await page.mouse.down()
    const a0 = (await ix()).angle
    for (let i = 1; i <= 10; i++) await page.mouse.move(r.x + r.w * (fx0 + ((fx1 - fx0) * i) / 10), y)
    await page.mouse.up()
    return { a0, a1: (await ix()).angle, w: r.w }
  }

  // Earlier checks walked through slides 11 and 12, so count from here; the
  // dial has been visited, so each entry from here on also resets it.
  await gotoSlide(10)
  const base = await ix()
  const rel = (v, k) => String(Number(v[k] || 0) - Number(base[k] || 0))
  await gotoSlide(11)
  await wait(500)
  let x = await ix()
  check('interactive: the script ran unescaped', x.slide === '11' && x.ready === '1' && pageErrors.length === 0, JSON.stringify({ ready: x.ready, errors: pageErrors }))
  const inlined = await page.evaluate(() => {
    const t = document.querySelector('script[data-ix-src="c01.js"]')
    return t ? { lt: t.textContent.includes('i < TICKS'), gt: t.textContent.includes('=> {'), esc: t.textContent.includes('&lt;'), srcAttr: t.hasAttribute('src') } : null
  })
  check('interactive: an HTML comment opener in the source survives the inlining', x.re === 'true', String(x.re))
  check('interactive: the component file is inlined verbatim', inlined && inlined.lt && inlined.gt && !inlined.esc && !inlined.srcAttr, JSON.stringify(inlined))
  check('interactive: enter fired once, forward, and the frame loop runs', rel(x, 'enters') === '1' && x.dir === 'fwd' && x.dirAttr === 'fwd' && Number(x.frames) > Number(base.frames || 0) + 5, JSON.stringify(x))
  await page.screenshot({ path: path.join(shots, 'interactive-enter.png') })

  // leave: the hook fires and the frame loop stops
  await page.keyboard.press('ArrowLeft')
  await wait(300)
  x = await ix()
  const framesAtLeave = Number(x.frames)
  await wait(400)
  const framesLater = Number((await ix()).frames)
  check('interactive: leave fired and the frame loop stopped', x.slide === '10' && rel(x, 'leaves') === '1' && framesLater === framesAtLeave, JSON.stringify({ leaves: rel(x, 'leaves'), framesAtLeave, framesLater }))
  // re-entry forward: reset, then enter; the dial is back in its start state
  await page.keyboard.press('ArrowRight')
  await wait(300)
  x = await ix()
  check('interactive: re-entry resets, then enters', x.slide === '11' && rel(x, 'resets') === '2' && rel(x, 'enters') === '2' && x.dir === 'fwd' && x.angle > 1.29 && x.angle < 1.7, JSON.stringify(x))
  await page.keyboard.press('ArrowRight')
  await wait(300)
  await page.keyboard.press('ArrowLeft')
  await wait(300)
  x = await ix()
  check('interactive: entering from the next slide is data-motion-dir back', x.slide === '11' && x.dir === 'back' && x.dirAttr === 'back' && rel(x, 'enters') === '3', JSON.stringify(x))
  const dials = await page.evaluate(() => { const r = document.querySelector('[data-interactive="counter"]'); return { ready: r.dataset.ready, mounts: r.dataset.mounts, scripts: document.querySelectorAll('script[data-ix-src="c02.js"]').length } })
  check('interactive: a second component on another slide is mounted', dials.ready === '1')
  check('interactive: a file listed twice mounts each element once', dials.scripts === 2 && dials.mounts === '1', JSON.stringify(dials))

  // the overview runs no hooks
  const ov0 = await ix()
  await page.evaluate(() => { document.body.dataset.bespokeView = 'overview' })
  await page.keyboard.press('ArrowRight')
  await wait(300)
  await page.keyboard.press('ArrowLeft')
  await wait(300)
  const ov1 = await ix()
  await page.evaluate(() => { document.body.dataset.bespokeView = '' })
  await wait(200)
  check('interactive: no hook runs in the overview', ov1.enters === ov0.enters && ov1.leaves === ov0.leaves && ov1.resets === ov0.resets, JSON.stringify({ ov0: [ov0.enters, ov0.leaves], ov1: [ov1.enters, ov1.leaves] }))
  // the real overview is the same page in an iframe with ?view=overview
  const ovPage = await browser.newPage()
  await ovPage.setViewport({ width: 1280, height: 720 })
  await ovPage.goto('file://' + html + '?view=overview#11')
  await wait(1200)
  const ovState = await ovPage.evaluate(() => ({ view: document.body.dataset.bespokeView, enters: document.querySelector('[data-interactive="dial"]').dataset.enters || '0', frames: document.querySelector('[data-interactive="dial"]').dataset.frames || '0' }))
  await ovPage.close()
  check('interactive: the overview document runs no component', ovState.view === 'overview' && ovState.enters === '0' && ovState.frames === '0', JSON.stringify(ovState))

  // drag: changes the canvas, not the slide; the delta is in canvas pixels at any scale
  const pixels = () => page.evaluate(() => document.querySelector('[data-interactive="dial"] canvas').toDataURL().length + ':' + document.querySelector('[data-interactive="dial"] canvas').toDataURL().slice(-40))
  await page.screenshot({ path: path.join(shots, 'interactive-before-drag.png') })
  const before = await pixels()
  const preDrag = await ix()
  const d1 = await dragBy(0.3, 0.6)
  await page.screenshot({ path: path.join(shots, 'interactive-after-drag.png') })
  x = await ix()
  const want1 = 0.3 * 600 * 0.01
  check('interactive: a drag turns the dial by the canvas distance', Math.abs(d1.a1 - d1.a0 - want1) < 0.02, JSON.stringify({ d: d1.a1 - d1.a0, want: want1 }))
  check('interactive: a drag does not change the slide', x.slide === '11' && rel(x, 'leaves') === rel(preDrag, 'leaves'), JSON.stringify({ slide: x.slide, leaves: x.leaves }))
  check('interactive: a drag changes the canvas', (await pixels()) !== before)
  await page.setViewport({ width: 640, height: 360 })
  await wait(500)
  const d2 = await dragBy(0.3, 0.6)
  await page.setViewport({ width: 1280, height: 720 })
  await wait(500)
  check('interactive: a scaled slide gives the same delta', Math.abs(d2.a1 - d2.a0 - want1) < 0.02 && d2.w < 400, JSON.stringify({ d: d2.a1 - d2.a0, want: want1, w: d2.w }))

  // keys
  await page.focus('[data-interactive="dial"]')
  const aKey = (await ix()).angle
  await page.keyboard.press('ArrowRight')
  await wait(300)
  x = await ix()
  check('interactive: a focused component keeps the keys it asked for', x.slide === '11' && Math.abs(x.angle - aKey - 0.1) < 0.001, JSON.stringify({ slide: x.slide, d: x.angle - aKey }))
  await page.mouse.click(20, 20) // outside the component
  await page.keyboard.press('ArrowLeft')
  await wait(300)
  x = await ix()
  check('interactive: a click outside gives the arrows back to the deck', x.slide === '10', x.slide)
  await page.keyboard.press('ArrowRight')
  await wait(300)
  const r0 = await canvasRect()
  await page.mouse.click(r0.x + r0.w / 2, r0.y + r0.h / 2) // focus by pointer
  await page.keyboard.press('ArrowRight')
  await wait(200)
  x = await ix()
  check('interactive: a click on the component focuses it and the arrow turns the dial', x.slide === '11' && x.angle !== d2.a1, JSON.stringify({ slide: x.slide }))
  const btn = await page.$('[data-act="align"]')
  const bb = await btn.boundingBox()
  await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2)
  await wait(200)
  x = await ix()
  check('interactive: a button works by pointer', x.clicks === '1' && x.angle === 0, JSON.stringify({ clicks: x.clicks, angle: x.angle }))
  await page.screenshot({ path: path.join(shots, 'interactive-aligned.png') })
  await page.keyboard.press('ArrowLeft')
  await wait(300)
  x = await ix()
  check('interactive: after a button click the arrows move the slide', x.slide === '10', x.slide)
  await page.keyboard.press('ArrowRight')
  await wait(300)
  await page.focus('[data-act="align"]')
  await page.keyboard.press('Space')
  await wait(200)
  x = await ix()
  check('interactive: Space on a focused button presses it, not the slide', x.slide === '11' && x.clicks === '2', JSON.stringify({ slide: x.slide, clicks: x.clicks }))
  await page.mouse.click(20, 20)
  const tk = await page.$('[data-act="ticks"]')
  const tb = await tk.boundingBox()
  await page.mouse.click(tb.x + tb.width / 2, tb.y + tb.height / 2)
  const pressed = await page.evaluate(() => document.querySelector('[data-act="ticks"]').getAttribute('aria-pressed'))
  check('interactive: the toggle sets aria-pressed', pressed === 'false', pressed)
  await page.mouse.click(tb.x + tb.width / 2, tb.y + tb.height / 2)
  // a text field keeps its focus when clicked
  await gotoSlide(12)
  await wait(300)
  const fld = await page.$('[data-act="field"]')
  const fb = await fld.boundingBox()
  await page.mouse.click(fb.x + fb.width / 2, fb.y + fb.height / 2)
  await page.keyboard.type('ab')
  const typed = await page.evaluate(() => ({ v: document.querySelector('[data-act="field"]').value, f: document.activeElement.dataset.act }))
  check('interactive: a clicked text field keeps its focus', typed.v === 'ab' && typed.f === 'field', JSON.stringify(typed))
  await page.mouse.click(20, 20)
  await gotoSlide(11)
  // keyboard focus shows a ring on the control kit
  await page.focus('[data-act="align"]')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  const ring = await page.evaluate(() => { const e = document.activeElement; return e && e.matches(':focus-visible') ? getComputedStyle(e).outlineStyle : 'none' })
  await page.mouse.click(20, 20)
  check('interactive: keyboard focus draws a ring', ring === 'solid' || ring === 'auto', ring)

  // Three captions in a row (slide 14): the middle one waits and is itself covered. On every back step the
  // leaving caption starts at once and no two captions show together, including one press over two steps.
  // Step forward `forward` times, wait for the slide to settle, then press back `presses` times and
  // sample every frame.
  const sampleBack = async (forward, presses) => {
    await page.evaluate(() => { location.hash = '#13' })
    await wait(500)
    await page.evaluate(() => { location.hash = '#14'; if (document.activeElement) document.activeElement.blur() })
    await wait(500)
    for (let i = 0; i < forward; i++) await page.keyboard.press('ArrowRight')
    await wait(3500)
    await page.evaluate(() => {
      const s = document.querySelector('svg.bespoke-marp-active section')
      const find = (t) => [...s.querySelectorAll('g.st')].find((g) => g.textContent.trim() === t)
      const caps = ['One', 'Two', 'Three'].map(find)
      const op = (e) => Number(getComputedStyle(e).opacity)
      window.__cap3 = []
      const t0 = performance.now()
      const tick = () => {
        window.__cap3.push({ t: performance.now() - t0, o: caps.map(op), dir: s.getAttribute('data-motion-dir'), step: s.getAttribute('data-step') })
        if (performance.now() - t0 < 2200) requestAnimationFrame(tick)
      }
      tick()
    })
    await wait(100)
    for (let i = 0; i < presses; i++) await page.keyboard.press('ArrowLeft')
    await wait(2300)
    const fr = await page.evaluate(() => window.__cap3)
    const first = fr.find((f) => f.dir === 'back')
    const frames = first ? fr.slice(fr.indexOf(first)) : []
    const t1 = frames.length ? frames[0].t : 0
    let overlap = 0
    for (const f of frames) for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) overlap = Math.max(overlap, Math.min(f.o[a], f.o[b]))
    // when a caption first dips below 0.9
    const start = (i) => { const m = frames.find((f) => f.o[i] < 0.9); return m ? m.t - t1 : null }
    return { frames: frames.length, overlap, start: [0, 1, 2].map(start), end: frames[frames.length - 1].o, step: frames[frames.length - 1].step }
  }
  // [name, forward presses, back presses, leaving captions, caption that must be shown at the end]
  for (const [name, fwd, presses, leaving, shown] of [['2 to 1', 2, 1, [2], 1], ['1 to 0', 1, 1, [1], 0], ['2 to 0', 2, 2, [1, 2], 0]]) {
    const r = await sampleBack(fwd, presses)
    const slow = leaving.filter((i) => r.start[i] === null || r.start[i] > 100)
    check(`three captions, back ${name}: never two visible`, r.frames > 30 && r.overlap < 0.02, `${r.frames} frames, most overlap ${r.overlap.toFixed(2)}`)
    check(`three captions, back ${name}: each leaving caption starts at once`, slow.length === 0, `starts ${JSON.stringify(r.start.map((v) => (v === null ? null : Math.round(v))))} ms`)
    check(`three captions, back ${name}: the earlier caption has returned`, r.end[shown] > 0.98 && r.end.filter((v) => v > 0.02).length === 1, JSON.stringify({ end: r.end, step: r.step }))
  }

  // A keyed box (slide 15) takes a new colour and a new label in one step. On a step back the box must stay
  // covered: the held old copy and the new copy never leave a gap, and the two labels never show together.
  await page.evaluate(() => { location.hash = '#14' })
  await wait(500)
  await page.evaluate(() => { location.hash = '#15'; if (document.activeElement) document.activeElement.blur() })
  await wait(500)
  await page.keyboard.press('ArrowRight')
  await wait(3500)
  await page.evaluate(() => {
    const s = document.querySelector('svg.bespoke-marp-active section')
    const rects = [...s.querySelectorAll('g.st rect')]
    const oldBox = rects.find((r) => r.getAttribute('fill') === '#3b6e8f')
    const newBox = rects.find((r) => r.getAttribute('fill') === '#8f3b4e')
    const label = (t) => [...s.querySelectorAll('g.st')].find((g) => g.textContent.trim() === t)
    const [oldLab, newLab] = [label('Draft'), label('Final')]
    const op = (e) => Number(getComputedStyle(e).opacity)
    // opacity of the drawn thing: the group and the shape inside it multiply
    const eff = (e) => op(e) * op(e.closest('g.st'))
    window.__kb = []
    const t0 = performance.now()
    const tick = () => {
      window.__kb.push({ t: performance.now() - t0, dir: s.getAttribute('data-motion-dir'), ob: eff(oldBox), nb: eff(newBox), ol: op(oldLab), nl: op(newLab) })
      if (performance.now() - t0 < 2200) requestAnimationFrame(tick)
    }
    tick()
  })
  await wait(100)
  await page.keyboard.press('ArrowLeft')
  await wait(2300)
  const kbAll = await page.evaluate(() => window.__kb)
  const kbFirst = kbAll.find((f) => f.dir === 'back')
  const kb = kbFirst ? kbAll.slice(kbAll.indexOf(kbFirst)) : []
  const kbCover = Math.min(...kb.map((f) => 1 - (1 - f.ob) * (1 - f.nb)))
  const kbLabels = Math.max(...kb.map((f) => Math.min(f.ol, f.nl)))
  check('keyed box repaint, step back: the box is always covered', kb.length > 30 && kbCover >= 0.85, `${kb.length} frames, lowest combined opacity ${kbCover.toFixed(2)}`)
  check('keyed box repaint, step back: the two labels never overlap', kb.length > 30 && kbLabels < 0.02, `most overlap ${kbLabels.toFixed(2)}`)
  check('keyed box repaint, step back: the old box and label have returned', kb.length > 30 && kb[kb.length - 1].ob > 0.98 && kb[kb.length - 1].nb < 0.02 && kb[kb.length - 1].ol > 0.98 && kb[kb.length - 1].nl < 0.02, JSON.stringify(kb[kb.length - 1]))

  // Print media: every stepped slide at its last step, video swapped for its still.
  await page.emulateMediaType('print')
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
  const pr = await page.evaluate(() => ({
    steps: [...document.querySelectorAll('section[data-steps]')].map((s) => s.dataset.step + '/' + s.dataset.steps).join(' '),
    video: getComputedStyle(document.querySelector('video[data-motion-video]')).display,
    still: getComputedStyle(document.querySelector('img.motion-poster')).display,
  }))
  check('beforeprint sets last step', pr.steps === '3/3 2/2 3/3 1/1 1/1 7/7 1/1 1/1 2/2 1/1 1/1 1/1 1/1 1/1 1/1 1/1 1/1 1/1 1/1 1/1 1/1 1/1', pr.steps)
  const untilPrint = await page.evaluate(() =>
    [...document.querySelectorAll('section[id="7"] [data-at], section[id="7"] [data-until]')].map((e) => getComputedStyle(e).opacity).join(','))
  check('print final state applies data-until', untilPrint === '0,0,1', untilPrint)
  check('print swaps video for still', pr.video === 'none' && pr.still === 'block', JSON.stringify(pr))
  const ixPrint = await page.evaluate(() => {
    const root = document.querySelector('[data-interactive="dial"]')
    const d = (e) => getComputedStyle(e).display
    return { poster: d(root.querySelector('img.ix-poster')), canvas: d(root.querySelector('canvas')), controls: d(document.querySelector('.ix-controls')), counter: d(document.querySelector('[data-interactive="counter"] button')) }
  })
  check('print shows the poster of an interactive component and hides its controls', ixPrint.poster === 'block' && ixPrint.canvas === 'none' && ixPrint.controls === 'none' && ixPrint.counter !== 'none', JSON.stringify(ixPrint))

  // record.cjs: the recording holds the slide's entry and step 0, with no
  // wait for the navigation bar, and one file per slide.
  const rec = path.join(deck, 'output', 'rec')
  fs.rmSync(rec, { recursive: true, force: true })
  const t0 = Date.now()
  const recOut = require('child_process').execFileSync('node', [path.join(deck, '..', '..', 'motion-tools', 'record.cjs'), html, rec, '9'], {
    encoding: 'utf8', env: { ...process.env, HOLD: '300', STEP0: '600', LEAD: '900' },
  })
  const took = (Date.now() - t0) / 1000
  const entered = Number((recOut.match(/entered at ([\d.]+) s/) || [])[1])
  check('record.cjs writes the slide and logs its entry time', fs.existsSync(path.join(rec, 's09.webm')) && entered >= 0.9 && entered < 1.8, recOut.trim())
  const heldAll = (recOut.match(/steps held ([\d. ]+) s/) || [, ''])[1].trim().split(/\s+/).reduce((a, b) => a + (Number(b) || 0), 0)
  check('record.cjs does not wait 2.6 s before recording', took - heldAll < 6, `${took.toFixed(1)} s, of which ${heldAll.toFixed(1)} s held`)
  // The chain slide's last part starts 3.5 s into its step; HOLD is 0.3 s, so
  // only the wait for running animations can hold the step that long.
  const held = Number((recOut.match(/steps held ([\d.]+)/) || [])[1])
  check('record.cjs holds a step until its animations have finished', held >= 4.5 && held < 8, recOut.trim())

  // Entering a stepped slide backwards for the first time shows its last step
  // at once: no part may fade between the step 0 state and the last state.
  // Slide 8 is loaded on its own, so slide 7 has never been shown.
  const back = await browser.newPage()
  await back.setViewport({ width: 1280, height: 720 })
  await back.goto('file://' + html + '#8')
  await back.evaluate(() => document.fonts.ready)
  await wait(800)
  await back.evaluate(() => {
    const s = document.querySelector('section[id="7"]')
    const ops = () => [...s.querySelectorAll('[data-at], [data-until]')].map((e) => Number(getComputedStyle(e).opacity))
    window.__enter = []
    // frames before the key press show the hidden slide: leave them out
    window.__pressed = false
    window.addEventListener('keydown', () => { window.__pressed = true }, true)
    const t0 = performance.now()
    const tick = () => {
      if (window.__pressed) window.__enter.push({ t: performance.now() - t0, step: s.dataset.step, ops: ops() })
      if (performance.now() - t0 < 1200) requestAnimationFrame(tick)
    }
    tick()
  })
  await back.keyboard.press('ArrowLeft')
  await wait(1500)
  const enter = await back.evaluate(() => window.__enter)
  const enteredFrames = enter.filter((f) => f.step === '3')
  const wrong = enteredFrames.filter((f) => f.ops.some((o) => o > 0.02 && o < 0.98) || f.ops.join() !== '0,0,1')
  check('entering backwards shows the last step at once', enteredFrames.length > 10 && wrong.length === 0, `${wrong.length} of ${enteredFrames.length} frames differ, first ${JSON.stringify(wrong[0])}`)
  await back.close()

  // The same through a link to the slide (location.hash), which enters at
  // step 0: the slide has never been shown, so it still carries the final
  // state of the build and must not fade from it.
  const jump = await browser.newPage()
  await jump.setViewport({ width: 1280, height: 720 })
  await jump.goto('file://' + html + '#8')
  await jump.evaluate(() => document.fonts.ready)
  await wait(800)
  await jump.evaluate(() => {
    const s = document.querySelector('section[id="7"]')
    window.__jump = []
    const t0 = performance.now()
    const tick = () => {
      window.__jump.push({ step: s.dataset.step, ops: [...s.querySelectorAll('[data-at], [data-until]')].map((e) => Number(getComputedStyle(e).opacity)).join() })
      if (performance.now() - t0 < 1200) requestAnimationFrame(tick)
    }
    tick()
    location.hash = '#7'
  })
  await wait(1500)
  const jumped = await jump.evaluate(() => window.__jump)
  const at0 = jumped.filter((f) => f.step === '0')
  const flash = at0.filter((f) => f.ops !== '1,0,0')
  check('entering by link shows step 0 without fading from the final step', at0.length > 10 && flash.length === 0, `${flash.length} of ${at0.length} frames differ, first ${JSON.stringify(flash[0])}`)
  await jump.close()

  // A stepped slide whose step changes while it is off screen (a link or
  // reload on a later slide, then a key press or a jump within a second)
  // snaps to the new step: the fades must not run off screen and show at
  // entry. Slide 8 has a part with a tier delay of 1.4 s, so a change that
  // animates off screen is still visible when the slide is entered.
  const sample = (pg, ms) => pg.evaluate((ms) => new Promise((resolve) => {
    const out = []
    const t0 = performance.now()
    const tick = () => {
      const svg = document.querySelector('svg.bespoke-marp-active')
      const s = svg && svg.querySelector('section')
      if (s && s.id === '8') out.push({ t: Math.round(performance.now() - t0), step: s.dataset.step, ops: [...s.querySelectorAll('[data-at], [data-until]')].map((e) => Number(getComputedStyle(e).opacity).toFixed(2)).join() })
      if (performance.now() - t0 < ms) requestAnimationFrame(tick); else resolve(out)
    }
    tick()
  }), ms)

  // Backward jump: load on slide 9, press Left at once. Slide 8 is entered on
  // its last step with link and target drawn and the grey box gone.
  const bj = await browser.newPage()
  await bj.setViewport({ width: 1280, height: 720 })
  await bj.goto('file://' + html + '#9')
  await bj.evaluate(() => document.fonts.ready)
  const bjSamples = sample(bj, 2500)
  await wait(100)
  await bj.keyboard.press('ArrowLeft')
  const bjFrames = (await bjSamples).filter((f) => f.step === '1')
  const bjWrong = bjFrames.filter((f) => f.ops !== '1.00,1.00,0.00')
  check('backward jump to a stepped slide shows its last step at once', bjFrames.length > 20 && bjWrong.length === 0, `${bjWrong.length} of ${bjFrames.length} frames differ, first ${JSON.stringify(bjWrong[0])}`)
  await bj.close()

  // Forward jump: load on slide 9, jump to slide 7 by link, then step forward
  // into slide 8. Slide 8 still holds step 1 from the load, and is entered at
  // step 0: its parts are hidden and the grey box present from the first frame.
  const fj = await browser.newPage()
  await fj.setViewport({ width: 1280, height: 720 })
  await fj.goto('file://' + html + '#9')
  await fj.evaluate(() => document.fonts.ready)
  await wait(2500)
  await fj.evaluate(() => { location.hash = '#7' })
  await wait(300)
  const fjSamples = sample(fj, 4500)
  for (let i = 0; i < 4; i++) await fj.keyboard.press('ArrowRight') // slide 7 steps 1..3, then slide 8
  const fjFrames = (await fjSamples).filter((f) => f.step === '0')
  const fjWrong = fjFrames.filter((f) => f.ops !== '0.00,0.00,1.00')
  check('forward entry after a jump shows step 0 without a fade out', fjFrames.length > 20 && fjWrong.length === 0, `${fjWrong.length} of ${fjFrames.length} frames differ, first ${JSON.stringify(fjWrong[0])}`)
  await wait(500)
  const stepSamples = sample(fj, 3000)
  await fj.keyboard.press('ArrowRight')
  const stepFrames = (await stepSamples).filter((f) => f.step === '1')
  const mid = stepFrames.filter((f) => { const o = Number(f.ops.split(',')[1]); return o > 0.05 && o < 0.95 })
  const lastOps = stepFrames.length ? stepFrames[stepFrames.length - 1].ops : ''
  check('arrow-key stepping still fades its parts in', mid.length >= 3 && lastOps === '1.00,1.00,0.00', `${mid.length} mid frames of ${stepFrames.length}, last ${lastOps}`)
  await fj.close()

  // A hash jump from a slide on a later step must show the target at step 0 at
  // once. Bespoke gives the target the source's step count for a moment and then
  // resets it; the reset is part of the entry and must not fade.
  const opsOf = (id) => `[...document.querySelector('section[id="${id}"]').querySelectorAll('[data-at], [data-until]')].map((e) => Number(getComputedStyle(e).opacity).toFixed(2)).join()`
  const traceJump = (pg, id, jumpTo, ms) => pg.evaluate((id, jumpTo, ms, opsSrc) => new Promise((resolve) => {
    const s = document.querySelector('section[id="' + id + '"]')
    const ops = new Function('return ' + opsSrc)
    const out = []
    const t0 = performance.now()
    const tick = () => {
      out.push({ t: Math.round(performance.now() - t0), step: s.dataset.step, ops: ops() })
      if (performance.now() - t0 < ms) requestAnimationFrame(tick); else resolve(out)
    }
    tick()
    if (jumpTo) location.hash = '#' + jumpTo
  }), id, jumpTo, ms, opsOf(id))
  const midFrames = (frames) => frames.filter((f) => f.ops.split(',').some((o) => Number(o) > 0.02 && Number(o) < 0.98))
  // [source slide, steps pressed there, target slide, target ops at step 0]
  const jumps = [
    ['2', 3, '3', '0.00,0.00'], // forward, from step 3
    ['10', 4, '3', '0.00,0.00'], // forward in the deck, from step 4 (backward in the deck: below)
    ['3', 2, '2', '0.00,0.00'], // to an earlier slide
    ['10', 4, '8', '0.00,0.00,1.00'], // to an earlier slide, from step 4
    ['9', 1, '8', '0.00,0.00,1.00'], // to the slide before, from its only step
    ['2', 0, '3', '0.00,0.00'], // from step 0
  ]
  for (const [from, presses, to, want] of jumps) {
    const jp = await browser.newPage()
    await jp.setViewport({ width: 1280, height: 720 })
    await jp.goto('file://' + html + '#' + from)
    await jp.evaluate(() => document.fonts.ready)
    await wait(600)
    for (let i = 0; i < presses; i++) { await jp.keyboard.press('ArrowRight'); await wait(150) }
    await wait(1500)
    const fr = await traceJump(jp, to, to, 1500)
    const bad = midFrames(fr)
    const last = fr[fr.length - 1]
    check(`hash jump ${from} (${presses} steps) to ${to} shows step 0 at once`, fr.length > 20 && bad.length === 0 && last.step === '0' && last.ops === want, `${bad.length} mid frames of ${fr.length}, first ${JSON.stringify(bad[0])}, last ${JSON.stringify(last)}`)
    // the first key press after the entry still fades
    await wait(300)
    const stepped = traceJump(jp, to, null, 1800)
    await jp.keyboard.press('ArrowRight')
    const sf = await stepped
    check(`key stepping on ${to} after a jump from ${from} still fades`, midFrames(sf).length >= 3, `${midFrames(sf).length} mid frames of ${sf.length}`)
    await jp.close()
  }

  // A step taken by key right after an entry by key still fades: the snap is
  // keyed on the hash change, not on a time after the entry.
  const qk = await browser.newPage()
  await qk.setViewport({ width: 1280, height: 720 })
  await qk.goto('file://' + html + '#2')
  await qk.evaluate(() => document.fonts.ready)
  await wait(600)
  for (let i = 0; i < 3; i++) { await qk.keyboard.press('ArrowRight'); await wait(150) }
  await wait(1500)
  const quick = traceJump(qk, '3', null, 1800)
  await qk.keyboard.press('ArrowRight') // slide 3, step 0
  await wait(30)
  await qk.keyboard.press('ArrowRight') // slide 3, step 1
  const qf = await quick
  check('a second key press 30 ms after an entry by key still fades', midFrames(qf).length >= 3, `${midFrames(qf).length} mid frames of ${qf.length}`)
  await qk.close()

  // The reset after a jump arrives late on a slow machine: still no fade.
  const th = await browser.newPage()
  await th.setViewport({ width: 1280, height: 720 })
  await th.goto('file://' + html + '#2')
  await th.evaluate(() => document.fonts.ready)
  await wait(600)
  for (let i = 0; i < 3; i++) { await th.keyboard.press('ArrowRight'); await wait(150) }
  await wait(1500)
  const cdp = await th.createCDPSession()
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 40 })
  const thf = await traceJump(th, '3', '3', 3000)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
  const thMid = midFrames(thf)
  check('a hash jump under 40x CPU throttling shows step 0 at once', thf.length > 5 && thMid.length === 0 && thf[thf.length - 1].ops === '0.00,0.00', `${thMid.length} mid frames of ${thf.length}, first ${JSON.stringify(thMid[0])}`)
  await th.close()

  // Reload on a later step (the step stays in the address): it shows that step from its first frame, with no fade.
  const rl = await browser.newPage()
  await rl.setViewport({ width: 1280, height: 720 })
  await rl.goto('file://' + html + '#3')
  await rl.evaluate(() => document.fonts.ready)
  await wait(600)
  await rl.keyboard.press('ArrowRight')
  await wait(1200)
  await rl.evaluateOnNewDocument(() => {
    window.__rl = []
    const tick = () => {
      const s = document.querySelector('section[id="3"]')
      if (s && s.dataset.step !== undefined) window.__rl.push({ step: s.dataset.step, ops: [...s.querySelectorAll('[data-at], [data-until]')].map((e) => Number(getComputedStyle(e).opacity).toFixed(2)).join() })
      if (performance.now() < 2500) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  await rl.reload()
  await wait(2800)
  const rlFrames = (await rl.evaluate(() => window.__rl)).filter((f) => f.step !== undefined)
  const rlLast = rlFrames[rlFrames.length - 1]
  const rlMid = midFrames(rlFrames)
  check('reload on a later slide shows its step at once', rlFrames.length > 20 && rlMid.length === 0 && rlLast.step === '1' && rlLast.ops === '1.00,0.00', `${rlMid.length} mid frames of ${rlFrames.length}, last ${JSON.stringify(rlLast)}`)
  await rl.close()

  // The overview document shows every slide at once: no slide fades there.
  const ovj = await browser.newPage()
  await ovj.setViewport({ width: 1280, height: 720 })
  await ovj.goto('file://' + html + '?view=overview#2')
  await ovj.evaluate(() => document.fonts.ready)
  await wait(500)
  const ovFrames = await traceJump(ovj, '3', null, 1200)
  const ovMid = midFrames(ovFrames)
  check('the overview document shows no fade', ovFrames.length > 20 && ovMid.length === 0, `${ovMid.length} mid frames of ${ovFrames.length}, first ${JSON.stringify(ovMid[0])}`)
  await ovj.close()

  // A part with data-move shows its earlier state at once on a step back,
  // whatever transition a deck rule gives it and wherever that rule stands
  // against the engine rule. Slide 2's first box is marked as a part that moves
  // and a per-figure rule more specific than the engine's is put before the
  // engine CSS in one run and after it in the other.
  for (const where of ['before', 'after']) {
    const mv = await browser.newPage()
    await mv.setViewport({ width: 1280, height: 720 })
    await mv.goto('file://' + html + '#2')
    await mv.evaluate(() => document.fonts.ready)
    await mv.evaluate((where) => {
      const st = document.createElement('style')
      st.textContent = 'section[data-steps][data-step] svg [data-move], section[data-steps][data-step] [data-move] { transition: transform 1s ease .7s; }'
      if (where === 'before') document.head.prepend(st); else document.head.append(st)
      document.querySelector('section[id="2"] .f00-box').setAttribute('data-move', '1')
    }, where)
    await wait(300)
    for (let i = 0; i < 3; i++) { await mv.keyboard.press('ArrowRight'); await wait(150) }
    await wait(2500)
    const tf = () => mv.evaluate(() => getComputedStyle(document.querySelector('section[id="2"] .f00-box')).transform)
    const atStep3 = await tf()
    const back = mv.evaluate(() => new Promise((resolve) => {
      const g = document.querySelector('section[id="2"] .f00-box')
      const out = []
      const t0 = performance.now()
      const tick = () => {
        out.push({ t: Math.round(performance.now() - t0), tf: getComputedStyle(g).transform })
        if (performance.now() - t0 < 2200) requestAnimationFrame(tick); else resolve(out)
      }
      tick()
    }))
    await mv.keyboard.press('ArrowLeft')
    const bf = await back
    const dirNow = await mv.evaluate(() => document.querySelector('section[id="2"]').dataset.motionDir)
    const slow = bf.filter((f) => f.t > 150 && f.tf !== 'none')
    check(`a data-move part snaps back with a deck transition ${where} the engine rule`, atStep3 !== 'none' && dirNow === 'back' && bf.length > 20 && slow.length === 0, `step 3 ${atStep3}, ${slow.length} of ${bf.length} frames still moved, first ${JSON.stringify(slow[0])}`)
    // a forward step still runs the deck's transition
    const fwd = mv.evaluate(() => new Promise((resolve) => {
      const g = document.querySelector('section[id="2"] .f00-box')
      const out = []
      const t0 = performance.now()
      const tick = () => {
        out.push(getComputedStyle(g).transform)
        if (performance.now() - t0 < 2200) requestAnimationFrame(tick); else resolve(out)
      }
      tick()
    }))
    await mv.keyboard.press('ArrowRight')
    const ff = await fwd
    const xs = ff.map((t) => (t === 'none' ? 0 : Number(t.replace(/^matrix\(|\)$/g, '').split(',')[4])))
    check(`a forward step still animates a data-move part (${where})`, xs.some((x) => x > 5 && x < 115), `x from ${Math.min(...xs)} to ${Math.max(...xs)} in ${xs.length} frames`)
    await mv.close()
  }

  // A resent message (data-replay) is the same colour as the copy it draws
  // over, so the held old copy must show: it fades to a low opacity as the new
  // draw starts and leaves when the draw ends. The line never goes missing.
  const rp = await browser.newPage()
  await rp.setViewport({ width: 1280, height: 720 })
  await rp.goto('file://' + html + '#13')
  await rp.evaluate(() => document.fonts.ready)
  await wait(800)
  await rp.evaluate(() => {
    const s = document.querySelector('section[id="13"]')
    const old = s.querySelector('[data-until="1"][data-ghost]')
    const fresh = [...s.querySelectorAll('[data-at="1"]')].find((g) => g.querySelector('[data-replay]'))
    const path = fresh.querySelector('.draw')
    // the plain colour repaint: its old copy is held, never dimmed
    const plainOld = s.querySelector('[data-until="1"]:not([data-ghost])')
    const plainPath = [...s.querySelectorAll('[data-at="1"] .draw')].find((p) => !p.hasAttribute('data-replay'))
    window.__rp = []
    const t0 = performance.now()
    window.__rpStart = () => {
      const T = performance.now()
      const tick = () => {
        const oldOp = Number(getComputedStyle(old).opacity)
        const newOp = Number(getComputedStyle(fresh).opacity)
        const drawn = 1 - parseFloat(getComputedStyle(path).strokeDashoffset || '0')
        // ink along the line, tail to head: the new copy where it has drawn, the old copy elsewhere
        const alpha = []
        for (let i = 0; i < 20; i++) {
          const f = (i + 0.5) / 20
          const nw = f <= drawn ? newOp : 0
          alpha.push(1 - (1 - oldOp) * (1 - nw))
        }
        const plainDrawn = 1 - parseFloat(getComputedStyle(plainPath).strokeDashoffset || '0')
        window.__rp.push({ t: performance.now() - T, oldOp, newOp, drawn, alpha, plainOld: Number(getComputedStyle(plainOld).opacity), plainDrawn })
        if (performance.now() - T < 2500) requestAnimationFrame(tick)
      }
      tick()
    }
  })
  await rp.evaluate(() => window.__rpStart())
  await rp.keyboard.press('ArrowRight')
  await wait(2800)
  const rpf = await rp.evaluate(() => window.__rp)
  const during = rpf.filter((f) => f.drawn > 0.02 && f.drawn < 0.98)
  const rpCover = rpf.filter((f) => f.t > 50).map((f) => f.alpha.filter((a) => a >= 0.25).length / f.alpha.length)
  const minCover = Math.min(...rpCover)
  // the old copy dims while the new one draws: some frame shows both ends of the line differently
  const spread = Math.max(...during.map((f) => Math.max(...f.alpha) - Math.min(...f.alpha)))
  const midOld = during.map((f) => f.oldOp)
  const last = rpf[rpf.length - 1]
  check('a replayed connector draws over a visibly dimmed old copy', during.length > 10 && spread > 0.4 && Math.min(...midOld) < 0.5 && Math.min(...midOld) > 0.2, `${during.length} frames draw, spread ${spread.toFixed(2)}, old opacity ${Math.min(...midOld).toFixed(2)} to ${Math.max(...midOld).toFixed(2)}`)
  check('a replay never leaves the line uncovered', minCover > 0.9, `lowest cover ${minCover.toFixed(2)} over ${rpCover.length} frames`)
  check('the old copy of a replay has left when the draw has ended', last.oldOp < 0.02 && last.newOp > 0.98 && last.drawn > 0.99, JSON.stringify({ oldOp: last.oldOp, newOp: last.newOp, drawn: last.drawn }))
  // a plain colour repaint of a connector is no resend: its old copy holds at full opacity while the new colour draws over it
  const plainDuring = rpf.filter((f) => f.plainDrawn > 0.02 && f.plainDrawn < 0.98)
  check('a colour repaint of a connector holds its old copy at full opacity', plainDuring.length > 10 && Math.min(...plainDuring.map((f) => f.plainOld)) > 0.99 && rpf[rpf.length - 1].plainOld < 0.02, `${plainDuring.length} frames draw, old opacity ${Math.min(...plainDuring.map((f) => f.plainOld)).toFixed(2)} lowest, ${rpf[rpf.length - 1].plainOld} at the end`)
  await rp.close()

  // Outline shapes drawn with fill="none" (a rim, a bar, a closed outline, a line
  // the author marks data-connector="false") fade in with their step: no draw-on
  // in any frame. The one real connector on the slide still draws. Slide 16.
  const sh = await browser.newPage()
  await sh.setViewport({ width: 1280, height: 720 })
  await sh.goto('file://' + html + '#16')
  await sh.evaluate(() => document.fonts.ready)
  await wait(800)
  await sh.evaluate(() => {
    const s = document.querySelector('section[id="16"]')
    const eff = (e) => { let o = 1; for (let n = e; n && n !== s; n = n.parentElement) o *= Number(getComputedStyle(n).opacity); return o }
    const pick = { rim: 'path[d^="M60,100 A"]', bar: 'path[d="M60,278 H120"]', outline: 'path[d="M400,200 H500 V260 H400 Z"]', off: 'path[data-connector="false"]', conn: 'path[d="M320 90 L600 90"]' }
    window.__sh = []
    window.__shStart = () => {
      const T = performance.now()
      const tick = () => {
        const f = { t: performance.now() - T }
        for (const [k, sel] of Object.entries(pick)) {
          const el = s.querySelector(sel), cs = getComputedStyle(el)
          f[k] = { op: eff(el), dash: cs.strokeDasharray, anim: cs.animationName, off: parseFloat(cs.strokeDashoffset || '0'), draw: el.classList.contains('draw') }
        }
        window.__sh.push(f)
        if (performance.now() - T < 2500) requestAnimationFrame(tick)
      }
      tick()
    }
  })
  await sh.evaluate(() => window.__shStart())
  await sh.keyboard.press('ArrowRight')
  await wait(2800)
  const shf = await sh.evaluate(() => window.__sh)
  const shapes = ['rim', 'bar', 'outline', 'off']
  const drawn = shapes.filter((k) => shf.some((f) => f[k].draw || f[k].anim !== 'none' || f[k].dash !== 'none'))
  check('outline shapes appear without a draw-on', shf.length > 50 && drawn.length === 0, `${shf.length} frames, draw-on in: ${drawn.join(',') || 'none'}`)
  check('outline shapes fade in and end shown', shapes.every((k) => shf.some((f) => f[k].op > 0.05 && f[k].op < 0.95) && shf[shf.length - 1][k].op > 0.99), JSON.stringify(shapes.map((k) => shf[shf.length - 1][k].op)))
  check('the connector between two parts still draws', shf[0].conn.draw && shf.some((f) => f.conn.off > 0.05 && f.conn.off < 0.95) && shf[shf.length - 1].conn.off === 0, JSON.stringify(shf[shf.length - 1].conn))
  await sh.close()

  // A link added on the same step as either of its ends starts after both ends
  // have arrived: whenever a link's arrowhead shows (its draw has finished), both
  // ends are at least half shown. Slide 17: a new target, a new source and two
  // new ends.
  const lk = await browser.newPage()
  await lk.setViewport({ width: 1280, height: 720 })
  await lk.goto('file://' + html + '#17')
  await lk.evaluate(() => document.fonts.ready)
  await wait(800)
  await lk.evaluate(() => {
    const s = document.querySelector('section[id="17"]')
    const eff = (e) => { let o = 1; for (let n = e; n && n !== s; n = n.parentElement) o *= Number(getComputedStyle(n).opacity); return o }
    const rectAt = (x, y) => s.querySelector(`rect[x="${x}"][y="${y}"]`)
    const links = [
      { d: 'M120 50 L300 50', ends: [rectAt(20, 20), rectAt(300, 20)] },
      { d: 'M120 140 L300 140', ends: [rectAt(20, 110), rectAt(300, 110)] },
      { d: 'M120 230 L300 230', ends: [rectAt(20, 200), rectAt(300, 200)] },
    ].map((l) => ({ ...l, path: s.querySelector(`path[d="${l.d}"]`) }))
    window.__lk = []
    window.__lkStart = () => {
      const T = performance.now()
      const tick = () => {
        window.__lk.push(links.map((l) => ({ drawn: 1 - parseFloat(getComputedStyle(l.path).strokeDashoffset || '0'), shown: eff(l.path), ends: l.ends.map(eff) })))
        if (performance.now() - T < 3200) requestAnimationFrame(tick)
      }
      tick()
    }
  })
  await lk.evaluate(() => window.__lkStart())
  await lk.keyboard.press('ArrowRight')
  await wait(3500)
  const lkf = await lk.evaluate(() => window.__lk)
  for (let i = 0; i < 3; i++) {
    const head = lkf.filter((f) => f[i].drawn >= 0.99 && f[i].shown > 0.5)
    const low = Math.min(...head.map((f) => Math.min(...f[i].ends)))
    check(`link ${i + 1}: its arrowhead never shows while an end is below half opacity`, lkf.length > 100 && head.length > 5 && low >= 0.5, `${lkf.length} frames, head shown in ${head.length}, lowest end opacity ${low.toFixed(2)}`)
  }
  await lk.close()

  // Per-frame timing of a figure whose boxes and arrows all arrive on step 1 (slides 18 to 20),
  // sampled in the browser on every animation frame from the key press. A box is a rect the
  // slide holds at x,y; a link is a path by its d with the box it points at. For each link:
  // the frame where its draw ends (the arrowhead lands) shows its target at opacity >= 0.5.
  // The step ends when no box and no link changes any more.
  async function sampleFigure(slideNo, boxes, links) {
    const pg = await browser.newPage()
    await pg.setViewport({ width: 1280, height: 720 })
    await pg.goto('file://' + html + '#' + slideNo)
    await pg.evaluate(() => document.fonts.ready)
    await wait(800)
    await pg.evaluate((boxes, links) => {
      const s = document.querySelector('svg.bespoke-marp-active section')
      const eff = (e) => { let o = 1; for (let n = e; n && n !== s; n = n.parentElement) o *= Number(getComputedStyle(n).opacity); return o }
      const bx = Object.fromEntries(Object.entries(boxes).map(([k, [x, y, tag]]) => [k, s.querySelector(`${tag || 'rect'}[x="${x}"][y="${y}"]`)]))
      const ln = Object.entries(links).map(([k, d]) => [k, s.querySelector(`path[d="${d}"]`)])
      window.__fr = []
      // the clock starts in the page, at the key press itself (e.timeStamp), so the round trip from
      // the test process under load does not count toward the step
      const run = (T) => {
        const tick = () => {
          const f = { t: performance.now() - T, box: {}, drawn: {} }
          for (const [k, e] of Object.entries(bx)) f.box[k] = eff(e)
          for (const [k, e] of ln) f.drawn[k] = Math.min(1 - parseFloat(getComputedStyle(e).strokeDashoffset || '0'), eff(e))
          window.__fr.push(f)
          if (performance.now() - T < 6000) requestAnimationFrame(tick)
        }
        tick()
      }
      document.addEventListener('keydown', (e) => run(e.timeStamp), { capture: true, once: true })
    }, boxes, links)
    await pg.keyboard.press('ArrowRight')
    await wait(6300)
    const fr = await pg.evaluate(() => window.__fr)
    await pg.close()
    return fr
  }
  // the first time the frames show a value at or above a level, in seconds, or null
  const firstAt = (fr, get, level) => { const f = fr.find((x) => get(x) >= level); return f ? f.t / 1000 : null }
  const endOf = (fr) => {
    let last = 0
    for (let i = 1; i < fr.length; i++) {
      const changed = Object.keys(fr[i].box).some((k) => Math.abs(fr[i].box[k] - fr[i - 1].box[k]) > 0.004) || Object.keys(fr[i].drawn).some((k) => Math.abs(fr[i].drawn[k] - fr[i - 1].drawn[k]) > 0.004)
      if (changed) last = fr[i].t / 1000
    }
    return last
  }
  const landings = (fr, links) => Object.entries(links).map(([k, to]) => {
    const t = firstAt(fr, (f) => f.drawn[k], 0.99)
    const f = fr.find((x) => x.t / 1000 >= t)
    return { link: k, landedAt: t, targetOpacity: f ? f.box[to] : null }
  })

  // Slide 18: three new boxes in a chain. Each arrowhead lands on a box at opacity >= 0.5, the
  // boxes reveal one after another, and the step ends within 1.6 s.
  {
    const boxes = { A: [20, 100], B: [300, 100], C: [580, 100] }
    const links = { AB: 'M120 130 L300 130', BC: 'M400 130 L580 130' }
    const fr = await sampleFigure(18, boxes, links)
    const land = landings(fr, { AB: 'B', BC: 'C' })
    const shownAt = Object.keys(boxes).map((k) => firstAt(fr, (f) => f.box[k], 0.5))
    const end = endOf(fr)
    check('chain of three: each arrowhead lands on a box at opacity >= 0.5', fr.length > 100 && land.every((l) => l.landedAt !== null && l.targetOpacity >= 0.5), JSON.stringify(land))
    check('chain of three: the boxes reveal one after another', shownAt.every((t) => t !== null) && shownAt[0] < shownAt[1] && shownAt[1] < shownAt[2], JSON.stringify(shownAt))
    check('chain of three: the step ends within 1.6 s', end > 0.5 && end <= 1.6, `${fr.length} frames, last change at ${end.toFixed(2)} s`)
    check('chain of three: everything is shown at the end', Object.values(fr[fr.length - 1].box).every((o) => o > 0.99) && Object.values(fr[fr.length - 1].drawn).every((o) => o > 0.99), JSON.stringify(fr[fr.length - 1]))
  }
  // Slide 21: the same chain on a stagger slide. The reading-order offset (--j) must not add to a
  // box of a chain: each target is at opacity >= 0.9 when the head of the link into it lands.
  {
    // the box labels are sampled too: they come later in reading order (--j), so an offset shows on them
    const boxes = { A: [20, 100], B: [300, 100], C: [580, 100], tA: [70, 138, 'text'], tB: [350, 138, 'text'], tC: [630, 138, 'text'] }
    const links = { AB: 'M120 130 L300 130', BC: 'M400 130 L580 130' }
    const fr = await sampleFigure(21, boxes, links)
    const land = landings(fr, { AB: 'B', BC: 'C' }).concat(landings(fr, { AB: 'tB', BC: 'tC' }))
    check('stagger chain: each target is at opacity >= 0.9 when its arrowhead lands', fr.length > 100 && land.every((l) => l.landedAt !== null && l.targetOpacity >= 0.9), JSON.stringify(land))
    check('stagger chain: the step ends within 1.6 s', endOf(fr) > 0.5 && endOf(fr) <= 1.6, `last change at ${endOf(fr).toFixed(2)} s`)
  }
  // Slide 22: a text inside a pill that a two-headed arrow joins to a box, all new in one step: the
  // text is shown and the arrow has drawn at the end (only the end state is sampled here).
  {
    const boxes = { pill: [520, 148, 'text'] }
    const fr = await sampleFigure(22, boxes, { AB: 'M180 140 H440' })
    const last = fr[fr.length - 1]
    check('free text beside a two-headed arrow ends shown, arrow drawn', last.box.pill > 0.99 && last.drawn.AB > 0.99, JSON.stringify(last))
  }
  // Slide 23: a pill and its label are separate groups, new in the step with a two-headed arrow.
  // When the pill is solid the label is at opacity >= 0.9: it takes the pace of the pill.
  {
    const fr = await sampleFigure(23, { pill: [440, 110], label: [520, 148, 'text'] }, { AB: 'M180 140 H440' })
    const t = firstAt(fr, (f) => f.box.pill, 0.99)
    const f = fr.find((x) => x.t / 1000 >= t)
    check('label inside a pill: the label is at opacity >= 0.9 when the pill is solid', t !== null && f.box.label >= 0.9, JSON.stringify({ pillSolidAt: t, label: f && f.box.label }))
    check('label inside a pill: everything ends shown', fr[fr.length - 1].box.label > 0.99 && fr[fr.length - 1].box.pill > 0.99, JSON.stringify(fr[fr.length - 1]))
  }
  // Slide 19: arrows both ways between two new boxes. Slide 20: a cycle of three.
  {
    const boxes = { A: [20, 100], B: [300, 100] }
    const links = { AB: 'M120 115 L300 115', BA: 'M300 145 L120 145' }
    const fr = await sampleFigure(19, boxes, links)
    const land = landings(fr, { AB: 'B', BA: 'A' })
    const end = endOf(fr)
    check('arrows both ways: each arrowhead lands on a box at opacity >= 0.5', land.every((l) => l.landedAt !== null && l.targetOpacity >= 0.5), JSON.stringify(land))
    check('arrows both ways: the step ends within 1.6 s', end > 0.5 && end <= 1.6, `last change at ${end.toFixed(2)} s`)
  }
  {
    const boxes = { A: [20, 20], B: [300, 20], C: [160, 200] }
    const links = { AB: 'M120 50 L300 50', BC: 'M350 80 L250 200', CA: 'M160 230 L70 80' }
    const fr = await sampleFigure(20, boxes, links)
    const land = landings(fr, { AB: 'B', BC: 'C', CA: 'A' })
    const end = endOf(fr)
    check('cycle of three: each arrowhead lands on a box at opacity >= 0.5', land.every((l) => l.landedAt !== null && l.targetOpacity >= 0.5), JSON.stringify(land))
    check('cycle of three: the step ends within 1.6 s', end > 0.5 && end <= 1.6, `last change at ${end.toFixed(2)} s`)
  }


  // Long chains (slides 24 and 25): the engine shortens the step's pace and lead so the whole
  // step ends within 1.6 s, and keeps the rules of a short chain. Per frame: every arrowhead lands on
  // a box at opacity >= 0.5, the chain's boxes reveal one after another in chain order, no link
  // starts drawing before the box it leaves has begun to appear, and the step ends within 1.6 s.
  function longChain(name, fr, chain, hops, others) {
    const land = landings(fr, Object.fromEntries(hops.map(([k, , to]) => [k, to])))
    const shownAt = chain.map((k) => firstAt(fr, (f) => f.box[k], 0.5))
    const first = (get) => firstAt(fr, get, 0.01)
    const early = hops.filter(([k, from]) => { const a = first((f) => f.drawn[k]), b = first((f) => f.box[from]); return a === null || b === null || a < b })
    const end = endOf(fr)
    check(`${name}: each arrowhead lands on a box at opacity >= 0.5`, fr.length > 100 && land.every((l) => l.landedAt !== null && l.targetOpacity >= 0.5), JSON.stringify(land))
    check(`${name}: the chain's boxes reveal one after another`, shownAt.every((t) => t !== null) && shownAt.every((t, i) => i === 0 || shownAt[i - 1] < t), JSON.stringify(shownAt))
    check(`${name}: no link starts before the box it leaves has begun to appear`, early.length === 0, JSON.stringify(early.map((h) => h[0])))
    check(`${name}: the step ends within 1.6 s`, end > 0.5 && end <= 1.6, `${fr.length} frames, last change at ${end.toFixed(2)} s`)
    check(`${name}: everything is shown at the end`, Object.values(fr[fr.length - 1].box).every((o) => o > 0.99) && Object.values(fr[fr.length - 1].drawn).every((o) => o > 0.99), JSON.stringify(fr[fr.length - 1]))
    if (others) others(shownAt)
  }
  {
    const L = 'ABCDEFGHIJ'.split('')
    const boxes = Object.fromEntries(L.map((k, i) => [k, [20 + i * 90, 100]]))
    const links = Object.fromEntries(L.slice(1).map((k, i) => [L[i] + k, `M${20 + i * 90 + 50} 130 L${20 + (i + 1) * 90} 130`]))
    const fr = await sampleFigure(24, boxes, links)
    longChain('chain of nine links', fr, L, L.slice(1).map((k, i) => [L[i] + k, L[i], k]))
  }
  {
    const C = 'ABCDEF'.split('')
    const boxes = Object.fromEntries(C.map((k, i) => [k, [20 + i * 90, 40]]).concat([['X', [200, 220]], ['Y', [380, 220]], ['Z', [560, 220]]]))
    const links = Object.fromEntries(C.slice(1).map((k, i) => [C[i] + k, `M${20 + i * 90 + 50} 70 L${20 + (i + 1) * 90} 70`]).concat([['DX', 'M315 100 L225 220'], ['DY', 'M315 100 L405 220'], ['DZ', 'M315 100 L585 220']]))
    const fr = await sampleFigure(25, boxes, links)
    const hops = C.slice(1).map((k, i) => [C[i] + k, C[i], k]).concat([['DX', 'D', 'X'], ['DY', 'D', 'Y'], ['DZ', 'D', 'Z']])
    longChain('chain of five links with a fan-out', fr, C, hops, (shownAt) => {
      const d = shownAt[3], fan = ['X', 'Y', 'Z'].map((k) => firstAt(fr, (f) => f.box[k], 0.5))
      check('chain of five links with a fan-out: the fanned boxes come after the box they leave', fan.every((t) => t !== null && t > d), JSON.stringify({ D: d, fan }))
    })
  }

  // Slide 26: a chain of nine links where box E replaces an ellipse from the step before. The exit wait
  // of E is not scaled, so the step's factor may not go under 0.27 / 0.4: the boxes after E must not
  // start before E does, which the unscaled wait would cause at a smaller factor. The step cannot
  // fit 1.6 s then; merge_steps.py warns and the figure's end is not checked.
  {
    const L = 'ABCDEFGHIJ'.split('')
    const boxes = Object.fromEntries(L.map((k, i) => [k, [20 + i * 90, 100]]))
    const links = Object.fromEntries(L.slice(1).map((k, i) => [L[i] + k, `M${20 + i * 90 + 50} 130 L${20 + (i + 1) * 90} 130`]))
    const fr = await sampleFigure(26, boxes, links)
    const first = (k) => firstAt(fr, (f) => f.box[k], 0.01)
    const shownAt = L.map((k) => first(k))
    // at the floor factor the next box starts with the waiting one (one pace equals the exit wait), never before
    check('chain with a waiting box: every box shows, and none after it starts before it', shownAt.every((t) => t !== null) && shownAt.slice(5).every((t, i, a) => t >= shownAt[4] - 0.03 && (i === 0 || a[i - 1] <= t)), JSON.stringify(shownAt))
  }

  // Slide 27: four boxes in a chain and an open bracket that touches none of them (its ends lie
  // 22 units under the first and the last box). It draws with the last box, not from the step's start.
  {
    const boxes = { A: [20, 40], B: [110, 40], C: [200, 40], D: [290, 40] }
    const bracket = 'M45 122 L45 140 L315 140 L315 122'
    const links = { AB: 'M70 70 L110 70', BC: 'M160 70 L200 70', CD: 'M250 70 L290 70', K: bracket }
    const fr = await sampleFigure(27, boxes, links)
    const dShown = firstAt(fr, (f) => f.box.D, 0.01), aShown = firstAt(fr, (f) => f.box.A, 0.01), kDrawn = firstAt(fr, (f) => f.drawn.K, 0.01)
    check('unattached link: it starts drawing with the last box, not at the start of the step', kDrawn !== null && dShown !== null && kDrawn >= dShown - 0.05 && kDrawn > aShown + 0.3, JSON.stringify({ A: aShown, D: dShown, K: kDrawn }))
  }

  // record.cjs: a component with a demo path is driven through it; one
  // without is skipped with a note.
  const rec2 = path.join(deck, 'output', 'rec-ix')
  fs.rmSync(rec2, { recursive: true, force: true })
  const ixOut = require('child_process').execFileSync('node', [path.join(deck, '..', '..', 'motion-tools', 'record.cjs'), html, rec2, '11', '12'], {
    encoding: 'utf8', env: { ...process.env, HOLD: '300', STEP0: '300', LEAD: '300' },
  })
  const f11 = path.join(rec2, 's11.webm')
  check('record.cjs drives the demo path of a component', fs.existsSync(f11) && fs.statSync(f11).size > 2000 && /slide 11: 0 steps/.test(ixOut), ixOut.trim())
  check('record.cjs records the steps of a stepped slide whose component has no demo', fs.existsSync(path.join(rec2, 's12.webm')) && /slide 12: interactive component without a demo path, its steps are recorded/.test(ixOut) && /slide 12: 1 steps/.test(ixOut), ixOut.trim())
  const rec3 = path.join(deck, 'output', 'rec-ix2')
  fs.rmSync(rec3, { recursive: true, force: true })
  // a plain slide with a demo-less component is skipped: slide 12 stripped of its step
  const noStep = fs.readFileSync(html, 'utf8').split('<svg data-marpit-svg').map((c) => (c.includes('data-interactive="counter"') ? c.replace('data-steps="1" data-step="1"', 'data-nosteps') : c)).join('<svg data-marpit-svg')
  const html2 = path.join(deck, 'output', 'slides-nostep.html')
  fs.writeFileSync(html2, noStep)
  const out3 = require('child_process').execFileSync('node', [path.join(deck, '..', '..', 'motion-tools', 'record.cjs'), html2, rec3, '12'], { encoding: 'utf8', env: { ...process.env, HOLD: '300', STEP0: '300', LEAD: '300' } })
  check('record.cjs skips a slide with a demo-less component and no steps, with a note', !fs.existsSync(path.join(rec3, 's12.webm')) && /slide 12: interactive component without a demo path, not recorded/.test(out3), out3.trim())
  check('no page errors in the whole run', pageErrors.length === 0, JSON.stringify(pageErrors))

  await browser.close()
  console.log(failed ? `${failed} failed` : 'all passed')
  process.exit(failed ? 1 : 0)
})()
