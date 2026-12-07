---
name: commit
description: Commit changes with a message that names decks by ID only. Usage: /commit
---

# Commit

1. Read `git status`, the diff and `git log --oneline -5`.
2. Stage the files that belong to this change. Ask if the scope is unclear.
3. Write a short imperative subject, and a body only when the why is not in the diff.
4. Check the message, subject and body, for any word that reveals a deck's topic, including names of people, companies or products the deck discusses. Name decks by ID (`Update p007 sections`). Paths are public, so check new file names too.
5. Commit. If a hook fails, fix the cause and commit again; never skip hooks.
6. Show the message.
