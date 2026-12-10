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
| `--m-after-link` | .45s | | | delay before an object that a link points at |

A single change takes at most 1.6 s. Overshoot easings (any y value above 1 in `cubic-bezier`) are out. Before a move, hold the start state about .7 s so the viewer sees where the thing comes from.

## Order inside a step

Cause comes before effect. Within one step:

1. Links from parts already on the slide draw first.
2. The parts they point at appear when the line arrives.
3. Links that leave a part added in this step draw after that part appears.

A box with its label and contents is one object and fades as one: `merge_steps.py` wraps it in one group, and the group fades as a whole. Peers that arrive together, such as the slots of a queue, can instead arrive left to right, top to bottom, `--m-stagger` apart: give the slide class `stagger`. On such a slide every element of every merged group fades on its own, so a box would separate from its label. Use `stagger` only on a slide whose new elements in each step are peers, and keep labelled boxes on slides without it.

Going back a step fades out what the later step added, at once and with no tier or stagger delay. The connectors of the step you return to stay drawn; they are not drawn again, and neither are they when a slide is entered backwards on its last step. The runtime marks both cases with `data-motion-dir="back"` on the slide.

## Stepped figures

Draw the steps as a series, `fNNa.svg`, `fNNb.svg` and so on, each the whole figure at that step, as the diagram skill already does. Merge them into one SVG:

```bash
python3 engine/motion-tools/merge_steps.py images/figures/fNN.svg images/figures/fNN?.svg
```

It marks each element with the step it first appears in (`data-at`), the step it is replaced in (`data-until`), its order in reading direction (`--i`, `--j`), adds `draw` to the class of each solid connector and gives it `pathLength="1"`, and sets `data-tier` for the order above (0 links from parts already shown, 1 the parts they point at, 2 links that leave a part added in this step). A dashed connector orders as a link but fades, since its dash pattern cannot also draw it. The motion rules then draw each connector on the step that adds it and show it drawn on later steps. On a slide with class `stagger`, the elements of each merged group arrive one by one in reading order instead of as one group; other `data-at` elements on the slide step as usual. These rules work for any number of steps: the engine writes the ones that need a selector per step for as many steps as the deck uses, and the theme holds the rest. To change one delay, set `--d` on a step selector, for example `section.f22[data-step="2"] .card[data-tier] { --d: 0s; }`; the tier rules are low in specificity, so no `!important` is needed.

A move cannot come from a diff: the series only says where things end. Write it by hand in the deck's `<style>`, keyed on the step that makes it, as an animation from the old position to the new one. Draw the element at its end position, so its own style is the end state. For example (illustrative), the job at the head of a queue holds, then slides left into the worker box:

```css
section.f12[data-step="2"]:not([data-motion-dir="back"]) .job { animation: f12-move var(--m-move) var(--ease-move) .7s both; }
@keyframes f12-move { from { transform: translateX(240px); } to { transform: none; } }
```

CSS transforms on SVG elements are in the figure's own units, so `240px` is two 120-unit queue slots. The `:not([data-motion-dir="back"])` keeps the move from running again when the viewer steps back to step 2; the job then simply shows where it ended.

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
- When an animated object replaces a static copy, remove the copy and each of its parts: `self.remove(s, *s)`. A part added by `Create(s[0])` is a separate scene member and stays on screen otherwise.

Render with the plugin's wrapper. It writes a transparent WebM at the slide-body size, `fNN.webm` in the deck's `images/figures/`, and an alpha poster beside it.

Use the WebM, not an MP4. An opaque video's background never matches the slide exactly: Chrome decodes Manim's untagged colour a few levels darker, and the video shows as a panel. The transparent WebM lets the slide's own background through.

## Checking

Look at every frame of every change, not only the last one.

```bash
node engine/motion-tools/record.cjs presentations/pNNN/output/slides.html recordings 4 5   # slides 4 and 5
engine/motion-tools/strip.sh recordings/s04.webm 6          # frame strip, 6 frames a second; a video slide is recorded for the video's length
engine/motion-tools/every_frame.sh fNN.webm 2.0 3.4 900:320:1200:820 check.png   # every frame of one label fade
python3 engine/motion-tools/lint.py presentations/pNNN/theme.css path/to/scene.py
```

In each strip, check that:

- each frame shows the previous state, the next state, or a clean mix of the two, with no half-drawn glyph and no element at an unrelated place
- an arrow never points at empty space, and nothing appears before what it depends on
- labels do not overlap each other, lines or background marks in any frame
- the video's edges are invisible on the slide

`lint.py` flags overshoot easings, loops, scale entrances, rotation, durations over 1.6 s, and Manim text writing and attention effects.

## Do and avoid

The figures named here are illustrative.

| Do | Avoid |
|---|---|
| A pipeline: the arrow draws to the right, then the next stage appears at its tip | The stage and its arrow fading in together, or the arrow drawing toward a stage that is not there yet |
| The slots of a queue fill left to right, 45 ms apart | All 16 slots popping in at once, or each slot scaling up from nothing |
| A job holds at the head of the queue, then slides into the worker | The job fading in already inside the worker, which hides that it moved |
| A request arrow draws in the direction the request travels | Arrows drawn from the server back to the client |
| An evicted cache entry fades out and the entries behind it move up one slot | Redrawing the whole cache for the new state |
| The request flow stays put while the cache beside it changes | Redrawing the whole flow, which says the flow changed when only the cache did |
