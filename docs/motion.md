# Motion

Motion on a slide shows a change the talk is about: a part arriving, a value moving, a line carrying something from one box to the next. It is never decoration. This guide says what moves, how it moves, and how to check it. The step and video syntax is in `docs/authoring.md`, section Motion.

## What moves

Each click reveals one idea. A step adds one object or one relation, or changes one look, and the viewer can say what changed.

| Moves | Never moves |
|---|---|
| A new part appears by opacity | The slide title, footer, page number |
| A connector draws from tail to head | Text: no typing, no stroke-by-stroke writing, no sliding in |
| A value or object travels to where the argument takes it | Whole figures: no zoom, slide-in or flip on entry |
| An existing part changes colour to the accent to be named | Anything for attention: no shake, pulse, glow, bounce or spin |
| A flow that the current step argues loops (packets on a link) | Loops on any other step, or after the point is made |

## Timing

The theme defines these tokens. Use them by name; do not write raw durations or easings.

| Duration token | Value | Easing token | Easing value | Use |
|---|---|---|---|---|
| `--m-fade` | .45s | `--ease-fade` | `ease` | appear, disappear |
| `--m-draw` | .7s | `--ease-draw` | `cubic-bezier(.4,0,.2,1)` | a connector drawing itself |
| `--m-move` | 1s | `--ease-move` | `cubic-bezier(.6,0,.2,1)` | something travelling or splitting: slow start, decisive landing |
| `--m-emph` | .4s | `--ease-fade` | `ease` | colour change on a part already there |
| `--m-stagger` | 45ms | | | delay between peers (slots of a queue, cells of a table) in reading order |
| `--m-after-link` | `--m-draw` (.7s) | | | delay of one tier, for the parts no link touches (a caption, a value): they come one tier after the step's start when the step has links. Parts of a link graph are timed by `--m-pace` and `--m-lead` instead |
| `--m-lead` | .15s | | | how long after a part has begun to fade in the link that leaves it starts drawing |
| `--m-pace` | `--m-lead` + `--m-draw` - `--m-fade` (.4s) | | | one box of a chain after the one before it: the box starts fading as the link into it draws, so it is solid when the head lands |
| `--m-exit` | .27s | | | what a replaced part takes to leave; its replacement waits this long |
| `--m-ghost` | .3 | | | opacity, not a duration: the old copy of a resent connector (`data-replay`) while the new one draws over it |

A single change takes at most 1.6 s. Overshoot easings (any y value above 1 in `cubic-bezier`) are out. Before a move, hold the start state about .7 s so the viewer sees where the thing comes from.

## Order inside a step

Within one step, `merge_steps.py` orders the parts that links touch by the connector graph of that step. A part is placed at some number of paces plus some number of leads (`--t` and `--c`, `data-hop`), and the theme turns that into a delay of `--m-pace` times `--t` plus `--m-lead` times `--c`:

1. A link between parts already on the slide, or from a shown part to a new one, draws at once.
2. A new part starts fading in while the link into it draws, so it is solid (opacity at least .5, normally 1) when the head lands, never at empty space. Boxes of a chain therefore arrive one after another: box, link, box, link, box.
3. A link that leaves a new part starts a lead after that part has begun to fade in. A link that leaves a part another link points at follows that part's arrival.
4. A back edge (a reply, the last link of a cycle) points at a part that is already placed: it lifts nothing and starts a lead earlier than a forward link would, so a request and its reply, or a cycle, take the time of one chain.

A deck's own delay, `data-d` on a part (`--d-extra`), is added to the part's pace and lead delay and moves that part alone. On a box of a chain it starts the box after the head of the link into it has landed, so the arrow points at a box that is still empty; the boxes after it keep their pace and are not moved with it. Give the link into the box the same `data-d`, and the boxes after it too, to move the chain from there on. `lint.py` warns on a merged figure (`python3 engine/motion-tools/lint.py images/figures/fNN.svg`) when a box of a chain carries a `data-d` longer than that of a link touching it, whether the link points at the box or leaves it. A link touches a box when one of its ends lies within 6 units of the box's rect, circle, ellipse or path (a curved path counts by its points, so the match is approximate). A text alone, such as a label that follows its link, is not a box: a `data-d` on it is a deliberate wait and is not flagged. A box that repaints a part already on screen (a held group with the same shape) is not checked, because the link lands on the old copy.

With the house tokens a chain of three new boxes finishes in 1.2 s, two boxes with arrows both ways in 0.95 s and a cycle of three in 1.35 s (measured per frame).

A step whose chain would end after 1.55 s at those tokens is compressed. `merge_steps.py` finds the latest end among the step's parts (their pace and lead delay plus their draw or fade, plus the wait for a part they replace), and when it exceeds 1.55 s it shortens `--m-pace` and `--m-lead` for every part of that step by one factor, written on the part as `style="--m-pace:...;--m-lead:..."`. The step then ends within 1.6 s: a chain of nine links with a pace of about .11 s, a chain of five links with a fan-out at about .21 s. The rules above hold at any factor of 0.675 or more. A box that waits for an old part to leave (`data-wait`) adds the exit wait (.27 s) to its start without scaling it, so below that factor later boxes would start before the waiting box. A step with such a box is therefore never compressed below 0.675 (a pace of .27 s), and `merge_steps.py` warns when the step then still ends after 1.55 s: split it. Boxes still reveal one after another in chain order, since the paces keep their ratio. A box starts fading `--m-pace` minus `--m-lead` after the link into it starts, and its fade (.45 s) is shorter than that link's draw (.7 s), so the box is solid before the head lands. A link starts a scaled lead after the part it leaves has begun to appear. A step that fits carries no override and keeps the house timing exactly. A part with a `data-d` is left out of the sum, since its wait is the deck's own. The numbers `merge_steps.py` uses are the house tokens (.4 s pace, .15 s lead, .7 s draw, .45 s fade); a theme with other values shifts the end. It warns on stderr when the factor leaves less than 45 ms between boxes: split such a chain over two steps.

A free text beside a link (its label, within about 24 units of the link) comes with that link, as a part the link lands on. A free text drawn inside a part that is placed in the step (a label that is its own group, because other elements sit between it and its box in the source) takes that part's pace and lead, so it is as solid as the box when the head lands. A part that no link touches and that is not inside a part a link touches (a caption, a value) keeps the old tier: one `--m-after-link` after the step's start when the step has links, and no wait when it has none. A part that a link points at and that repaints an old one is already on the slide, so it keeps its old look until the link has landed and then changes (`--to`); a link that leaves such a part draws after the repaint.

A replacement waits for what it replaces. The old part leaves in `--m-exit`, and a part that arrives over it (a new caption, a new value in the same place) starts after that. Two captions never overlap. A connector that a step removes leaves in the same short time, so none points at a part that is already empty.

A part that only changes colour is repainted in place: the new one fades in on top of the old, and the old one goes when the new one is solid. There is no dip to grey. The same text at the same place with a new fill, stroke or font weight counts as a repaint, not a move,; a `data-d` delay hint that differs between steps is no change at all, and the part stays put; only text that arrives at another place is a move. A box with two or more texts (a name and a value), or a box with `data-key="name"`, is one object: it is told from another by its name and not by its slot, it stays one group with its texts, and a box that comes back under the same name in another slot moves as a whole.

To make a connector draw again for a new round of the same message (a second request, a reply), give it `data-replay="2"` in the step that repeats it, and a different value from the step before. `merge_steps.py` keeps the old copy underneath and the new copy draws over it. Both are the same colour, so the old copy fades to `--m-ghost` opacity as the new draw starts and leaves when the draw has finished: the viewer sees the line sweep again, and the arrow never disappears. A connector repainted in another colour, with no `data-replay` change, does not dim: its old copy holds at full opacity until the new colour has drawn over it. `data-r` is read as the same attribute. On a text, a box or any part that is not a solid connector (a dashed link included, since it fades and does not draw), a changed `data-replay` is ignored: the part stays where it is and nothing fades.

A box with its label and contents is one object and fades as one: `merge_steps.py` wraps it in one group, and the group fades as a whole. Peers that arrive together, such as the slots of a queue, can instead arrive left to right, top to bottom, `--m-stagger` apart: give the slide class `stagger`. On such a slide every element of every merged group fades on its own, so a box would separate from its label. Use `stagger` only on a slide whose new elements in each step are peers, and keep labelled boxes on slides without it. The one exception is a part of a chain (`data-hop`): it takes no reading-order offset, only its pace and lead, so each box is solid when the head of the link into it lands.

Going back a step fades out what the later step added, at once and with no tier or stagger delay. A part that a replacement covered (`merge_steps.py` marks it `data-yield`) returns when that replacement has finished fading out, so two captions never overlap on a step back either. The connectors of the step you return to stay drawn; they are not drawn again, and neither are they when a slide is entered backwards on its last step. The runtime marks both cases with `data-motion-dir="back"` on the slide. A step that changes while its slide is off screen (a link to another slide, the overview, a reload on a later slide) takes effect at once, so no fade runs off screen and shows at entry; only a step taken on the slide being shown animates.

## Stepped figures

Draw the steps as a series, `fNNa.svg`, `fNNb.svg` and so on, each the whole figure at that step, as the diagram skill already does. Merge them into one SVG:

```bash
python3 engine/motion-tools/merge_steps.py images/figures/fNN.svg images/figures/fNN?.svg
```

It marks each element with the step it first appears in (`data-at`), the step it is replaced in (`data-until`), its order in reading direction (`--i`, `--j`), adds `draw` to the class of each solid connector and gives it `pathLength="1"` (what counts as a connector is below), and sets the order above (`data-tier`, `--t`, and `--c` with `data-hop` on parts of a link graph; the theme turns them into a delay; the engine also reads `data-tier` when `--t` is missing, so a figure merged by an older script keeps its order). An element that leaves and comes back is kept once for each stay. A replacement over a replaced part carries `data-wait`; a repainted part leaves a `data-hold` copy underneath. A dashed connector orders as a link but fades, since its dash pattern cannot also draw it. The motion rules then draw each connector on the step that adds it and show it drawn on later steps. On a slide with class `stagger`, the elements of each merged group arrive one by one in reading order instead of as one group; other `data-at` elements on the slide step as usual. These rules work for any number of steps: the engine writes the ones that need a selector per step for as many steps as the deck uses, and the theme holds the rest. To add a delay of your own to a part, set `--d-extra` on it (for example `section[data-steps] g.st[data-d="1.4"] { --d-extra: 1.4s; }`): the theme adds it to the tier and wait delays, so a replacement still waits for the part it replaces. Do not set `transition-delay`, or `--d` on parts of every step, for this: the rule replaces the tier and wait delays, silently, and `lint.py` flags it. To change one step's delay outright, set `--d` on a step selector, for example `section.f22[data-step="2"] .card[data-tier] { --d: 0s; }`; the tier rules are low in specificity, so no `!important` is needed.

A connector is a stroked path, line or polyline with `fill="none"` (or no fill, for a line) that joins two parts. An outline that has the same paint is not one, and `merge_steps.py` leaves it as a part that fades in with its step:

- a path with a closed subpath (it ends in `Z`): a box or cylinder outline;
- a line without an arrowhead (`marker-end` or `marker-start`) whose two ends both lie on the edge, within 4 units, of the same smallest filled shape, and that stays within 5 units of it: a cylinder rim, a lock shackle, a bar across a barrier. Unfilled panels, dashed groups, unit circles and plot frames are no such shape, so a plain link, a curve, a bracket or an axis inside one is still a connector.

A loop that leaves its shape, such as an arrow from a box back to itself, and any line with an arrowhead stay connectors. To settle a case the rule gets wrong, set `data-connector="true"` or `data-connector="false"` on the element: it overrides the rule either way. `fill="transparent"` on an outline also keeps it a part. A dashed line that is not an outline still orders as a link and fades.

A move cannot come from a diff: the series only says where things end. When the same text leaves one place and arrives at another in one step, `merge_steps.py` warns on stderr, puts `data-move` on both groups and prints a CSS stub with the keyframes and the offset. Treat the warning as a prompt to keep the move or to confirm that the crossfade is meant. To keep it, paste the stub into the deck's `<style>` unchanged. The stub is the only way to write a move: it holds the old part still, then slides the new one in from the old place, and it runs only on the step that makes the move. For example (illustrative), the stub for a job that slides into the worker box on step 2:

```css
/* move 1: "job 7" at step 2; the offset is from the old place to the new one */
section[data-step="2"]:not([data-motion-dir="back"]) [data-move~="1"] { transition-duration: 0s; transition-delay: 0s; }
section[data-step="2"]:not([data-motion-dir="back"]) [data-move~="1"][data-at="2"] { animation: move-1 var(--m-move) var(--ease-move) .7s both; }
@keyframes move-1 { from { transform: translate(240px, 0px); } to { transform: none; } }
```

The offset is in the figure's own units, so `240px` is two 120-unit queue slots. Change the numbers if the offset looks wrong, not the selectors. A move runs again only on a forward step. The back snap applies only to parts the stub marks with `data-move`; a part a deck moves with its own attribute or class is not covered. On a step back, and when a slide is entered backwards, the engine shows every `data-move` part in its earlier state at once: its own rule is `!important`, so no per-figure transition or animation in the deck can make the part slide back, whatever the order or specificity of the deck's rules.

Known limit: a held copy waits for the deck delay of the part that repaints it only when that delay is the part's `data-d`, which `merge_steps.py` writes as `--d-extra` on the part and `--to-extra` on the held copy. A deck that sets `--d-extra` with its own CSS rule is not seen by the hold rule in `engine/motion.js`, so the old copy can leave before the new one has arrived. Give the part `data-d` instead.

## Continuous motion: Manim

Use Manim only where CSS cannot carry the change well:

- a continuous change the series has no file for, such as a queue length rising and falling as requests arrive
- plots and continuous quantities: throughput over time, a latency histogram filling in, values changing during a run

Boxes and labels that only appear belong in the SVG with CSS steps, not in a video.

The Manim house style, helpers and render wrapper come with the `diagram` plugin. Its scenes use the theme colours and fonts, a frame the size of the slide body (1 unit = 100 CSS px), and the same timing tokens as this guide (`MOTION`, `EASE_DRAW`, `EASE_MOVE`).

- The first frame is the state the slide shows before the video starts, usually the previous step's figure. The last frame is the full figure, and it is the print still.
- Labels fade in with `Math.fade_in`. Never `Write`, `DrawBorderThenFill` or letter-by-letter text: they draw glyph outlines stroke by stroke, and Hangul looks broken in every frame until the fill lands.
- Lines and curves draw with `Math.draw`, in reading direction. An arrow's head appears when its line arrives.
- Labels never sit on background marks: pass every label the scene will show to `Math.clear_under(field, ...)` before the first frame.
- Leave room between points the argument separates. If two labelled points can come within about 60 px, choose other values.
- Run times: one change takes at most 1.6 s. A continuous sweep that the argument needs (a probe along a curve) may run longer, marked `# lint: long` on its line, and is never longer than 6 s.
- Everything is on screen from the start or fades in: `self.add` after the first `self.play` makes an object pop in. A `ValueTracker` and the object that `S.redraw_fade` returns are not drawn, so adding them is fine; mark any other deliberate add `# lint: ok` on its line.
- The scene ends on the finished figure, never on a fade out: the last frame is the poster and the print still, and it must show every named object, apart from the others.
- Use the one accent colour of the SVG steps (the theme's mark colour) for what is being named, and the same neutral greys. A scene never brings its own highlight colour.
- Axis labels, exponents and indices are real superscripts and subscripts, not a caret or an underscore in the text.
- Particles and packets never respawn at random. Fade them out and in, or keep a closed domain, so the count stays and nothing appears from nowhere.
- Labels sit next to what they name and appear with it, never before it. A label whose object is removed goes with it, or becomes a muted remnant.
- Start a move inside the canvas: an object that slides in from outside is clipped, so it appears to arrive from nowhere.
- When an animated object replaces a static copy, remove the copy and each of its parts: `self.remove(s, *s)`. A part added by `Create(s[0])` is a separate scene member and stays on screen otherwise.

Render with the plugin's wrapper. It writes a transparent WebM at the slide-body size, `fNN.webm` in the deck's `images/figures/`, and an alpha poster beside it.

Use the WebM, not an MP4. An opaque video's background never matches the slide exactly: Chrome decodes Manim's untagged colour a few levels darker, and the video shows as a panel. The transparent WebM lets the slide's own background through.

## Interactive components

An interactive slide lets the viewer move something that steps and video cannot: turn a shape, drag a control, switch a view. Use one when the viewer's own hands make the point, such as a view that looks like noise until it is lined up. Use steps or video when the point is the same for every viewer. How a deck writes one is in `docs/authoring.md`; these are the rules for how it behaves.

1. The slide arrives like any other slide: the component's first frame is its start state, drawn when the page loads and again by `reset` on every re-entry. The recording, the poster and the first frame the audience sees agree.
2. Start state first, then the move. Do not play an intro that the viewer has to wait through before the controls work, and do not auto-run past the first touch: the first drag or click stops any idle animation.
3. `leave` stops everything: frame loops, timers, listeners on the window. A slide that is not shown costs nothing.
4. A drag never moves the slide, and an arrow key moves it unless the component has focus and asked for the keys. A viewer who clicked a button must still be able to press an arrow.
5. Motion in the component follows the timing tokens: `--m-emph` for a state change in a control, `--m-move` for something travelling. Read them with `ctx.token` when the canvas needs them.
6. Every control shows its state: a toggle uses `aria-pressed`, a disabled control is disabled. Do not hide a state in a label that changes.
7. The poster is a state worth printing, not the start state when the start state is noise. Check it as you check a video's last frame.
8. A component declares a `demo` so `record.cjs` can record it; the demo shows what the audience is meant to do, at the pace a person does it.

## Correctness

Motion that is clean and wrong is worse than none. Before drawing, answer these. Review them again on the render.

1. State in one sentence what the motion shows. If you cannot, cut it. If the sentence is false (a marker that glides along a line it only touches at one point), change the motion.
2. Show things in textbook order: a filter before the sort it affects, a count before its average, a request before its reply.
3. The output of a transform differs from its input: a projected vector never has the colour, cells or position of the vector it comes from.
4. Never move an object whose position encodes a fixed value (an item at its slot in a table, a point on an axis). Recolour it, or change which part owns it.
5. A reply is a new arrow in the reply direction, not a label on the request arrow.
6. A flow is sequenced layer by layer: one step, or one `--d` per layer, for the request pass, and the same for the reply pass. All edges at once says nothing about order.
7. A state that a step changes is redrawn or recoloured in that step: a label still saying "hit" after the entry is gone is a false statement.
8. Numbers that two slides share agree.
9. Categorical colours differ in more than lightness, so two sets stay apart in grey print and for colour-blind viewers.
10. A figure ported from another source (an earlier deck, a paper) is compared with its source, element by element, before the steps are cut.

## Checking

Look at every frame of every change, not only the last one. Re-check after every rebuild: an earlier recording describes the earlier build.

```bash
node engine/motion-tools/record.cjs presentations/pNNN/output/slides.html recordings        # every slide; add numbers to record some
engine/motion-tools/strip.sh recordings/s04.webm 4 0 12     # 4 frames a second, seconds 0 to 12, 3 columns, 640 px tiles
WIDTH=800 COLS=2 engine/motion-tools/strip.sh recordings/s04.webm 4 12 24
engine/motion-tools/every_frame.sh fNN.webm 2.0 3.4 900:320:1200:820 check.png   # every frame of one label fade
python3 engine/motion-tools/lint.py presentations/pNNN/theme.css path/to/scene.py path/to/fNN.poster.png
```

`record.cjs` records every slide unless you name some, and each file begins as the slide is entered and holds step 0 before the first key press, so a video's opening move and the first state are in it. The page navigation bar is hidden, so nothing waits for it. A video slide is recorded for the video's length. An interactive slide is recorded by running the `demo` its component declares; one without a demo is skipped, with a note in the output, unless the slide has steps, which are then recorded. Each step is held for `HOLD` ms at least (2600 by default) and then until every transition and animation in the slide has finished, plus `MARGIN` ms (400), up to `CAP` ms (10000), so a step whose last part starts late is recorded to its final state; the printed line gives the time each step was held. Tiles in a strip are large enough to judge overlap; a strip covers the first 30 seconds unless `from` and `to` say otherwise, so cut a longer recording into several strips with those arguments. `record.cjs` prints the second at which the slide became the active one; `LEAD` sets how long the neighbour slide shows before it (250 ms).

Check every stepped slide and every video, not a sample. In each strip, check that:

- each frame shows the previous state, the next state, or a clean mix of the two, with no half-drawn glyph and no element at an unrelated place
- an arrow never points at empty space, and nothing appears before what it depends on, labels and values included
- labels do not overlap each other, lines or background marks in any frame, and each sits next to what it names
- the old caption has left before the new one arrives
- the video's edges are invisible on the slide

Check the poster and the last frame as a separate step. They are what print, overview pages and a paused video show. Look at `fNN.poster.png` or the last frame of the recording: every named object is there, none overlaps another, and the figure is not blank.

`lint.py` flags overshoot easings, loops, scale entrances, rotation, durations over 1.6 s, and in Manim scenes text writing, attention effects, `run_time` over 1.6 s, `self.add` after the first play, and a last play that fades out everything drawn (fading a helper while the result stays passes; `# lint: ok` marks a deliberate fade). Given a poster PNG it flags one that is nearly empty. Given a merged `.svg` figure it runs only the chain check above (the CSS and scene rules do not apply to an `.svg`). Given CSS it flags a rule that sets `transition-delay` on a stepped part, or `--d` on parts of every step, since either drops the engine's tier and wait delays (use `--d-extra`). Static checks do not replace looking at the frames.

## Do and avoid

The figures named here are illustrative.

| Do | Avoid |
|---|---|
| A pipeline: the next stage appears, then the arrow draws to it | The stage and its arrow fading in together, or the arrow drawing toward a stage that is not there yet |
| The slots of a queue fill left to right, 45 ms apart | All 16 slots popping in at once, or each slot scaling up from nothing |
| A job holds at the head of the queue, then slides into the worker | The job fading in already inside the worker, which hides that it moved |
| A request arrow draws in the direction the request travels | Arrows drawn from the server back to the client |
| An evicted cache entry fades out and the entries behind it move up one slot | Redrawing the whole cache for the new state |
| The request flow stays put while the cache beside it changes | Redrawing the whole flow, which says the flow changed when only the cache did |
