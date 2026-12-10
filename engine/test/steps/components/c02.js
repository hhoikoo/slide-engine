// A second component, without a demo path and without a poster: a counter.
Interactive.define('counter', (ctx) => {
  const out = ctx.root.querySelector('[data-out]')
  const btn = ctx.root.querySelector('button')
  let n = 0
  btn.addEventListener('click', () => { n++; out.textContent = String(n) })
  ctx.root.dataset.ready = '1'
  ctx.root.dataset.mounts = String(Number(ctx.root.dataset.mounts || 0) + 1)
  return {
    reset() { n = 0; out.textContent = '0' },
  }
})
