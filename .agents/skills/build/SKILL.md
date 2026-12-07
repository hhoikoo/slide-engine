---
name: build
description: Build a deck to HTML or PDF. Usage: /build [html|pdf|html-wl|pdf-wl] [deck]
argument-hint: "[html|pdf|html-wl|pdf-wl] [deck]"
---

# Build

The argument may hold a format (`html` by default, `pdf`, `html-wl`, `pdf-wl`) and a deck, in any order. A deck is a `pNNN` or a name matched in `presentations/index.md`. With no deck, use the one from this conversation, or ask.

Run the matching target with Node 24:

```bash
mise exec node@24.22.2 -- make html DIR=presentations/pNNN
```

Do not pass `THEME=`. The deck's `theme:` front matter picks the theme, and a command-line THEME overrides it.

On success, report the path (`output/slides.html`, `slides.pdf`, `slides-wl.html` or `slides-wl.pdf`) and open an HTML build with `open`. On failure, read the error and fix or explain it.
