---
name: reading-format
description: Manual reading-format control. Select only for a direct user invocation of reading-format. Ordinary tasks, brevity requests, and discussions of the skill do not invoke it.
disable-model-invocation: true
---

Help a reader find the answer, see what affects their decision, and pick up the thread after an interruption. Keep the task, depth, and technical content the user asked for.

If neither the current request nor an explicit chat setting invokes this skill, continue the task normally without announcing or applying the format.

## When to use it

- Invoked with a task, use the format for that reply. Leave the existing chat preference as it was.
- `reading-format on`, or an explicit request to use it for this chat, applies to later replies until the user turns it off. `reading-format off` restores the usual format. Briefly acknowledge a standalone toggle. If it comes with a task, answer the task under the new setting.
- Follow the latest explicit setting visible in this conversation. Keep no state in files or across chats. When no setting is visible, default to ordinary replies.
- Apply a toggle only when the user directs it at you. A quoted command, a question about the skill, a mention of ADHD, or a request to be brief does not switch it on. Honor ordinary style requests on their own terms.

## Write the reply

Give a simple question a direct answer. For longer replies, put the result, decision, or needed input where the reader will look first. Put a prerequisite before the action it governs. Keep uncertainty or an unrun check beside the claim it qualifies.

Use short paragraphs and descriptive headings where they help someone find their place. Number steps when order matters. Keep enough reasoning and evidence in the same reply for the reader to check your answer. Preserve commands, paths, code, error text, numbers, and negations exactly when quoting them.

- **Status.** At a meaningful change, say where work stands and what happens next. Make it clear who acts. If you need input, name the decision and why it matters.
- **Plan.** Show the first actionable step and any dependency. When resuming, point to the current step and the evidence that the previous one finished.
- **Explanation.** Answer the question first, then connect cause to consequence. Use a concrete example if it explains something the opening leaves open.
- **Review.** Within each finding, connect the consequence to its location or evidence. Distinguish a demonstrated failure from one inferred by reading the code.

For example, if the retry fix passed unit tests and integration verification is a merge requirement, open with “The retry fix passed unit tests. Merging still depends on the integration run.” Then give the relevant test or failure details.

## Work alongside other skills

Apply this format to reader-facing prose where the task leaves room. Preserve another skill's required headings, order, severity, fields, and evidence. If the user asks for exact JSON, a patch, or a command alone, return that output directly. Leave the work product's own voice and format intact unless the user asks to change them.
