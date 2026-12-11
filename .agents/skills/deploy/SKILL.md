---
name: deploy
description: Build HTML and deploy to GitHub Pages. Usage: /deploy [presentation-name]
argument-hint: "[presentation-name]"
---

# Deploy

Build a presentation and publish it to GitHub Pages. Optionally also publish the PDF.

Built artifacts are committed to `public/{human-readable-name}/` on main. GitHub Actions deploys to Pages.

## Input

The argument is an optional deck: `pNNN` or a name from `presentations/index.md`.

## Resolve presentation

1. If an identifier is given, check if it matches a directory in `presentations/` directly (opaque ID). If not, read `presentations/index.md` and find the matching entry by substring.
2. If not given, use the presentation from earlier in this conversation.
3. If neither, ask the user.

## Workflow

1. Resolve the presentation directory. Look up the human-readable name from `presentations/index.md` for the public directory name.
2. Run `/build html` for that presentation.
3. Copy the built HTML:
   ```
   mkdir -p public/{human-readable-name}
   cp presentations/{id}/output/slides.html public/{human-readable-name}/index.html
   ```
   If the build made `output/media/` (`html` writes `media/`; `html-wl` writes `media-wl/`, which this step does not copy) (the deck has videos), copy it too, or the videos do not play:
   ```
   rm -rf public/{human-readable-name}/media
   cp -R presentations/{id}/output/media public/{human-readable-name}/media
   ```
   The built page loads its fonts from `output/fonts/` (and other leftover assets from `output/assets/`), next to the HTML. Copy them too, or the page falls back to system fonts:
   ```
   rm -rf public/{human-readable-name}/fonts public/{human-readable-name}/assets
   cp -R presentations/{id}/output/fonts public/{human-readable-name}/fonts
   test ! -d presentations/{id}/output/assets || cp -R presentations/{id}/output/assets public/{human-readable-name}/assets
   ```
   If `output/slides.html` is missing and `output/slides.html.rejected` exists, the build failed its path check: fix the cause, rebuild, and do not publish.
4. Ask the user if they also want to publish the PDF. If yes:
   - Run `/build pdf` if not already built.
   - `cp presentations/{id}/output/slides.pdf public/{human-readable-name}/slides.pdf`
5. Regenerate the index page: scan all directories in `public/` matching `20*/`, update `public/index.html` with links to each.
6. Commit, naming the deck by ID only (the `public/` folder name may reveal the topic, the message may not):
   ```
   git add public/
   git commit -m "Deploy pNNN"
   ```
7. Push to origin: `git push`. This goes straight to main on purpose: the Pages workflow deploys only on a push to main that touches `public/`.
8. Report the Pages URL.
