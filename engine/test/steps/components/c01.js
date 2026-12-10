// Test component for the interactive slide: a dial the viewer turns by
// dragging. It reports its state in data attributes so check.js can read
// it. The comparisons below (< and >) are deliberate: they would break if
// the engine escaped the script.
Interactive.define('dial', (ctx) => {
  const root = ctx.root
  const cv = root.querySelector('canvas')
  const g = cv.getContext('2d')
  const W = cv.width
  const H = cv.height
  const START = 1.3
  const TICKS = 24
  let angle = START
  let spinning = true
  let ticks = true
  const count = (k) => { root.dataset[k] = String(Number(root.dataset[k] || 0) + 1) }

  function draw() {
    const fg = ctx.token('--color-fg', '#111')
    const mark = ctx.token('--color-mark', '#06c')
    g.clearRect(0, 0, W, H)
    g.lineWidth = 3
    g.strokeStyle = fg
    g.beginPath()
    g.arc(W / 2, H / 2, 150, 0, 2 * Math.PI)
    g.stroke()
    if (ticks) {
      for (let i = 0; i < TICKS; i++) {
        const a = angle + (i * 2 * Math.PI) / TICKS
        const r = i % 6 === 0 ? 120 : 135
        g.beginPath()
        g.moveTo(W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r)
        g.lineTo(W / 2 + Math.cos(a) * 150, H / 2 + Math.sin(a) * 150)
        g.stroke()
      }
    }
    g.fillStyle = mark
    g.beginPath()
    g.arc(W / 2 + Math.cos(angle) * 90, H / 2 + Math.sin(angle) * 90, 14, 0, 2 * Math.PI)
    g.fill()
    cv.dataset.angle = angle.toFixed(3)
  }

  ctx.frames(() => {
    count('frames')
    if (spinning) { angle += 0.01; draw() }
  })

  ctx.drag(cv, {
    down() { spinning = false; count('downs') },
    move(p) {
      // p.dx is in canvas pixels whatever the scale of the slide
      angle += p.dx * 0.01
      cv.dataset.lastDx = p.dx.toFixed(2)
      draw()
    },
  })
  root.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { angle -= 0.1; spinning = false; draw() }
    if (e.key === 'ArrowRight') { angle += 0.1; spinning = false; draw() }
  })
  const section = ctx.section
  section.querySelector('[data-act="align"]').addEventListener('click', () => { spinning = false; angle = 0; draw(); count('clicks') })
  const tickBtn = section.querySelector('[data-act="ticks"]')
  tickBtn.addEventListener('click', () => {
    ticks = !ticks
    tickBtn.setAttribute('aria-pressed', String(ticks))
    draw()
  })

  draw()
  root.dataset.ready = '1'
  // a regex with an HTML comment opener must survive the inlining
  root.dataset.re = String(/<!--/u.test('<!-- x -->'))

  return {
    enter(info) { count('enters'); root.dataset.dir = info.dir },
    leave() { count('leaves') },
    reset() { count('resets'); angle = START; spinning = true; draw() },
    demo: [
      { wait: 300 },
      { drag: { from: [0.3, 0.5], to: [0.7, 0.5], ms: 700 } },
      { wait: 300 },
      { click: '[data-act="align"]' },
      { wait: 500 },
    ],
  }
})
