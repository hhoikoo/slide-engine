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

## Titles are optional

Give a slide a title only when the audience must read it first to follow the slide. A figure slide, a statement slide or a slide continuing the previous point usually needs none. When a title is there, it states the point in sentence case, not a category ("Cache key carried a timestamp", not "Key concepts").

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

A text grader passes a transcribed outline unless it is told what to look for. When running `slop-check` on slides, give it this lens: bullets must be terse fragments, one idea each; flag anything that reads like a transcribed outline note, a full sentence, or a word count a figure could replace.
