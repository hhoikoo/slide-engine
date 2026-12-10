// Check for settle.cjs. Run: node engine/motion-tools/test_settle.cjs
// A slide whose last part starts 1.5 s after the key press must be waited
// for; a fixed hold shorter than that cuts it off.
const path = require("path");
const puppeteer = require(process.env.PUPPETEER_PATH || "puppeteer");
const { waitSettled } = require("./settle.cjs");

const PAGE = `<svg data-marpit-svg><foreignObject><section id="s">
<style>.a,.b{opacity:0;transition:opacity .3s linear}
.go .a{opacity:1}
.go .b{opacity:1;transition-delay:1.5s}
.pulse{animation:p 1s infinite}@keyframes p{to{opacity:.5}}</style>
<i class="a">a</i><i class="b">b</i><i class="pulse">c</i><i id="paused" style="animation:p 1s 10 paused">d</i></section></foreignObject></svg>
<svg data-marpit-svg><foreignObject><section id="other"><i id="x" style="transition:opacity 5s">x</i></section></foreignObject></svg>`;

(async () => {
  let failed = 0;
  const check = (name, ok, detail = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ": " + detail : ""}`); failed += !ok; };
  const b = await puppeteer.launch({ headless: "shell" });
  const p = await b.newPage();
  await p.setContent(PAGE);
  // an animation in another slide must not hold this one
  await p.evaluate(() => { document.getElementById("x").style.opacity = "0"; });
  await p.evaluate(() => { document.getElementById("s").classList.add("go"); });
  const ms = await waitSettled(p, 0, { margin: 100, cap: 6000 });
  const op = await p.evaluate(() => getComputedStyle(document.querySelector(".b")).opacity);
  check("waits for the part with the longest delay", ms >= 1800 && ms < 3000, `${ms} ms`);
  check("the last part has finished", op === "1", `opacity ${op}`);
  const idle = await waitSettled(p, 0, { margin: 0, cap: 6000 });
  check("a slide with nothing running returns at once", idle < 300, `${idle} ms`);
  // slide 2 still has its 5 s transition running: the cap ends the wait
  const capped = await waitSettled(p, 1, { margin: 0, cap: 400 });
  check("a cap ends the wait early", capped >= 380 && capped < 800, `${capped} ms`);
  await b.close();
  console.log(failed ? `${failed} failed` : "all passed");
  process.exit(failed ? 1 : 0);
})();
