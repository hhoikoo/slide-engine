// Record each slide's step sequence as a webm with puppeteer's screencast.
// usage: node record.cjs slides.html outdir [slide numbers, 1-based]
//
// The recording starts on the slide before the one wanted and then enters
// the wanted slide, so it holds the entry (a video's first moments, the
// slide's first state) and step 0 before the first key press. The page
// navigation bar is hidden by a style, so no wait for it is needed.
// Each slide prints the second at which it became the active slide in its
// file, measured in the page from the start of the recording.
// Each step is held for at least HOLD ms and then until every finite
// transition and animation in the slide has finished (settle.cjs), plus
// MARGIN ms, so a step whose last part starts late is not cut off. CAP ms
// ends the wait for an animation that never finishes.
// Env: HOLD ms minimum after each key press (default 2600), STEP0 ms on step 0
// (default 1200), LEAD ms of the neighbour slide before the entry (default 250),
// MARGIN ms after the last animation (default 400), CAP ms (default 10000).
const fs = require("fs");
const path = require("path");
const puppeteer = require("puppeteer");
const { waitSettled } = require("./settle.cjs");
const [html, out, ...only] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const HOLD = +process.env.HOLD || 2600;
const STEP0 = +process.env.STEP0 || 1200;
const LEAD = +process.env.LEAD || 250;
const MARGIN = +process.env.MARGIN || 400;
const CAP = +process.env.CAP || 10000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const url = "file://" + path.resolve(html);
  const b = await puppeteer.launch({ headless: "shell", args: ["--allow-file-access-from-files", "--autoplay-policy=no-user-gesture-required"] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 720 });
  await p.goto(url + "#1");
  await p.addStyleTag({ content: ".bespoke-marp-osc, .bespoke-marp-presenter-info { display: none !important; }" });
  await p.evaluate(() => document.fonts.ready);
  const steps = await p.evaluate(() => [...document.querySelectorAll("svg[data-marpit-svg] > foreignObject > section")].map(s => +(s.getAttribute("data-steps") || 0)));
  for (let i = 0; i < steps.length; i++) {
    if (only.length && !only.includes(String(i + 1))) continue;
    // stand on the neighbour so the screencast can see the entry
    const neighbour = i === 0 ? 2 : i;
    await p.evaluate((n) => { location.hash = "#" + n; }, neighbour);
    await sleep(500);
    const rec = await p.screencast({ path: path.join(out, `s${String(i + 1).padStart(2, "0")}.webm`) });
    const t0 = Date.now();
    await sleep(LEAD);
    await p.evaluate((n) => { location.hash = "#" + n; }, i + 1);
    // the slide counts as entered when it is the active one, not when we asked
    await p.waitForFunction((n) => {
      const all = [...document.querySelectorAll("svg[data-marpit-svg]")];
      return all.indexOf(document.querySelector("svg.bespoke-marp-active")) === n;
    }, { polling: "raf" }, i);
    const entered = (Date.now() - t0) / 1000;
    await sleep(STEP0);
    // a slide with a video: record the whole video plus a second of hold
    const vid = await p.evaluate((n) => {
      const sec = document.querySelectorAll("svg[data-marpit-svg] > foreignObject > section")[n];
      const v = sec && sec.querySelector("video");
      return v ? (v.duration || 0) : 0;
    }, i);
    if (vid) await sleep(vid * 1000 + 1000);
    const held = [];
    for (let k = 0; k < steps[i]; k++) {
      await p.keyboard.press("ArrowRight");
      const waited = await waitSettled(p, i, { margin: MARGIN, cap: CAP });
      await sleep(Math.max(0, HOLD - waited));
      held.push(Math.max(waited, HOLD) / 1000);
    }
    await rec.stop();
    console.log(`slide ${i + 1}: ${steps[i]} steps, entered at ${entered.toFixed(2)} s in s${String(i + 1).padStart(2, "0")}.webm` + (held.length ? `, steps held ${held.map((h) => h.toFixed(1)).join(" ")} s` : ""));
  }
  await b.close();
})();
