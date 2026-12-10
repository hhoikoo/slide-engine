// Wait until the transitions and animations of one slide have finished.
//
// record.cjs holds each step for a fixed time; a step whose last part starts
// later (a tier delay plus a move) was cut off. waitSettled asks the page what
// is still running instead: every finite CSS transition or animation whose
// target is inside the slide counts, delay included, and the wait ends MARGIN
// ms after the last one has finished, or at CAP ms, whichever comes first.
// Infinite animations are ignored, since they never finish.
//
// usage: const { waitSettled } = require("./settle.cjs");
//        const ms = await waitSettled(page, sectionIndex, { margin: 300, cap: 8000 });
async function waitSettled(page, index, { margin = 300, cap = 8000 } = {}) {
  const t0 = Date.now();
  // the animations of a key press start after the next style recalculation
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  for (;;) {
    const left = await page.evaluate((n) => {
      const sec = document.querySelectorAll("svg[data-marpit-svg] > foreignObject > section")[n];
      let max = 0;
      for (const a of document.getAnimations()) {
        const t = a.effect && a.effect.target;
        if (!t || !sec || !sec.contains(t) || a.playState === "finished" || a.playState === "idle") continue;
        const end = a.effect.getComputedTiming().endTime;
        if (!Number.isFinite(end)) continue;
        max = Math.max(max, end - (a.currentTime || 0));
      }
      return max;
    }, index);
    const spent = Date.now() - t0;
    if (left <= 0 || spent >= cap) break;
    await new Promise((r) => setTimeout(r, Math.min(left, cap - spent, 250)));
  }
  await new Promise((r) => setTimeout(r, margin));
  return Date.now() - t0;
}

module.exports = { waitSettled };
