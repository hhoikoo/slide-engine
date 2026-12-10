// Record each slide's step sequence as a webm with puppeteer's screencast.
// usage: node record.cjs slides.html outdir [slide numbers, 1-based]
const fs = require("fs");
const path = require("path");
const puppeteer = require("puppeteer");
const [html, out, ...only] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const HOLD = +process.env.HOLD || 2600; // ms after each key press
(async () => {
  const b = await puppeteer.launch({ args: ["--allow-file-access-from-files"] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 720 });
  await p.goto("file://" + path.resolve(html) + "#1");
  await p.evaluate(() => document.fonts.ready);
  const steps = await p.evaluate(() => [...document.querySelectorAll("svg[data-marpit-svg] > foreignObject > section")].map(s => +(s.getAttribute("data-steps") || 0)));
  for (let i = 0; i < steps.length; i++) {
    if (only.length && !only.includes(String(i + 1))) continue;
    await p.goto("file://" + path.resolve(html) + "#" + (i + 1));
    await p.evaluate(() => document.fonts.ready);
    await new Promise(r => setTimeout(r, 2600)); // let the bespoke nav bar hide
    const rec = await p.screencast({ path: path.join(out, `s${String(i + 1).padStart(2, "0")}.webm`) });
    await new Promise(r => setTimeout(r, 900));
    // a slide with a video: record the whole video plus a second of hold
    const vid = await p.evaluate((n) => {
      const sec = document.querySelectorAll("svg[data-marpit-svg] > foreignObject > section")[n];
      const v = sec && sec.querySelector("video");
      return v ? (v.duration || 0) : 0;
    }, i);
    if (vid) await new Promise(r => setTimeout(r, vid * 1000 + 1000));
    for (let k = 0; k < steps[i]; k++) {
      await p.keyboard.press("ArrowRight");
      await new Promise(r => setTimeout(r, HOLD));
    }
    await rec.stop();
    console.log(`slide ${i + 1}: ${steps[i]} steps`);
  }
  await b.close();
})();
