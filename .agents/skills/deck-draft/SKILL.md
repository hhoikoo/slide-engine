---
name: deck-draft
description: Turn a deck's outline into section files and figures. The writer model from models.md writes the words; this skill prepares its input, draws or fetches the figures, builds and checks. Use after deck-brief, or to redraft sections.
argument-hint: "[pNNN]"
---

# Deck draft

The goal is a deck that builds and expresses `outline.md` in the voice of `docs/slide-style.md`. The argument is the deck; with none, use the deck from this conversation, or ask.

Read `brief.md`, `outline.md`, `docs/authoring.md`, `docs/slide-style.md` and the theme's part of `docs/guide.md`. If the outline is thin or unsettled, go back to `deck-brief` instead of guessing.

## Words

The writer model in `models.md` writes every word the audience reads. Give it content to express, never a draft to fix: the brief's audience section, the whole outline with the sections it writes marked (so it sees what other slides already say), and the files `models.md` lists. Ask it to write `sections/NN.md` directly, grouping slides into files of a few related slides each. Start it as a Herdr terminal as `models.md` describes ("Running another model"): write the input to a prompt file that names the section files to write, spawn with `--template agy-neon`, wait with `hc wait`, then read what it wrote.

Do not write the slide text yourself. If the writer cannot run, tell the author and ask before using another model.

## Figures

Draw each hand-built figure with the `diagram` skill. For a `minimal` or `minimal-dark` deck, pass `themes/minimal/diagram-tokens.json` as its token file, so one figure renders in both; for a `bai-flat` deck, use the `:root` colours in `themes/bai-flat/theme.css`. Fetch outside images with `fetch-image`. Figures are independent, so subagents can draw them in parallel. For a figure that shows what a system is made of or where a part fits, brief the skill with structure, not a list of names: what each component runs on or is part of, which existing part each new one replaces, and the scope the outline states (one cluster when the source names one). If such a figure comes back as a stack of bands or a strip of arrows, send it back to the skill with that containment. A request flow or timeline keeps its own shape. A figure carries names, not sentences. Get the label text from the writer the same way as slide text: list what each label must name, and place what it returns.

## Check

1. If the deck cites research, run the citation script from `docs/authoring.md` first, so the render shows the citations.
2. `make html DIR=presentations/pNNN` (Node 24, see AGENTS.md) must build.
3. Run `make lint DIR=presentations/pNNN`, then `slop-check` on all section files and figures together with the lens in `docs/slide-style.md`.
4. Look at the render with `inspect`.

For a wording problem, give the writer the slide's content and what must change, and let it write the slide again. Fix markup and layout yourself.

Show the author the built deck and move on to `deck-iterate` together.
