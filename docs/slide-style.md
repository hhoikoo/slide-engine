# Slide style

The rules that apply to slides and nowhere else. General prose rules (honesty, the AI writing patterns to avoid, punctuation, Korean and English specifics) are in the `prose-rules` skill of the `writing` plugin. This file adds what a slide needs on top, and wins where the two differ for a slide.

## Theme

New decks use `minimal-dark`: near-white text on near-black. `theme: minimal` in `sections/00.md` gives the light version of the same design. Draw figures in the palette `docs/guide.md` names, so they read in either.

## Slides support a talk

The speaker carries the argument out loud. A slide that reads as a complete document reads as filler and competes with the speaker.

- Two or three anchor fragments per slide. A recent deck the owner accepted landed near 17 words per slide body at the median and 38 at most.
- On a slide with a figure, add only what the figure cannot say.
- Prefer a figure to a text slide. When a figure would replace text, say how many figures that adds before drawing them, because each one is real work.
- Figures carry minimal text: names in boxes, no sentences. A figure should speak for itself, so its slide can drop the title.
- A slide that only fits after auto-shrink is two slides.

## Titles are off by default

A slide has no title unless the audience must read one first to follow it, and the outline gives that reason. Figure slides, tables whose header already says what they compare, statement slides and slides continuing the previous point need none; a title there only repeats what the slide shows. When a title is there, it states the point in sentence case, not a category ("Cache key carried a timestamp", not "Key concepts").

## Cover, dividers and closing

In English decks the cover title, each divider title and the closing slide use Title Case ("Cache Design Review", "Thank You"). They name the talk and its parts, where a content title states a point. Everything else stays in sentence case. Korean has no case, so this applies only to English text.

The cover says who is talking and where. Its title carries the event as well as the topic ("Cache Design Review: Spring Sync"), and the presenter's name goes under it. It carries no date, because the event already places the talk in time. Both come from the brief.

## The audience's side

Every slide answers what this audience cares about and what changes for them, seen from outside. A benefit to whoever installs, runs or builds the product is not their benefit unless they are those people; for a partner it is usually what gets easier for them to integrate or offer their own customers. The brief's audience section says which side to write from.

The same lens decides which facts reach a slide. Two kinds arrive in design documents and briefs as sourced facts and look like content:

- A requirement the builders work to ("debug mode must be off for any release") is a rule for them. Leave it out, or state what it gives the audience ("a test build cannot pass as a release").
- A non-goal or exclusion ("out of scope: X") goes in only when this audience would otherwise assume X is covered.

## Each point once

A point appears once in the deck, on the slide where it matters most. Selling points and things the design avoids are the usual repeats. Later slides build on the point instead of restating it, and figure labels do not echo bullets. A list carries as many items as the facts: three bullets made up to fill a slide read as filler to an expert audience.

## Commands and code

A command, flag or code name means nothing to an audience that has not seen it run. Show one only when the same or an earlier slide says what it does. Otherwise say what it does in words ("the client checks the server's identity before sending data"), which is what most audiences need anyway.

## One line, or two on purpose

Keep a title or line on one line. When it cannot fit, break it deliberately into two lines at a natural phrase break, never leaving one or two words alone on the second line. The theme's `text-wrap` rules only catch what an author misses.

## Register

- Bullets are terse fragments, one idea each, no closing period.
- Korean bullets end in a noun or in ~함, ~음, ~기, or plain ~다. Never 해요체 or 합니다체 on a slide. Use `=` or `:` to define and `->` for a sequence. A cover subtitle is a declarative headline (~였다), not a question.
- Write every bullet for the slide. Content notes from `outline.md` are a different register; trimming their endings is not enough.
- A transliterated proper noun goes in its own script (`아이리시해` becomes `Irish Sea`). When a real Korean word exists, use it (`compromise` becomes `절충`).

## What stays off a slide

- Meta bullets: time budgets, how the talk is structured, how detailed it will be. A `toc` slide replaces an agenda.
- The speaker's own company or product named as a pitch, or "this ties into our product". Frame a relevant idea as a direction worth watching and keep it subtle.
- A blanket source slide. Cite each claim where it is made with `<sup>[research:{id}]</sup>`.
- A closing recap or a trailing "open questions" slide. The last slide carries something new. A plain thank-you or Q&A divider is fine.
- Material not meant for the deck's audience. It goes in its own `pNNN`, not an appendix of this one. When such a request arrives through another session, confirm with the owner.
- Emoji. Marp turns them into images that break the line.

## Speaker notes

None by default. A note exists only for something that must be said aloud and cannot be slide content or a figure, for example a genuine uncertainty. It is a few bullet fragments, never connected prose.

## Technical claims

A talk transcript can be wrong or aspirational. Before stating a technical claim on a slide, check it against the vendor's published docs, blog or repository. Keep what is published; drop a claim made only on stage, or label it as said by the speaker in Q&A. Check product names against the vendor, since transcripts come from speech recognition.

## Reviewing slide text

A text grader passes a transcribed outline unless it is told what to look for. When running `slop-check` on slides, give it every section file and figure in one run, so a repeated point is visible, the audience section of `brief.md`, and this lens: bullets must be terse fragments, one idea each; flag anything that reads like a transcribed outline note, a full sentence, or a word count a figure could replace; flag a title the slide does not need, a title in the wrong case for its slide, a command whose meaning was never given, a builders' requirement or a non-goal this audience does not need, a list padded to three, a point made on an earlier slide, and a benefit told from the installer's side instead of the audience's.

`make lint` runs `slop-lint` with `engine/slop-lint.json`, which adds `DECK-01` for a command or flag in a bullet or table cell. Its `STR-18` flags a "no X" point found on more than one slide or figure. `FMT-02` flags a Title Case heading; on the cover, a divider or the closing slide that is the house style, so leave it.
