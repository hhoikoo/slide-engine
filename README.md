# Slide Engine

**Slides:** https://hhoikoo.github.io/slide-engine/

Marp slide decks built from sectioned markdown. Deck sources are git-crypt encrypted; only decks published to `public/` are readable.

## Setup

```bash
make setup   # git-crypt, gnupg, fswatch, npm ci, then git-crypt unlock
```

Without the key, `make setup` prints how to bring it from another machine. Run `make unlock` once it is in place.

## Build

```bash
make html DIR=presentations/pNNN
make pdf  DIR=presentations/pNNN
```

The theme comes from the deck's `theme:` front matter, `minimal-dark` by default; `theme: minimal` gives the light version. Use Node 24.

## Working with agents

`AGENTS.md` holds the instructions for Claude Code, Codex and Antigravity; `CLAUDE.md` links to it. Skills are in `.agents/skills`. `models.md` says which model does which task. Deck authoring is described in `docs/authoring.md`, slide writing rules in `docs/slide-style.md`, layout classes in `docs/guide.md`.

## Privacy

Paths, commit messages, branch names and PR text are public. Name decks by ID (`p007`) only. See `AGENTS.md`, Privacy.
