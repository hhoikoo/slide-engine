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

// Slide 10, the last slide, has 7 steps; End lands on its last step.
const LAST_SLIDE_STEPS = 7

async function wait(ms) {
  await new Promise((r) => setTimeout(r, ms))
}

// Slide 9 (chain and replacement) has 1 step.
const CHAIN_SLIDE_STEPS = 1

// Slide 8 at its last step (1), entered backwards from slide 9.
async function toSlide8End(page) {
  await page.keyboard.press('End')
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
  // (slide 8): tokens reach the slide, the link draws, its target waits for it.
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
  check('target waits for the whole link draw (tier 1 delay)', m1.delay === '0.7s' && Number(m1.targetOp) < 0.2, JSON.stringify(m1))
  await page.screenshot({ path: path.join(shots, 'merged-mid.png') })
  await new Promise((r) => setTimeout(r, 1500))
  const m2 = await page.evaluate(() => {
    const s = document.querySelector('svg.bespoke-marp-active section')
    const op = (sel) => getComputedStyle(s.querySelector(sel)).opacity
    return { link: op('.st.link'), target: op('.st.obj[data-tier="1"]'), old: op('[data-until="1"]') }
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
  check('each part waits for the link that points at it', c.links.length === 3 && delays.length >= 2 && delays[0] >= draws[0] - 0.001 && Math.max(...delays) >= draws[1] - 0.001, JSON.stringify({ draws, delays }))
  check('the second link draws after the first part is in', c.links[1].delay >= c.links[0].delay + c.links[0].dur - 0.001, JSON.stringify(c.links))
  check('the old caption leaves at once and fast', c.oldCap.delay === 0 && c.oldCap.dur < 0.3, JSON.stringify(c.oldCap))
  check('the new caption waits until the old one has left', c.newCap.delay >= c.oldCap.dur && c.newCap.op === 0, JSON.stringify({ o: c.oldCap, n: c.newCap }))
  check('a repainted box holds the old paint while the new fades in', c.oldBox.op === 1 && c.newBox && c.newBox.op < 1 && c.newBox.tier === '5' && Math.abs(c.newBox.delay - (5 * 0.7 + 2)) < 0.01, JSON.stringify({ o: c.oldBox, n: c.newBox }))
  check('the repainted old box leaves after the new one has faded in', c.oldBox.delay >= c.newBox.delay + 0.45 - 0.01, JSON.stringify({ o: c.oldBox, n: c.newBox }))
  check('the lowest tier of the chain is 0', c.links[0].delay === 0, JSON.stringify(c.links))
  check('an HTML caption has a default delay', Math.abs(c.htmlCap - 0.27) < 0.01, String(c.htmlCap))
  await page.screenshot({ path: path.join(shots, 'chain-mid.png') })
  await wait(8200)
  c = await chain()
  check('chain settled: old gone, new shown', c.oldCap.op === 0 && c.oldBox.op === 0 && c.newCap.op === 1 && c.newBox.op === 1 && c.objs.every((o) => o.op === 1), JSON.stringify(c))
  await page.screenshot({ path: path.join(shots, 'chain-end.png') })

  // A repainted box that a link points at, and whose deck gives it a late delay (data-d), must not blink: from the first
  // frame to the last, the old and the new copy together cover the spot.
  await page.keyboard.press('ArrowLeft')
  await wait(1500)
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

  // Print media: every stepped slide at its last step, video swapped for its still.
  await page.emulateMediaType('print')
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
  const pr = await page.evaluate(() => ({
    steps: [...document.querySelectorAll('section[data-steps]')].map((s) => s.dataset.step + '/' + s.dataset.steps).join(' '),
    video: getComputedStyle(document.querySelector('video[data-motion-video]')).display,
    still: getComputedStyle(document.querySelector('img.motion-poster')).display,
  }))
  check('beforeprint sets last step', pr.steps === '3/3 2/2 3/3 1/1 1/1 7/7', pr.steps)
  const untilPrint = await page.evaluate(() =>
    [...document.querySelectorAll('section[id="7"] [data-at], section[id="7"] [data-until]')].map((e) => getComputedStyle(e).opacity).join(','))
  check('print final state applies data-until', untilPrint === '0,0,1', untilPrint)
  check('print swaps video for still', pr.video === 'none' && pr.still === 'block', JSON.stringify(pr))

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

  await browser.close()
  console.log(failed ? `${failed} failed` : 'all passed')
  process.exit(failed ? 1 : 0)
})()
