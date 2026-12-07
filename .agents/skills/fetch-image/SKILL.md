---
name: fetch-image
description: Download an image into a deck's images/figures/ as the next opaque fNN and register it. Usage: /fetch-image <url> [description]
argument-hint: "<url> [description]"
---

# Fetch image

The argument is a URL and an optional description. The deck is the one from this conversation; ask if none.

Paths are public, so the file is always `fNN.<ext>`, never a descriptive name, and a filename from the user is not accepted. The description goes in the encrypted registry.

1. Take the `fNN` the caller reserved, or the next free one in `images/figures/INDEX.md` (registry shape in `docs/authoring.md`). An older deck with `draft/figures.md` keeps using that file as its registry.
2. Download with `curl -fsSL -o images/figures/fNN.<ext>`, taking the extension from the URL or the `Content-Type`.
3. Check the file is non-empty and its bytes match the extension.
4. Add or complete the registry row: file, slides, and a concrete description (a noun phrase, where it came from).
5. Print the reference: `![alt](images/figures/fNN.<ext>)`.
