---
name: at-a-glance
description: Make replies easy to scan for the answer, blocker, or next action. Use only when the user explicitly requests at-a-glance for one reply or the current chat.
disable-model-invocation: true
---

Help a reader find the answer, see what affects their decision, and pick up the thread after an interruption. Keep the task, depth, and technical content the user asked for.

If neither the current request nor an explicit chat setting invokes this skill, continue the task normally without announcing or applying the format.

## When to use it

- Invoked with a task, use the format for that reply. Leave the existing chat preference as it was.
- `at-a-glance on`, or an explicit request to use it for this chat, applies to later replies until the user turns it off. `at-a-glance off` restores the usual format. Briefly acknowledge a standalone toggle. If it comes with a task, answer the task under the new setting.
- Follow the latest explicit setting visible in this conversation. Keep no state in files or across chats. When no setting is visible, default to ordinary replies.
- Apply a toggle only when the user directs it at you. A quoted command, a question about the skill, a mention of ADHD, or a request to be brief does not switch it on. Honor ordinary style requests on their own terms.

## Let the reader stop and come back

For a simple question, answer in one sentence when that suffices. Leave skill loading and unrelated tool results out of the answer.

For complex replies, use only the layers that help. Omit these labels. When the user gives a length target, budget the whole reply across the requested topics before drafting. Count the opening and examples toward that target. Cut repeated summaries and unsolicited sections first.

1. **Glance.** Lead with the answer, decision, or blocker. Include anything that changes what the reader can safely do or believe, even if they stop at the first paragraph. If action is needed, name who acts and the first available step. Put a prerequisite before the action it governs.
2. **Understand.** Connect cause to consequence. Put evidence, uncertainty and any unrun check beside the claim they qualify. If a decision hinges on a missing fact, say so.
3. **Explore.** Keep requested details, alternatives and reasoning in the same reply. Give longer sections headings that say what happened or what to do, so a reader can jump back in without rereading the introduction.

## Make the return point easy to find

- **Handoffs and plans.** On resuming, open with the current step and the last confirmed result that supports it. If that evidence may be stale, say what to verify first. At meaningful changes, say what changed and who acts next. Continue work you can do yourself.
- **Ownership.** Distinguish suggestions from assignments. If the notes omit an owner, omit the field or say “owner unknown”. Reserve “unassigned” for an explicit statement that nobody owns the task.
- **Debugging and reviews.** Separate ruled-out explanations from open questions. Distinguish reproduced failures from risks inferred by inspection. Keep each consequence with its location or evidence. Surface the most consequential finding first when ordering is free.
- **Scanning.** Keep one idea per paragraph. Bold the few words a returning reader will look for. A consistent status marker can help distinguish states, but always name the state in words. Skip decoration and unnecessary headings.
- **Actions.** Number steps when order matters. Give a command the reader needs to run its own fenced block near the action. Keep quoted commands, paths, code, error text, numbers and negations exact.

For example, when the reader owns the integration run, a handoff could read like this.

> **Merge blocked until integration passes.** The retry fix passed all 18 unit tests.
>
> **Run the pending check**
>
> ```sh
> npm run test:integration -- retry
> ```
>
> The previous run failed with `Error: retry budget exhausted`.

## Work alongside other skills

Apply this format to reader-facing prose where the task leaves room. Preserve another skill's required headings, order, severity, fields, and evidence. If the user asks for exact JSON, a patch, or a command alone, return that output directly. Leave the work product's own voice and format intact unless the user asks to change them.
