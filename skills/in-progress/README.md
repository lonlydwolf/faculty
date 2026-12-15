# In progress

Skills that are still being tried out on real work. Each one is independent: install any of them alone. They may change or be removed. A skill that proves itself moves into a collection of its own.

| Skill | What it does |
|---|---|
| [audit](audit/SKILL.md) | Reads a repository or one area of it and reports how it works, what is wrong (with evidence) and what to do about each problem. It changes nothing. |
| [request-review](request-review/SKILL.md) | A second model reviews a finished task or a whole change and only reports. Each author, you included, answers the findings on their own part (fixed, intentional or declined), and you get a report of what is still open. |
| [file-pr](file-pr/SKILL.md) | Writes a pull request that says why the change exists, shows what changed, lists what was and was not verified, and states the merge risk. Its signature separates implementation, orchestration and review credits. |
| [jj-commit-message](jj-commit-message/SKILL.md) | Writes the description for one jj change from its diff: a title in the repository's convention and a body only when the reason is not obvious. During implementation, commit each independently reviewable change when ready. Keep the associated tests and implementing model credits with it. |
| [at-a-glance](at-a-glance/SKILL.md) | Shows where to resume, what still blocks progress and who acts next. Keeps the reasoning and evidence in the same reply. |

## Install

```sh
npx skills@latest add lonlydwolf/skills --skill audit --skill request-review --skill file-pr --skill jj-commit-message
```

Choose the tools you use when prompted. Add `-g` to install for every project instead of the current one.

Agents can select `jj-commit-message` when committing work in a Jujutsu repository and `file-pr` when filing a pull request. You can still invoke either by name. After updating an existing installation, refresh the host’s skill list so it picks up the invocation policy.

`audit` and `request-review` run only when invoked by name. The exact command depends on the tool, for example `/request-review` in Claude Code or `/skill:request-review` in Pi.

### Try at-a-glance locally

From the project where you want to try the skill, point the installer at your local checkout. Replace the example path with yours.

```sh
npx skills@latest add /path/to/skills --skill at-a-glance
```

In Codex, try `$at-a-glance What still blocks this merge?` for one reply. Use `$at-a-glance on` to keep the preference for this chat, and `$at-a-glance off` to end it. Other hosts use their own skill selector. The chat preference lasts while the host retains the instruction in context.

The reading rules live in one portable skill file. Codex also reads a small invocation policy that keeps ordinary requests from selecting the skill automatically.

For a longer handoff, try `$at-a-glance I’m back after two days. Where do we resume?` The reply leads with the last confirmed result and what to verify next. Commands you need to run get their own copyable blocks. Simple questions still get direct answers.

The [prototype report](docs/at-a-glance.html) compares the original replies and explains the research. The [interruption trial](docs/at-a-glance-evaluation.md) includes six harder prompts, an answer key and a score sheet for testing the current version.

## jj-commit-message from the terminal

The skill can draft a description without an agent session. Send the recent titles and the change's diff to a headless agent, invoke the skill by name, and hand the result to `jj describe --stdin --editor`. That opens the draft in your editor, and jj drops the `JJ:` notes when you save. Capture the draft first, so that a failed call never reaches `jj describe`. With Claude Code, for example:

```sh
draft="$({
  echo "Recent titles in this repository:"
  jj log --no-graph -r 'ancestors(@, 12) ~ @' -T 'description.first_line() ++ "\n"'
  echo "The diff:"
  jj diff -r @ --git
} | claude -p --tools "" --no-session-persistence "/jj-commit-message I wrote this change myself. The titles and the diff are on standard input.")" \
  && [ -n "$draft" ] \
  && printf '%s\n' "$draft" | jj describe --stdin --editor
```

Wrap this in a jj alias or a shell function of your own. The skill must be installed where the agent looks for skills.

## What these skills assume

For delegated work, pass the confirmed implementing model names, coordinator, completed reviewers, GitHub handle and user-facing app with the handoff. The skills omit unknown details. Existing installations pick up the new attribution rules when refreshed. Previous commits and pull requests stay unchanged.

They hold procedure for one kind of task. They do not hold personal preferences, such as which version-control tool you use or which model reviews: say those in your prompt or in your own instruction files. A repository's own conventions, such as its title format or pull request template, outrank the defaults in these skills.

In `request-review` the reviewer needs no skill of its own: the brief it receives carries its rules. Authors fix, the reviewer only reports, and anything still disputed after one follow-up goes to you. It stops after its report, so filing the pull request stays your decision.

## What has and has not been tried

The skills have been exercised on test repositories. Trials on real work are still ahead.

## Rules for a skill in this collection

- One job, written for any agent tool. Name no tool-specific command where a plain description works.
- About 100 lines or fewer. Remove an instruction if agents already behave that way without it.
- It exists because the same instruction was being typed by hand repeatedly, or because one mistake was costly enough to prevent.
- Unique name across the repository, registered in the [skill catalog](../../.claude-plugin/README.md).

## Sources

These skills adapt ideas from [t3dotgg/tstack](https://github.com/t3dotgg/tstack) (`sol-loop`, `file-pr`), [mattpocock/skills](https://github.com/mattpocock/skills) (`pr`, `code-review`) and [pstack](https://github.com/cursor/plugins/tree/main/pstack) (`interrogate`, `orchestrate`). The text is written for this collection.
