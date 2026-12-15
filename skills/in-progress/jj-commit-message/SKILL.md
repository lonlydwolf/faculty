---
name: jj-commit-message
description: Use when drafting or applying a Jujutsu (jj) commit message, including when an implementation task calls for committing a change. Follow repository conventions and credit implementing models.
---

Write the description for one jj change so that someone reading the history later can tell what it changed and why.

## What to work from

- **The diff.** If the request comes with a diff, pasted or on standard input, work from that alone: you may have no tools. Otherwise read it with `jj diff -r <revision> --git`. The revision is `@` unless the user names another. Write from the diff, not from your memory of the session.
- **The convention.** Follow the recent titles in the repository: the type and scope format, the tense and the length. If they were not supplied, read them with `jj log`.
- **The reason.** Look for it in the request, in what the user said, and in the description the change already has, which may hold the author's notes. If you cannot find it and the diff does not show it, leave the body out. Never invent a reason.

## Title

- Follow the repository's convention. If it has none, use `type(scope): summary`.
- Say what changes for someone who uses or reads the code, not which lines moved.
- Imperative mood, no trailing period, about 72 characters or fewer.

Weak: `fix: update inspect.go and tests`
Better: `fix(inspect): reject URLs whose scheme is not exactly https`

## Body

Leave the body out when the title and the diff already say everything. Otherwise write, in a few short sentences or bullets:

- why the change was needed;
- anything a reader would not expect: a trade-off, something deliberately left undone, an effect on people who already use the code.

Do not list files, restate the title or describe the diff line by line.

## One change, one description

If an honest title needs the word "and", the change is doing two things. Say so, and say where `jj split` could divide it. Still write one description for the whole change, so the author can keep it together if they choose.

## Attribution

For agent-authored changes, leave a blank line before the final trailer block. End with `Model: <model name>` for each distinct implementing model, one per line. Keep existing human credits. Reuse confirmed model trailers when revising a description and avoid duplicates.

Use the exact names reported for the implementation work in the session, handoff or requester’s instructions. Credit a coordinator, reviewer or description writer only if it also wrote part of the change. A pasted diff alone cannot identify its author. For human-only work or unknown authorship, add no model trailer. Never guess from the provider or substitute the current model just because it is writing the message.

Do not append a generated-by footer, a tool name or a session link. In a draft, only `JJ:` notes for the editor may follow the trailers.

## Output

- **Asked for the text** (the usual case, and always when the diff was supplied to you): output only the description, with no preface, code fences or explanation. Put anything meant for the author and not for the history, such as a split suggestion or a missing reason, on lines that start with `JJ:` after the description. jj removes those lines when the description is saved from the editor.
- **Asked to apply it:** set it with `jj describe -r <revision>`, show the result, and say the author-only remarks in your reply instead of using `JJ:` lines. Do not push.
