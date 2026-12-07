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
- who the audience is and what they already know (from `brief.md`)
- the layout of each slide (class, figure, whether it has a title)
- `docs/slide-style.md`, `docs/guide.md` and `docs/authoring.md` from this repo
- the `prose-rules` skill from the `writing` plugin. agy sees it when the plugin is installed (`agy plugin list`). Otherwise pass the path of `plugins/writing/skills/prose-rules/SKILL.md` in an agent-marketplace checkout.

To change wording later, give Neon the slide's content and what must change, and let it write the slide again.

Figure labels are words too. The figure's author lists the labels a figure needs (what each box or arrow names); Neon supplies the text; the figure's author places it.

## Commands

Run from the repo root. Long prompts go in a file.

```sh
# Writer: Gemini Neon writes section files in place
agy -p "$(cat "$PROMPT_FILE")" --model gemini-4-neon-high \
  --mode accept-edits --output-format json --print-timeout 20m

# Second perspective: Codex, read-only; -o keeps the last message
codex exec --skip-git-repo-check --ephemeral -m gpt-6.2-astra \
  -c model_reasoning_effort=high -s read-only -o "$OUT" "$(cat "$PROMPT_FILE")"
# Sol instead of Astra: -m gpt-6.2-sol

# Claude, when another CLI drives and needs it
claude -p "$(cat "$PROMPT_FILE")" --model sonnet --effort medium --output-format text
```

Neon effort levels are part of the model id: `gemini-4-neon-low`, `-medium`, `-high`, `-xhigh`. agy's JSON output has the reply in `response`.
