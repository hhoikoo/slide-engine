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

## Citations

Mark a sourced claim with `<sup>[research:{id}]</sup>`, where `{id}` is the research doc's front matter id. Then run:

```bash
node engine/scripts/generate-citation-map.js presentations/pNNN
```

It numbers citations by first appearance, rewrites the markers, writes `research/citation-map.md` and a references section file. Re-running keeps numbers already assigned and rewrites the same references file. The file is named after the highest content section and sorts before a closing section. Mark the closing section (for example a thank-you slide) with `<!-- closing -->` anywhere in its file, and give it a higher number than the content sections, such as `99.md`. A research doc with an empty or missing `url:` gets an entry without a link.

## Whitelabel builds

Wrap vendor-only content in `<!-- vendor-start -->` and `<!-- vendor-end -->`, and whitelabel-only content in `<!-- whitelabel-start -->` and `<!-- whitelabel-end -->`. `make html-wl` and `make pdf-wl` strip vendor blocks and apply the literal find-and-replace pairs under `substitutions:` in `variants.yaml` (longest key first).
