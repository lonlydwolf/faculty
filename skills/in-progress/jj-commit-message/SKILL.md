---
name: jj-commit-message
description: Use when committing completed work during implementation in a Jujutsu (jj) repository, or when drafting or revising a jj commit message from a diff.
---

Write the description for one jj change so that someone reading the history later can tell what it changed and why.

## When to commit

During implementation, commit each coherent change once its focused checks pass, before moving to unrelated work. A useful stopping point is a change someone could review or revert on its own. Keep a fix with its regression test and any edits needed to keep the build working. Avoid arbitrary file counts, line limits or timers.

Inspect the diff before each commit. Include only your work. If the diff already mixes independent changes, separate your own edits when safe and check each result. Preserve unrelated edits. For a description-only request, leave history alone and suggest a useful split in a `JJ:` note if needed.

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

## Attribution

For agent-authored changes, leave a blank line before the final trailer block. End with `Model: <model name>` for each distinct implementing model, one per line. Keep existing human credits. Reuse confirmed model trailers when revising a description and avoid duplicates.

Use the exact names reported for the implementation work in the session, handoff or requester’s instructions. Credit a coordinator, reviewer or description writer only if it also wrote part of the change. A pasted diff alone cannot identify its author. For human-only work or unknown authorship, add no model trailer. Never guess from the provider or substitute the current model just because it is writing the message.

Do not append a generated-by footer, a tool name or a session link. In a draft, only `JJ:` notes for the editor may follow the trailers.

## Output

- **Committing during implementation.** When the task includes committing, use the description for the completed change with `jj commit`. Verify the result with `jj status` and continue the task. A request for message text alone does not authorize a commit. Leave pushing to a separate request.
- **Drafting from a supplied diff or asked only for text.** Output only the description, with no preface, code fences or explanation. Put anything meant for the author and not for the history, such as a split suggestion or a missing reason, on lines that start with `JJ:` after the description. jj removes those lines when the description is saved from the editor.
- **Updating an existing description.** Set it with `jj describe -r <revision>`, show the result, and say the author-only remarks in your reply instead of using `JJ:` lines. Do not push.
