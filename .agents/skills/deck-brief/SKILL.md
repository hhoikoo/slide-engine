---
name: deck-brief
description: Start a deck or re-open one, and settle with the author what it says and in what order. Writes brief.md and outline.md. Use for a new deck topic, or a pNNN whose content or structure needs work.
argument-hint: "<topic | pNNN>"
---

# Deck brief

The goal is a `brief.md` and an `outline.md` the author agrees with. Together they hold everything drafting needs, so a fresh session can draft from them alone. File shapes are in `docs/authoring.md`. Which model does what is in `models.md`.

## Start

The argument is a topic or an existing `pNNN`. With neither, ask.

For a new topic, take the next `pNNN` after the highest in `presentations/index.md`, create `presentations/pNNN/` with `research/`, `sections/` and `images/figures/`, and append `| pNNN | YYYY-MM-<slug> | YYYY-MM |` to the index. The index is encrypted, so the slug may name the topic. Write `sections/00.md` with `theme: minimal-dark` (`theme: minimal` when the author wants light) and the event name as `header:`. Ask for the presenter's name and the event if unknown: the cover carries both.

For an existing deck, read what it has first and work from there.

## Brief

Write a first sketch from what the author has said, before any research. The audience section says what this audience cares about and what changes for them from outside; ask the author when that is unclear, since every slide is written from that side. It also decides which claims reach the outline: a requirement the builders work to, or a non-goal the audience would not assume, stays in the brief. A sketch written after research hides which parts were guessed. Then list every claim without a source and resolve each: research (the `research` skill keeps a source as `rNN`; a Sonnet subagent answers a question), or the author when it is their call. Never fill a gap with a plausible guess.

## Structure

Write `outline.md`: one entry per slide with what it carries, its layout and its figure, in the shape `docs/authoring.md` gives. A slide has no title unless its entry gives the reason one is needed. Look for slides a figure would say better and allocate figures in `images/figures/INDEX.md`. Length follows the material, not a slide count.

The writer expresses what the outline gives it, so the outline meets the same bar as slide text (`docs/slide-style.md`, `prose-rules`): each point on one slide, lists as long as the facts, benefits from the audience's side, no builders' requirements or unneeded non-goals in `carries`, and a command written as what it does. The cover entry carries the title with the event and the presenter's name, with no date.

## Review

Go through the brief and outline with the author, with a recommendation on each open point. Alongside, hand `brief.md` and `outline.md` to the reviewer model in `models.md` (start it as a Herdr terminal as that file describes, with a prompt that asks it to write its findings to a named file) and ask what is unsupported, missing, out of order or wrong for this audience; bring what it finds into the same conversation. Weigh it as advice. Their pushback is the point of this step. It is done when they agree the brief and structure hold; the next step is `deck-draft`.

Commit messages name the deck by ID only.
