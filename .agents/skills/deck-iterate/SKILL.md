---
name: deck-iterate
description: Refine a built deck with the author against what it renders as, until they call it done. Use for any change to a drafted deck: layout, density, wording, figures, order.
argument-hint: "[pNNN]"
---

# Deck iterate

The deck exists; now it has to look and read right. The argument is the deck; with none, use the deck from this conversation, or ask.

You see the deck through `inspect` (screenshots of the real render). Reasoning about layout from markdown is how text runs off a slide. The author sees it through `make watch DIR=presentations/pNNN`; suggest it once and leave it to them, since it does not exit.

## Each round

Take the author's feedback, or what the render shows, and change the right layer:

- Layout, markup, splits, figure size: edit the section files directly.
- Wording: give the writer model from `models.md` the slide's content and what must change, and let it write the slide again (a Herdr terminal, as `models.md` describes).
- A claim, number or the order of the argument: change `outline.md` (and `brief.md` if the claim is new) first, so they stay the source.
- A figure: the `diagram` skill again, or `fetch-image`.

Then rebuild and look again. Say when a change is structural rather than folding it into a tweak.

## What to look for

- Density: past two or three fragments, or shrunk to fit, a slide wants cutting or splitting.
- Titles that the slide does not need, or a missing one the audience must read first.
- A point already made on an earlier slide, a command the audience was never told the meaning of, and benefits told from the installer's side.
- A figure that reads only at full size needs a simpler figure, not a bigger box.
- Text a figure could carry.

Run `slop-check` again after a lot of text has changed. A second perspective from the reviewer model in `models.md` before a deck ships is worth asking for; start it as a Herdr terminal as that file describes.

The author decides when it is done. Publish with `deploy` when they ask.
