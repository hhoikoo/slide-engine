---
name: research
description: Save a source as a research doc in a deck's research/ folder, so slides can cite it. Usage: /research <url | topic | arxiv:ID | code:path>
argument-hint: "<url | topic | arxiv:ID | code:path>"
---

# Research

The argument is a URL, a topic, a paper (`arxiv:ID` or a PDF path) or code (`code:path`). Its last token may name the deck; otherwise use the deck from this conversation, or ask.

- URL or paper: read it and save one doc.
- Topic: find the best few sources (a Sonnet subagent, or a `claude-sonnet` Herdr terminal, per `models.md`) and save one doc per source.
- Code: read the file, record its repo and commit.

Each doc is `research/rNN.md`, numbered after the highest existing one (numbers only, since paths are public):

```markdown
---
id: NN
title: "Source title"
type: web | paper | report | code | manual
authors: ["Name"]
year: 2026
source: "Publication or site"
url: "https://..."
tags: ["two", "to five"]
date_added: "YYYY-MM-DD"
---

# Source title

## Summary
What the source says, in a few sentences.

## Data points
- Each fact or number a slide could use, as the source states it

## Relevance
What it supports in this deck.
```

For code, use `## Key code` with the snippet and add `path` and `commit` to the front matter.

Record what the source says, no stronger. Keep every number with its source, mark what you could not verify, and keep quotations verbatim, including their punctuation.
