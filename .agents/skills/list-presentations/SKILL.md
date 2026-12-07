---
name: list-presentations
description: List every deck with how far it has come and whether it is deployed. Usage: /list-presentations
---

# List presentations

Read `presentations/index.md` for IDs and names. For each deck, look at what is on disk:

- state: `brief` when only `brief.md` or `outline.md` exists, `draft` when `sections/` has slides, `legacy` for p001 to p017
- theme: `theme:` in `sections/00.md`
- slides: count of slide separators across `sections/`, roughly
- deployed: whether `public/<name>/index.html` and `public/<name>/slides.pdf` exist

Print one table: ID, name, state, theme, slides, HTML, PDF. The names come from an encrypted file, so they stay in this chat and out of anything committed.
