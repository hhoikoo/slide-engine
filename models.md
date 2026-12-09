# Models

Which model does which part of deck work. The owner changes this when their preference changes; edit this file on request and follow whatever it says now.

| Task | Model | CLI |
|---|---|---|
| Brief, structure, drafting the outline, layout and markup | Claude Opus or Sonnet | `claude` |
| Research | Claude Sonnet | `claude` (a subagent is fine) |
| Second-perspective review | Codex Astra or Sol (Astra unless asked) | `codex` |
| All words the audience reads: slide text, titles, notes, captions | Gemini Neon | `agy` |

## The writer

Neon gets content to express and writes the words itself. Never hand it a draft to fix. Its input is:

- the claims and numbers each slide must carry, in order, with their sources
- who the audience is, what they already know and what they care about (from `brief.md`)
- the presenter's name and the event, for the cover
- the whole outline with the sections it writes marked, so it can see what other slides already say
- the layout of each slide (class, figure, and a title only where the outline gives a reason for one)
- `docs/slide-style.md`, `docs/guide.md` and `docs/authoring.md` from this repo
- the `prose-rules` skill from the `writing` plugin. agy sees it when the plugin is installed (`agy plugin list`). Otherwise pass the path of `plugins/writing/skills/prose-rules/SKILL.md` in an agent-marketplace checkout.

To change wording later, give Neon the slide's content and what must change, and let it write the slide again.

Figure labels are words too. The figure's author lists the labels a figure needs (what each box or arrow names); Neon supplies the text; the figure's author places it.

## Running another model

Start Codex reviewers and the Neon writer as Herdr terminals with the `spawn` skill (`/work:spawn`), never as a one-shot command inside your own tool call. Write the prompt to a file, name the output file in it, and run from the repo root:

```sh
SPAWN=<spawn skill dir>/scripts/spawn.sh
# Writer: Gemini Neon. The prompt tells it to write sections/NN.md in place.
$SPAWN --template agy-neon --name neon-p0NN --unit p0NN-write "$PROMPT_FILE"
# Second perspective: Codex Astra (use codex-sol for Sol). The prompt tells it
# to write its findings to a named file and not to edit the deck.
$SPAWN --template codex-astra --name astra-p0NN --unit p0NN-review "$PROMPT_FILE"
```

Then wait with `hc wait --children any` (or `hc wait <terminal>`) and collect the result from the file the prompt named, or with `hc read <terminal>`. Close the terminal with `hc kill <terminal>` when done. Templates come from `hc templates`; Claude work uses `claude-opus` or `claude-sonnet` the same way.

Without Herdr, run the one-shot command, always with `</dev/null` so it does not wait on stdin:

```sh
agy -p "$(cat "$PROMPT_FILE")" --model gemini-4-neon-high --mode accept-edits \
  --output-format json --print-timeout 20m </dev/null
codex exec --skip-git-repo-check --ephemeral -m gpt-6.2-astra \
  -c model_reasoning_effort=high -s read-only -o "$OUT" "$(cat "$PROMPT_FILE")" </dev/null
claude -p "$(cat "$PROMPT_FILE")" --model sonnet --effort medium --output-format text </dev/null
```

Neon effort levels are part of the model id: `gemini-4-neon-low`, `-medium`, `-high`, `-xhigh`. agy's JSON output has the reply in `response`.
