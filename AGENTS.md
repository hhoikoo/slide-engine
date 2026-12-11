# Slide Engine

Marp slide decks, built from sectioned markdown with a house theme. Deck sources live under `presentations/` and are encrypted with git-crypt. Built decks are published from `public/` to GitHub Pages.

This file is the instructions for every agent CLI. `CLAUDE.md` is a symlink to it. It holds no `@` imports, because Codex and agy do not follow them.

## Models

Read `models.md` at the start of deck work and follow its division of tasks between models. It names which model plans, researches, reviews and writes, with the exact command for each. It changes when the owner asks; edit it then, and nothing else needs to change.

Run other models (Codex, Neon, any non-Claude CLI) as Herdr terminals started with `/work:spawn`, so the owner can see and drive them. Use the one-shot form only on hosts without Herdr.

## Making a deck

Three steps, each a skill. Use judgement about when to move on, go back, or skip one for a small change.

1. `deck-brief`: write `brief.md` and settle the structure in `outline.md` with the author.
2. `deck-draft`: turn the outline into section files and figures. The words come from the writer model named in `models.md`.
3. `deck-iterate`: build, look at the render, and refine with the author until they call it done.

What a deck folder holds and how Marp source is written: `docs/authoring.md`.
Slide-specific writing rules (register, optional titles, less text): `docs/slide-style.md`.
Layout classes of each theme: `docs/guide.md`.

General prose rules live in the `prose-rules` skill and the slop check in the `slop-check` skill, both from the `writing` plugin. Hand-built SVG figures use the `diagram` skill from the `diagram` plugin. When a plugin is missing, say so instead of working from memory.

Decks p001 to p017 predate this setup and use the `bai-flat` theme. Leave them as they are; edit one only when the owner asks, and do not migrate it.

## Privacy

git-crypt encrypts file contents, never paths. Everything outside the encrypted files is public: this repo is public on GitHub. So a deck's topic appears only inside files under `presentations/` and in `public/`, which is published on purpose.

- Commit messages, branch names, PR titles and bodies, tags: refer to a deck by its ID only. `Add p007` or `Update p007 sections`, never a topic word.
- File names under `presentations/` are opaque: `sections/03.md`, `research/r02.md`, `images/figures/f04.svg`. The description of each lives inside an encrypted file (`images/figures/INDEX.md` for figures).
- File names elsewhere (scripts, configs, docs) carry no topic words.
- Names of people, companies and products a deck discusses follow the same rule.

If unsure whether a word leaks the topic, leave it out.

## Encryption

On a fresh machine run `make setup` (git-crypt, gnupg, fswatch, uv, npm deps), then `make unlock`. It prints how to bring the key over when it is missing.

A new worktree has no key, so a plain `git worktree add` fails on the smudge filter. Create it with `--no-checkout`, copy `.git/git-crypt/keys/default` to `.git/worktrees/<name>/git-crypt/keys/default`, then run `git checkout HEAD -- .` inside it.

## Build

```bash
make html    DIR=presentations/pNNN
make pdf     DIR=presentations/pNNN
make html-wl DIR=presentations/pNNN   # whitelabel variant
make pdf-wl  DIR=presentations/pNNN
make watch   DIR=presentations/pNNN   # rebuild HTML on every source change
make lint    DIR=presentations/pNNN   # slop-lint from the writing plugin
```

The theme comes from the deck's `theme:` front matter in `sections/00.md`, falling back to `minimal-dark`. New decks are dark by default; `theme: minimal` gives the light version of the same design. Passing `THEME=` on the command line overrides the front matter, so do not pass it by habit.

marp-cli fails under Node 26. Use Node 24, for example `mise exec node@24.22.2 -- make html DIR=...`.

Built HTML and PDF must carry no local absolute path: the build copies fonts to `output/fonts/` next to the HTML (deploy copies the folder), and `engine/scripts/check-paths.js` fails the build (reading PDF text needs `uv`, which `make setup` installs) on the builder's home folder, `file://`, `/Users/` or `/home/`, and renames the failing output to `.rejected`. Deck text that quotes such a path fails it too.

`slides.md` and `output/` are build artifacts. Edit `sections/`, never `slides.md`.

## Layout

```
AGENTS.md, CLAUDE.md     these instructions (CLAUDE.md is a symlink)
models.md                which model does which task
Makefile                 build targets
docs/                    authoring.md, slide-style.md, guide.md
engine/                  marp.config.js and build scripts
themes/minimal/          light theme; holds the layouts and the figure palette
themes/minimal-dark/     default theme for new decks: minimal's layouts in dark colours
themes/bai-flat/         theme of decks p001 to p017
fonts/                   shared font files and licences
presentations/           deck sources, encrypted; index.md maps IDs to names
public/                  published HTML and PDF
.agents/skills/          skills for every CLI
.claude/skills/          one symlink per skill, for Claude Code
```

## Skills

| Skill | Use |
|---|---|
| `deck-brief` | Brief and structure for a new or existing deck |
| `deck-draft` | Section files and figures from the outline |
| `deck-iterate` | Refine against the render with the author |
| `research` | Save a source as `research/rNN.md` |
| `fetch-image` | Download an image as the next `fNN` |
| `build` | Build HTML or PDF |
| `inspect` | Screenshot slides and look for layout problems |
| `deploy` | Publish a built deck to GitHub Pages |
| `list-presentations` | Every deck with its state and deploy status |
| `commit` | Commit with an opaque message |

A new skill goes in `.agents/skills/<name>/SKILL.md`, with a symlink `.claude/skills/<name> -> ../../.agents/skills/<name>`. Keep skill bodies portable: no Claude-only variables.
