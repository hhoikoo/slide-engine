"use strict";

// Interactive slides for the Marp engine. Called from marp.config.js on the
// rendered HTML, after applyMotion; docs/authoring.md describes how a deck
// uses it and docs/motion.md the rules a component follows.
//
// A component is an element with data-interactive="name" in a slide, plus a
// script that defines it:
//
//   <div data-interactive="dial" data-poster="images/figures/f05.png"> ... </div>
//   <script type="module" src="components/c01.js"></script>
//
// Script. A <script type="module" src="file.js"> with a local path is
// replaced by an inline module with the file's text, unescaped, so the
// markdown renderer never sees the code. The path resolves against the deck
// folder. A src with a scheme (a pinned CDN module) is left alone. Inline
// modules are scoped to themselves and run after the page is parsed, when
// window.Interactive (RUNTIME below) exists.
//
// Poster. data-poster names a still image, or a video whose last frame is
// used, relative to the deck folder. The build puts it into the component as
// <img class="ix-poster">. Print and PDF show only that still, as they show
// the still of a video. Without a poster the live component prints as it is.
//
// Lifecycle, pointer and keys: see RUNTIME and docs/motion.md.

const fs = require("fs");
const path = require("path");
const { posterFor } = require("./motion");

const VIDEO_EXT = /\.(mp4|webm|mov)$/i;

/** Resolves a deck-relative file name; null when it does not exist. */
function resolveFile(name, srcDir) {
  const file = decodeURIComponent(name);
  const abs = path.isAbsolute(file) && fs.existsSync(file) ? file : srcDir ? path.resolve(srcDir, file) : file;
  return fs.existsSync(abs) ? abs : null;
}

/** JS text that can sit inside <script> without ending it early. */
function escapeForScript(js) {
  return js.replace(/<\/(script)/gi, "<\\/$1").replace(/<!--/g, "\\x3C!--");
}

/** Replaces <script type="module" src="local.js"></script> by the file's text. */
function inlineScripts(html, srcDir) {
  let count = 0;
  const out = html.replace(
    /<script\b([^>]*?)\bsrc="([^"]+)"([^>]*)>\s*<\/script>/gi,
    (match, before, src, after) => {
      const attrs = before + after;
      if (!/\btype="module"/.test(attrs) || src.includes("://")) return match;
      const file = resolveFile(src, srcDir);
      if (!file) {
        console.error(`[interactive] script not found: ${src}`);
        return match;
      }
      count++;
      return `<script type="module" data-ix-src="${path.basename(file)}">\n${escapeForScript(fs.readFileSync(file, "utf8"))}\n</script>`;
    },
  );
  return { html: out, count };
}

/** Puts the print still into each component that names a poster. */
function addPosters(html, srcDir) {
  let found = 0;
  const out = html.replace(
    /<([a-z][a-z0-9]*)\b([^>]*\sdata-interactive(?=[\s=>])[^>]*)>/gi,
    (match, tag, attrs) => {
      found++;
      const named = (attrs.match(/\sdata-poster="([^"]+)"/) || [])[1];
      if (!named) return match;
      const file = resolveFile(named, srcDir);
      const still = file && (VIDEO_EXT.test(file) ? posterFor(file) : file);
      if (!still) {
        console.error(`[interactive] no poster for ${named}`);
        return match;
      }
      const alt = (attrs.match(/\saria-label="([^"]*)"/) || [])[1] || "";
      return `<${tag}${attrs} data-has-poster><img class="ix-poster" src="${still}" alt="${alt}">`;
    },
  );
  return { html: out, found };
}

// !important because theme rules for section img are more specific.
const CSS = `
img.ix-poster { display: none !important; }
@media print {
  [data-has-poster] > :not(.ix-poster) { display: none !important; }
  [data-has-poster] > img.ix-poster { display: block !important; width: 100%; height: 100%; object-fit: contain; }
}
`;

// Runs in the built page; defines window.Interactive. Without the bespoke
// template (PDF) no slide is ever active, so no hook runs.
const RUNTIME = `<script>
(function () {
  'use strict';
  var ACTIVE = 'bespoke-marp-active';
  var defs = {}, comps = [], bound = [], lastIdx = -1;
  var BUTTON = 'button, summary';
  function slides() { return [].slice.call(document.querySelectorAll('svg[data-marpit-svg]')); }
  function svgOf(el) { return el.closest('svg[data-marpit-svg]'); }
  function call(c, name, arg) {
    var f = c.hooks[name];
    if (typeof f !== 'function') return;
    try { f.call(c.hooks, arg); } catch (e) { console.error('[interactive] ' + c.name + '.' + name, e); }
  }
  function stop(e) { e.stopPropagation(); }

  // The slide is scaled to the window, so a pointer delta in screen pixels
  // is not a delta in the pixels of the element. Scale by the element's own
  // size (a canvas: its width and height attributes) over its box on screen.
  function surface(el) {
    var r = el.getBoundingClientRect();
    return {
      r: r,
      sx: (el.width || el.offsetWidth || r.width) / (r.width || 1),
      sy: (el.height || el.offsetHeight || r.height) / (r.height || 1)
    };
  }
  function drag(el, h) {
    var last = null;
    el.style.touchAction = 'none';
    el.style.cursor = 'grab';
    // Bespoke Marp moves on mouse clicks, touch swipes and the wheel.
    ['mousedown', 'mousemove', 'mouseup', 'touchstart', 'touchmove', 'touchend', 'click', 'dblclick']
      .forEach(function (t) { el.addEventListener(t, stop); });
    function point(e, first) {
      var s = surface(el);
      var x = (e.clientX - s.r.left) * s.sx, y = (e.clientY - s.r.top) * s.sy;
      var p = { x: x, y: y, dx: first ? 0 : (e.clientX - last.x) * s.sx, dy: first ? 0 : (e.clientY - last.y) * s.sy, sx: s.sx, sy: s.sy, event: e };
      last = { x: e.clientX, y: e.clientY };
      return p;
    }
    el.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      stop(e);
      try { el.setPointerCapture(e.pointerId); } catch (x) {}
      el.style.cursor = 'grabbing';
      if (h.down) h.down(point(e, true));
    });
    el.addEventListener('pointermove', function (e) {
      if (!last) return;
      stop(e);
      if (h.move) h.move(point(e, false));
    });
    function end(e) {
      if (!last) return;
      stop(e);
      el.style.cursor = 'grab';
      var p = point(e, false);
      last = null;
      if (h.up) h.up(p);
    }
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    if (h.wheel) el.addEventListener('wheel', function (e) { stop(e); e.preventDefault(); h.wheel(e.deltaY, e); }, { passive: false });
    else el.addEventListener('wheel', stop);
  }

  // Keys. Bespoke Marp already leaves the keys of a focused button or input
  // to it, so arrows would stop moving the slide after a click on a button.
  // A pointer click therefore releases the control's focus; a keyboard
  // activation keeps it (Tab moves on). A component that lists keys in
  // data-keys keeps them while focus is inside it (data-keys="all" keeps every
  // key); click outside it or Tab away, and the arrows move the slide again.
  function bindSection(section) {
    if (bound.indexOf(section) >= 0) return;
    bound.push(section);
    section.addEventListener('click', function (e) {
      // only buttons: a text field must keep its focus
      var c = e.target instanceof Element && e.target.closest(BUTTON);
      if (c && e.detail > 0) c.blur();
    });
    section.addEventListener('keydown', function (e) {
      var t = e.target;
      if (!(t instanceof Element)) return;
      var root = t.closest('[data-interactive][data-keys]');
      if (!root) return;
      var keys = root.getAttribute('data-keys').split(/\\s+/);
      if (keys.indexOf('all') >= 0 || keys.indexOf(e.key) >= 0) e.stopPropagation();
    });
  }

  function mount(name, root) {
    var section = root.closest('section');
    if (!section || root._ixMounted) return;
    root._ixMounted = true;
    bindSection(section);
    if (root.hasAttribute('data-keys') && !root.hasAttribute('tabindex')) root.setAttribute('tabindex', '0');
    var c = { name: name, root: root, svg: svgOf(root), section: section, active: false, visited: false, loops: [], hooks: {} };
    var ctx = {
      root: root, section: section, name: name, drag: drag,
      // a CSS custom property of the theme, so a canvas can use its colours
      token: function (n, fallback) { var v = getComputedStyle(root).getPropertyValue(n).trim(); return v || fallback; },
      // a frame loop that runs only while the slide is shown
      frames: function (fn) {
        var l = { fn: fn, id: 0, on: false };
        function tick(t) { if (!l.on) return; if (!root.isConnected) { l.on = false; return; } fn(t); l.id = requestAnimationFrame(tick); }
        l.start = function () { if (!l.on) { l.on = true; l.id = requestAnimationFrame(tick); } };
        l.stop = function () { l.on = false; cancelAnimationFrame(l.id); };
        c.loops.push(l);
        return l;
      }
    };
    try { c.hooks = defs[name](ctx) || {}; } catch (e) { console.error('[interactive] ' + name, e); }
    comps.push(c);
    sync();
  }

  function sync() {
    // The overview is an iframe of the same page: it shows every slide and
    // must not run a component.
    if (document.body && document.body.dataset.bespokeView === 'overview') return;
    var all = slides(), idx = -1;
    all.forEach(function (s, i) { if (s.classList.contains(ACTIVE)) idx = i; });
    var dir = lastIdx >= 0 && idx >= 0 && idx < lastIdx ? 'back' : 'fwd';
    comps.forEach(function (c) {
      var on = !!c.svg && c.svg.classList.contains(ACTIVE);
      if (on && !c.active) {
        c.active = true;
        if (!c.section.hasAttribute('data-steps')) c.section.setAttribute('data-motion-dir', dir);
        if (c.visited) call(c, 'reset');
        c.visited = true;
        c.loops.forEach(function (l) { l.start(); });
        call(c, 'enter', { dir: dir });
      } else if (!on && c.active) {
        c.active = false;
        c.loops.forEach(function (l) { l.stop(); });
        call(c, 'leave');
      }
    });
    if (idx >= 0) lastIdx = idx;
  }

  window.Interactive = {
    // Defines a component: factory(ctx) runs once for each element with
    // data-interactive="name" and returns the hooks enter, leave, reset and
    // demo (all optional).
    define: function (name, factory) {
      defs[name] = factory;
      [].slice.call(document.querySelectorAll('[data-interactive="' + name + '"]')).forEach(function (r) { mount(name, r); });
    },
    // For record.cjs: the demo path of the components on slide n (0-based).
    // null: no component; steps null: a component without a demo.
    demoPlan: function (n) {
      var svg = slides()[n], list = comps.filter(function (c) { return c.svg === svg; });
      if (!list.length) return null;
      var steps = [];
      list.forEach(function (c) { if (Array.isArray(c.hooks.demo)) steps = steps.concat(c.hooks.demo); });
      return { components: list.length, steps: steps.length ? steps : null };
    },
    // Where a demo step aims: the box on screen of a selector in slide n.
    rectOf: function (n, selector) {
      var svg = slides()[n];
      var el = svg && (svg.querySelector(selector || '[data-drag]') || svg.querySelector('[data-interactive]'));
      if (!el) return null;
      var r = el.getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width, h: r.height };
    }
  };
  new MutationObserver(sync).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['class', 'data-bespoke-view'] });
})();
</script>`;

/** Inlines component scripts and posters in a Marp render result in place. */
function applyInteractive(result, { srcDir } = {}) {
  const scripts = inlineScripts(result.html, srcDir);
  const posters = addPosters(scripts.html, srcDir);
  let html = posters.html;
  if (posters.found > 0 || scripts.count > 0) {
    result.css += CSS;
    // before the component scripts, so window.Interactive exists for them
    html = html.includes("</body>") ? html.replace("</body>", RUNTIME + "\n</body>") : html + "\n" + RUNTIME;
  }
  result.html = html;
  return result;
}

module.exports = { applyInteractive, escapeForScript };
