# Authoring a deck

What a deck folder holds and how its Marp source is written. Layout classes per theme are in `docs/guide.md`.

## Deck folder

```
presentations/pNNN/
  brief.md                  audience, purpose, takeaway, claims with sources, constraints, open questions
  outline.md                one entry per slide: what it must carry, layout, figure
  research/rNN.md           one source per file, written by the research skill
  sections/00.md            front matter only
  sections/NN.md            slides, several per file
  images/figures/fNN.<ext>  figures
  images/figures/INDEX.md   figure registry: fNN, slides, description
  variants.yaml             optional whitelabel substitutions
  output/                   build output, gitignored
```

Every name is opaque because paths are public (see AGENTS.md, Privacy). Decks p001 to p017 have older files (`synopsis.md`, `draft/`); leave them.

### brief.md

Prose. Who is in the room, what they already know, what they care about and what changes for them from their side (not the side of whoever installs or runs the product); what the talk is for; the one thing the audience should leave with; every claim the deck makes, each with its source (`rNN`, a URL, or "author"); constraints (language, length in minutes); the cover: the presenter's name and the event, which go on the cover and in the `header:` line; open questions. A claim without a source is an open question until it has one.

### outline.md

One entry per slide, in order. The heading is an internal label, never slide text.

```markdown
## 4. Why the cache missed
- carries: key held a request timestamp; every request missed; p99 1.4 s -> 90 ms after removing it
- source: r02
- layout: two-col
- figure: f03
```

`carries` holds the facts and numbers as notes, not slide copy: what this audience needs to know, as far as the source supports it, each point on one slide only, and a command as what it does rather than its syntax. `layout` names a class from `docs/guide.md`. A slide has no title unless the entry adds `title: <why the audience must read it first>`; the writer gives a title only where that line is. `source` and `figure` are optional.

### images/figures/INDEX.md

The registry and the only place a figure number is allocated. Take the next free `fNN`, add the row, then create the file.

```markdown
| File | Slides | Description |
|---|---|---|
| f00.svg | 2 | read path from client to cache tier |
| f01.png | 5, 6 | vendor block diagram from the product page |
```

The file is encrypted, so descriptions may be concrete.

## Section files

`sections/00.md` holds the front matter and, if needed, a deck-wide `<style>` block:

```markdown
---
marp: true
theme: minimal-dark
paginate: true
html: true
header: "Event name"
---
```

`header:` is the event name, never the deck topic.

Other files hold slides separated by `---`, with no leading `---` in a file. The assembler joins files in name order into `slides.md`.

```markdown
<!-- _class: two-col -->

## Cache key carried a timestamp

- ...

---

![Read path from client to cache tier](images/figures/f00.svg)
```

## Marp details

- `<!-- _class: name -->` is the first line of its slide. Older decks put a `<!-- _slide: S.n -->` marker before it; the assembler strips those.
- Leave a blank line before and after every `<div>` inside a slide, or the markdown inside it does not render.
- To break a title or bullet at a chosen point, put `<br>` there (`## First clause<br>second clause`). It works because the build runs Marp with `--html`. The theme's `text-wrap: balance` keeps the explicit break.
- Local images use paths relative to the deck. Theme assets use `/assets/...`.
- Speaker notes are an HTML comment after all slide content.
- Hand-built SVG figures (the `diagram` skill) use only the palette in `themes/minimal/diagram-tokens.json`; pass it to the linter with `--tokens`. The same file then renders in `minimal` and `minimal-dark`, which maps each palette colour onto its dark token. For a `bai-flat` deck, read the `:root` variables in `themes/bai-flat/theme.css`. A ```mermaid block also works and is rendered by mermaid-cli; use it for quick or throwaway diagrams.

## Motion

Two mechanisms, both in `engine/motion.js`. When to use motion and how it should look is in `docs/motion.md`.

### Steps

An element with `data-at="k"` stays hidden until step k of its slide, then fades in. It can be HTML in a section file or a group inside an SVG figure, since the engine inlines `<img src="*.svg">`:

```xml
<g data-at="1"><rect class="box" .../><text ...>cache</text></g>
<g data-at="2"><path class="flow" d="..."/></g>
```

An element with `data-until="m"` is hidden again from step m on. With `data-at="k"` as well, it shows for steps k up to m minus 1; without it, it shows from step 0. Use it for a part that a later step replaces, so the steps of one figure live in one SVG:

```xml
<g data-until="2"><path class="flow" d="..."/></g>   <!-- steps 0 and 1 -->
<g data-at="2"><path class="flow" d="..."/></g>      <!-- from step 2 -->
```

The slide gets `data-steps="N"`, the largest k or m, and `data-step` holds the current step from 0 to N. There is no upper limit on N. In the HTML build, the next key advances the steps before it moves to the next slide, and going back into a slide lands on its last step. The slide also gets `data-motion-dir`: `fwd` after a step forward, `back` after a step back or when the slide is entered backwards past step 0.

For a step that changes how something looks without revealing anything, key CSS on `data-step` in the deck's `<style>` block in `sections/00.md`. A step that only restyles needs a step count: put `data-steps="N"` on the figure's `<svg>` or on any element of the slide, and the larger of that and the largest `data-at` wins.

```css
section .f03-cache { transition: transform .8s cubic-bezier(.6,0,.2,1); transform-box: fill-box; }
section[data-step="3"] .f03-cache { transform: translateX(120px); }
```

Give the selector one rule per step that needs the look, because CSS cannot compare numbers. Put step classes and their CSS in the deck's `<style>`, never in the figure's own `<style>`: the engine prefixes every class that a figure's `<style>` names, so a rule outside it no longer matches. `data-at`, `data-until` and `data-steps` are never renamed.

The PDF shows every stepped slide at its last step, with transitions and CSS animations fixed at their end state, so no print rule per slide is needed. To print one page per step, from step 0 to N, build with `PRINT_STEPS=1`:

```bash
mise exec node@24.22.2 -- make pdf DIR=presentations/pNNN PRINT_STEPS=1
```

A merged step figure goes in `images/figures/` like any figure, with its series `fNNa.svg`, `fNNb.svg` beside it. When a step puts a new part where an old one was (their boxes overlap by more than 30 percent), `merge_steps.py` marks the new part to wait until the old one has left; the class of the text does not matter. An HTML caption (`<p class="cap" data-at="2">`) is not merged, so the theme gives a `cap` element that default delay.

### Video

A markdown image whose file is `.mp4`, `.webm` or `.mov` becomes a muted video that plays from the start each time its slide is entered and pauses when the slide is left:

```markdown
![Request path, animated](images/figures/f05.webm)
```

The video is registered in `images/figures/INDEX.md` like any figure. Use a transparent WebM, as `docs/motion.md` explains. Print shows a still: `f05.poster.png` (or `.jpg`) next to the video when it exists, or else the last frame, which the build extracts with ffmpeg into `images/generated/`, keeping the WebM's transparency. `make html` empties `output/media/`, copies the video and its still there (`make html-wl` does the same in `output/media-wl/`), and the deploy skill copies that folder next to `index.html`.

### Checking motion

`engine/test/steps` is a small test deck of stepped slides, a video and a Mermaid diagram. After a change to the engine, build it and run its check, which steps through the deck in headless Chrome and saves screenshots to `engine/test/steps/output/shots/`:

```bash
mise exec node@24.22.2 -- make html DIR=engine/test/steps
mise exec node@24.22.2 -- node engine/test/steps/check.js
python3 engine/motion-tools/test_merge_steps.py
python3 engine/motion-tools/test_lint.py
engine/motion-tools/regress.sh main /path/to/gallery   # merge every gallery series on main and here; exit 1 when a static part becomes a replaced part
```

The test deck covers the engine rules: tier delays along a chain of links, a replaced caption, a repainted box, going back, entering a slide backwards or by link without a fade from a stale step, a deck's `--d-extra`, print, video and `record.cjs`. Add a slide to it for each new rule.

## Citations

Mark a sourced claim with `<sup>[research:{id}]</sup>`, where `{id}` is the research doc's front matter id. Then run:

```bash
node engine/scripts/generate-citation-map.js presentations/pNNN
```

It numbers citations by first appearance, rewrites the markers, writes `research/citation-map.md` and a references section file. Re-running keeps numbers already assigned and rewrites the same references file. The file is named after the highest content section and sorts before a closing section. Mark the closing section (for example a thank-you slide) with `<!-- closing -->` anywhere in its file, and give it a higher number than the content sections, such as `99.md`. A research doc with an empty or missing `url:` gets an entry without a link.

## Whitelabel builds

Wrap vendor-only content in `<!-- vendor-start -->` and `<!-- vendor-end -->`, and whitelabel-only content in `<!-- whitelabel-start -->` and `<!-- whitelabel-end -->`. `make html-wl` and `make pdf-wl` strip vendor blocks and apply the literal find-and-replace pairs under `substitutions:` in `variants.yaml` (longest key first).
