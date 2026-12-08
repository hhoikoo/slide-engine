---
name: inspect
description: Screenshot a deck's slides from the real render and look for layout problems. Usage: /inspect [slide-number] [deck]
argument-hint: "[slide-number] [deck]"
---

# Inspect

The argument may hold a slide number (all slides when absent) and a deck (`pNNN` or a name in `presentations/index.md`; otherwise the deck from this conversation, or ask).

1. Build HTML first (the `build` skill). It writes `slides.md` and the merged theme the screenshots need.
2. Render PNGs from the deck in place, so relative image paths resolve:

```bash
D=presentations/pNNN
THEME=$(sed -n 's/^theme:[[:space:]]*//p' $D/sections/00*.md | head -1 | tr -d '"'"'"' ')
mkdir -p $D/output/screenshots
THEME_DIR="$PWD/themes/${THEME:-minimal-dark}" mise exec node@24.22.2 -- ./node_modules/.bin/marp --no-stdin \
  --config "$PWD/engine/marp.config.js" \
  --theme-set $D/output/.merged-theme.css --theme $D/output/.merged-theme.css \
  --html --allow-local-files --images png --image-scale 2 \
  -o $D/output/screenshots/slides.png $D/slides.md
```

marp-cli fails under Node 26, hence the pinned Node 24. Without the merged theme and `--allow-local-files`, Marp falls back to its default theme and system fonts, and the screenshots show a layout that does not exist.

3. Read the PNGs. The file number (`slides.NNN.png`) is the slide number; do not infer it from section files.
4. Report per slide: overflow, shrunk text, density, empty or broken slides, image size and legibility, spacing, a title the slide does not need. Name the section file to change.
