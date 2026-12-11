"use strict";

// Motion support for the Marp engine: stepped figures and video.
// Called from marp.config.js on the rendered HTML; docs/authoring.md
// describes how a deck uses it.
//
// Steps. An element with data-at="k" (in markdown HTML or an inlined SVG
// figure) is hidden until step k of its slide. With data-until="m" it is
// hidden again from step m on (from the start when it has no data-at). The
// slide gets data-steps="N" (the largest k or m, or a larger data-steps="N"
// declared on any element in the slide, such as the figure's <svg>) and
// data-step="N", so a build without JavaScript, such as the PDF, shows the
// final state. For the HTML build, N hidden markers with data-marpit-fragment
// are put in the slide; the bespoke template then steps through them before
// it moves on, also backwards.
// RUNTIME below turns the marker state into data-step.
//
// With MOTION_PRINT_STEPS=1 (make pdf PRINT_STEPS=1) every stepped slide is
// printed once per step, from step 0 to step N.
//
// Video. A markdown image whose file is .mp4, .webm or .mov becomes a muted
// <video> that plays from the start each time its slide is entered. Print
// shows a still instead: <name>.poster.png or .jpg next to the video, or the
// last frame, extracted with ffmpeg into images/generated/.

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const VIDEO_EXT = /\.(mp4|webm|mov)$/i;
const SLIDE_SPLIT = /(?=<svg data-marpit-svg)/;

/**
 * Step count of a slide: the largest data-at or data-until, or a larger
 * data-steps that a figure root or any element declares for steps that only
 * restyle.
 */
function maxStep(html) {
  let max = 0;
  for (const m of html.matchAll(/\bdata-(?:at|until|steps)="(\d+)"/g)) {
    max = Math.max(max, Number(m[1]));
  }
  return max;
}

/** Gives each stepped section data-steps, data-step and fragment markers. */
function markSteppedSections(html) {
  let deckMax = 0;
  const out = html.replace(
    /(<section\b)([^>]*>)([\s\S]*?)(<\/section>)/g,
    (match, open, rest, body, close) => {
      const n = maxStep(body);
      if (n === 0) return match;
      deckMax = Math.max(deckMax, n);
      let markers = "";
      for (let k = 1; k <= n; k++) {
        markers += `<i class="motion-marker" data-marpit-fragment="${k}" hidden></i>`;
      }
      return `${open} data-steps="${n}" data-step="${n}"${rest}${markers}${body}${close}`;
    },
  );
  return { html: out, deckMax };
}

/** Repeats each stepped slide once per step, for the print opt-in. */
function expandStepsForPrint(html) {
  return html
    .split(SLIDE_SPLIT)
    .map((chunk) => {
      const m = chunk.match(/<section\b[^>]*\bdata-steps="(\d+)"/);
      if (!m) return chunk;
      const end = chunk.lastIndexOf("</svg>") + "</svg>".length;
      const slide = chunk.slice(0, end);
      const tail = chunk.slice(end);
      const n = Number(m[1]);
      let copies = "";
      for (let s = 0; s <= n; s++) {
        copies += slide.replace(/(<section\b[^>]*\bdata-step=")\d+"/, `$1${s}"`);
      }
      return copies + tail;
    })
    .join("");
}

/**
 * CSS that hides each data-at element before its step and each data-until
 * element from its step on, up to `max` steps. The two sets of rules are
 * independent, so an element with both is shown for at <= step < until.
 *
 * It also writes the motion rules that need one selector per step, for the
 * hooks merge_steps.py puts in a figure (docs/motion.md):
 * - a .draw connector draws on the step that adds it, and shows drawn on
 *   later steps and when the step goes back (data-motion-dir="back");
 * - a part that a later step replaces leaves at once (data-until), or,
 *   when a same-shape part repaints it (data-hold), stays until the new
 *   one has faded in on top: it leaves after the delay of the new part
 *   (--to, its tier, and --to-extra, its deck delay) plus a fade, or
 *   plus the draw (--to-dur) when the new part is a connector that draws again.
 *   A replayed connector (merge_steps.py marks its old copy data-ghost) is the
 *   same colour as the old copy, so the old copy fades to --m-ghost opacity
 *   (.3) as the new draw starts and leaves when the draw ends (m-ghost,
 *   m-gone), and the redraw shows. A repaint in another colour has no ghost. Other held parts leave
 *   by the theme's rule for [data-until]; a rule written here would lose to it;
 * - a part with data-tier but no --t (a figure merged by an older
 *   merge_steps.py) takes its tier from data-tier;
 * - on a .stagger slide, the elements of a g.st group are hidden before
 *   the group's step, so the theme can fade them in one by one;
 * - a part with data-move (a text that changes place, see merge_steps.py) shows
 *   the earlier state at once when the step goes back, with no transition or
 *   animation of any deck rule (the rule is !important);
 * - data-motion-snap, which the runtime sets for one style flush when a
 *   slide is first stepped or entered, turns transitions off so the slide
 *   shows its step at once.
 * The timing comes from the theme's tokens, with the house values as
 * fallbacks for themes that do not define them.
 */
function stepCss(max) {
  const hidden = [];
  const leave = [];
  const hold = [];
  const redraw = [];
  const redrawBack = [];
  const tiers = [];
  const stagger = [];
  const draw = [];
  for (let k = 1; k <= max; k++) {
    for (let s = 0; s < k; s++) {
      hidden.push(`section[data-step="${s}"] [data-at="${k}"]`);
      stagger.push(`section.stagger[data-step="${s}"] g.st[data-at="${k}"] > *`);
      // a caption that waits on one step back and is itself covered leaves at once, not after its own wait
      leave.push(`section[data-step="${s}"] [data-at="${k}"][data-yield]`);
    }
    for (let s = k; s <= max; s++) {
      hidden.push(`section[data-step="${s}"] [data-until="${k}"]`);
      leave.push(`section[data-step="${s}"] [data-until="${k}"]`);
      hold.push(`section[data-step="${s}"] [data-until="${k}"][data-hold]`);
    }
    // only on the step that replays: a later step must not start it again
    redraw.push(`section[data-step="${k}"] [data-until="${k}"][data-hold][data-ghost]`);
    redrawBack.push(`section[data-step="${k}"][data-motion-dir="back"] [data-until="${k}"][data-hold][data-ghost]`);
    draw.push(`section[data-step="${k}"] [data-at="${k}"] .draw`);
  }
  for (let t = 1; t <= 12; t++) tiers.push(`section[data-steps] [data-tier="${t}"] { --t: ${t}; }`);
  return `
${tiers.join("\n")}
section[data-steps] [data-at], section[data-steps] [data-until] { transition: opacity .45s ease var(--d, 0s); }
${hidden.join(",\n")} { opacity: 0; pointer-events: none; }
${leave.join(",\n")} { transition-delay: 0s; }
${hold.join(",\n")} { transition-delay: calc(var(--m-after-link, .7s) * var(--to, 0) + var(--to-dur, var(--m-fade, .45s)) + var(--to-extra, 0s)); }
${redraw.join(",\n")} {
  animation:
    m-ghost var(--m-fade, .45s) ease calc(var(--m-after-link, .7s) * var(--to, 0) + var(--to-extra, 0s)) forwards,
    m-gone var(--m-exit, .27s) ease calc(var(--m-after-link, .7s) * var(--to, 0) + var(--to-dur) + var(--to-extra, 0s)) forwards;
}
${redrawBack.join(",\n")} { animation: none; }
@keyframes m-ghost { from { opacity: 1; } to { opacity: var(--m-ghost, .3); } }
@keyframes m-gone { from { opacity: var(--m-ghost, .3); } to { opacity: 0; } }
${stagger.join(",\n")} { opacity: 0; --m-st-delay: 0s; }
${draw.join(",\n")} {
  stroke-dasharray: 1;
  animation: m-draw var(--m-draw, .7s) var(--ease-draw, cubic-bezier(.4, 0, .2, 1)) var(--d, 0s) both;
}
section[data-motion-dir="back"] [data-at] .draw { animation: none; }
section[data-motion-snap], section[data-motion-snap] * { transition: none !important; }
/* A part that moves shows its earlier state at once on a step back, whatever
   transition or animation a deck rule gives it: !important beats any rule by
   order or specificity. */
section[data-motion-dir="back"] [data-move], section[data-motion-dir="back"] [data-move] * { transition: none !important; animation: none !important; }
@keyframes m-draw {
  from { stroke-dashoffset: 1; marker-end: none; }
  99% { marker-end: none; }
  to { stroke-dashoffset: 0; }
}
@media print {
  section[data-steps], section[data-steps] *,
  section[data-steps] *::before, section[data-steps] *::after {
    transition: none !important;
    animation-duration: 0s !important;
    animation-delay: 0s !important;
    animation-iteration-count: 1 !important;
    animation-fill-mode: both !important;
  }
}
`;
}

// !important because theme rules for section img are more specific.
const VIDEO_CSS = `
video.motion-video { display: block; max-width: 100%; max-height: 100%; margin: 0 auto; }
img.motion-poster { display: none !important; }
@media print {
  video.motion-video { display: none !important; }
  img.motion-poster { display: block !important; max-width: 100%; max-height: 100%; margin: 0 auto; }
}
`;

/**
 * ffmpeg's own VP8 and VP9 decoders drop a WebM's alpha channel, so the
 * still of a transparent video would come out opaque. Force libvpx for a
 * WebM; any other file, or a failed probe, keeps ffmpeg's default.
 */
function alphaDecoder(videoPath) {
  if (!/\.webm$/i.test(videoPath)) return [];
  try {
    const codec = execFileSync(
      "ffprobe",
      ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=codec_name", "-of", "csv=p=0", videoPath],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    ).trim();
    if (codec === "vp9") return ["-c:v", "libvpx-vp9"];
    if (codec === "vp8") return ["-c:v", "libvpx"];
  } catch (err) {
    // no ffprobe: fall through to the default decoder
  }
  return [];
}

/** Finds or makes the still shown in print for a video file. */
function posterFor(videoPath) {
  const dir = path.dirname(videoPath);
  const base = path.basename(videoPath).replace(VIDEO_EXT, "");
  for (const ext of [".poster.png", ".poster.jpg", ".poster.jpeg"]) {
    const p = path.join(dir, base + ext);
    if (fs.existsSync(p)) return p;
  }
  // images/figures/f01.mp4 -> images/generated/f01.poster.png
  const genDir = path.join(dir, "..", "generated");
  const gen = path.join(genDir, base + ".poster.png");
  if (fs.existsSync(gen) && fs.statSync(gen).mtimeMs >= fs.statSync(videoPath).mtimeMs) {
    return gen;
  }
  try {
    fs.mkdirSync(genDir, { recursive: true });
    execFileSync(
      "ffmpeg",
      ["-loglevel", "error", "-y", "-sseof", "-0.1", ...alphaDecoder(videoPath),
        "-i", videoPath, "-update", "1", "-frames:v", "1", gen],
      { stdio: ["ignore", "ignore", "pipe"] },
    );
    return gen;
  } catch (err) {
    console.error(`[motion] no poster for ${path.basename(videoPath)}: add ${base}.poster.png or install ffmpeg`);
    return null;
  }
}

/** Turns <img src="*.mp4"> into a video plus a print still. */
function embedVideos(html) {
  let found = false;
  const out = html.replace(
    /<img\s+([^>]*?)src="([^"]+)"([^>]*?)\/?>/gi,
    (match, before, src, after) => {
      if (!VIDEO_EXT.test(src) || src.includes("://") || !src.startsWith("/")) return match;
      const file = decodeURIComponent(src);
      if (!fs.existsSync(file)) return match;
      found = true;
      const alt = ((before + after).match(/alt="([^"]*)"/) || [])[1] || "";
      const poster = posterFor(file);
      const posterAttr = poster ? ` poster="${poster}"` : "";
      const still = poster ? `<img class="motion-poster" src="${poster}" alt="${alt}">` : "";
      return `<video class="motion-video" data-motion-video src="${src}"${posterAttr} muted playsinline preload="auto" aria-label="${alt}"></video>${still}`;
    },
  );
  return { html: out, found };
}

// Runs in the built page. Without the bespoke template (PDF) the markers get
// no state and every slide keeps its final step.
const RUNTIME = `<script>
(function () {
  'use strict';
  var FRAG = 'data-bespoke-marp-fragment';
  var printing = false;
  // True from a hashchange or popstate until the task that handles it ends:
  // bespoke's own listeners run in that task, and so do the mutations they make.
  var jumping = false;
  function jump() { jumping = true; setTimeout(function () { jumping = false; }, 0); }
  window.addEventListener('hashchange', jump, true);
  window.addEventListener('popstate', jump, true);
  function slideOf(el) { return el.closest('svg[data-marpit-svg]') || el.closest('section'); }
  // data-motion-dir says how the current step was reached: "back" when the
  // step went down or the slide was entered past step 0 (from the next
  // slide), so the theme shows that step settled instead of replaying it.
  function syncSteps() {
    document.querySelectorAll('section[data-steps]').forEach(function (s) {
      var marks = s.querySelectorAll(':scope > .motion-marker');
      if (!marks.length || !marks[0].hasAttribute(FRAG)) return;
      var n = printing ? marks.length : 0;
      if (!printing) marks.forEach(function (m) { if (m.getAttribute(FRAG) === 'active') n++; });
      var slide = slideOf(s);
      var active = !!slide && slide.classList.contains('bespoke-marp-active');
      var prev = Number(s.getAttribute('data-step'));
      var dir = s.getAttribute('data-motion-dir');
      // Back only when the step goes down on the slide being shown, or the
      // slide is entered past step 0. Initial load and forward entry are forward.
      if (n !== prev) dir = n < prev && s._motionActive ? 'back' : 'fwd';
      if (active && !s._motionActive && n > 0) dir = 'back';
      if (!dir) dir = 'fwd';
      // The first step this script sets, the step a slide has when it is
      // entered, and any step set while the slide is off screen apply without
      // fading: until then the slide shows the final step of the build, or the
      // step it left, and a fade from there would show the wrong parts for a
      // moment, or run off screen and show at entry.
      //
      // Bespoke also gives a slide it enters by a link or the history the step
      // count of the slide it left, then resets it to 0. That reset is part of
      // the jump, not a step the viewer took, so a change made while a
      // hashchange or popstate is being handled applies without fading too.
      var snap = !s._motionInit || !active || !s._motionActive || jumping;
      s._motionInit = true;
      s._motionActive = active;
      if (dir && s.getAttribute('data-motion-dir') !== dir) s.setAttribute('data-motion-dir', dir);
      if (prev !== n) {
        if (snap) s.setAttribute('data-motion-snap', '');
        s.setAttribute('data-step', String(n));
        if (snap) { void s.getBoundingClientRect(); s.removeAttribute('data-motion-snap'); }
      }
    });
  }
  function syncVideos() {
    document.querySelectorAll('video[data-motion-video]').forEach(function (v) {
      var slide = slideOf(v);
      var active = !!slide && slide.classList.contains('bespoke-marp-active');
      if (active && !v._motionActive) { v.currentTime = 0; var p = v.play(); if (p && p.catch) p.catch(function () {}); }
      if (!active && v._motionActive) v.pause();
      v._motionActive = active;
    });
  }
  function sync() { syncSteps(); syncVideos(); }
  new MutationObserver(sync).observe(document.documentElement, {
    subtree: true, attributes: true, attributeFilter: [FRAG, 'class']
  });
  window.addEventListener('beforeprint', function () { printing = true; syncSteps(); });
  window.addEventListener('afterprint', function () { printing = false; syncSteps(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', sync); else sync();
})();
</script>`;

/**
 * Applies steps and video to a Marp render result ({ html, css }) in place.
 * Run after SVG inlining and progress bars, before the closing scripts.
 */
function applyMotion(result, { printSteps = false } = {}) {
  const steps = markSteppedSections(result.html);
  const video = embedVideos(steps.html);
  let html = video.html;
  if (printSteps && steps.deckMax > 0) html = expandStepsForPrint(html);
  if (steps.deckMax > 0) result.css += stepCss(steps.deckMax);
  if (video.found) result.css += VIDEO_CSS;
  if (steps.deckMax > 0 || video.found) {
    html = html.includes("</body>") ? html.replace("</body>", RUNTIME + "\n</body>") : html + "\n" + RUNTIME;
  }
  result.html = html;
  return result;
}

module.exports = { applyMotion, maxStep, stepCss, posterFor };
