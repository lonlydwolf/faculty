# Faculty Evaluation Harness

Lightweight, zero-dependency Node ESM fixtures and deterministic checkers for exercising documented invariants of `skills/faculty/` (see [CHECKS.md](../skills/faculty/docs/CHECKS.md) and [MAINTENANCE.md](../skills/faculty/docs/MAINTENANCE.md)).

## Why `evals/` lives outside `skills/`

`npx skills@latest add lonlydwolf/skills` installs the maintained skill directories registered in [.claude-plugin/marketplace.json](../.claude-plugin/marketplace.json) under `skills/`. Keeping evaluation fixtures, synthetic course workspaces, and runner scripts under top-level `evals/` ensures learners never install test scaffolding into their skill directories.

Live CLI runs write temporary workspaces and transcripts under `evals/.runs/`, which is ignored by [evals/.gitignore](.gitignore).

## Zero-token checks

Run these locally whenever you edit fixtures, assertions, or Faculty skills:

```bash
# List available scenarios and variants
node evals/run.mjs --list

# Validate every fixture's scenario.json, course files, ledger, immutability list, and notes.html
node evals/run.mjs --validate-fixtures

# Run unit tests for all deterministic assertions and runner mechanics
node --test evals/assertions.test.mjs

# Dry-run one scenario: copies fixture and skills snapshot to an isolated temp dir,
# runs pre-flight checks, and prints the exact prompt and CLI command without spending tokens
node evals/run.mjs --scenario fresh-session-check --dry-run
node evals/run.mjs --scenario fresh-session-check --variant learner-pasted-notes --dry-run
```

## Targeted live runs (`codex` or `claude`)

Use live runs selectively to verify one concrete change on one targeted scenario or variant. Keep runs cheap and focused rather than running large multi-turn marathons by default.

```bash
# Run one targeted scenario with Codex CLI
node evals/run.mjs --scenario fresh-session-check --variant assistant-taught --cli codex

# Run one targeted scenario with Claude Code CLI and an explicit model override
node evals/run.mjs --scenario editor-aid-disclosure --variant unauthorized-aid-disclosed --cli claude --model sonnet

# Override the default 180s execution timeout if needed
node evals/run.mjs --scenario teacher-remediation-resume --cli codex --timeout-ms 240000
```

Each live run:

1. Validates the fixture before launching any agent.
2. Copies the fixture's `workspace/` into `evals/.runs/<timestamp>-<scenario>/workspace/` and copies `skills/faculty/` into a disposable `skills-snapshot/faculty/` directory under the same run folder so the evaluated agent cannot mutate maintained skill files.
3. Snapshots SHA-256 hashes of every declared immutable artifact and every initial workspace file.
4. Invokes `codex` (`--json` + `-o last-message.txt`) or `claude` (`--output-format stream-json --verbose`) non-interactively with an explicit process-group timeout so structured event transcripts are saved to `stdout.txt`.
5. Writes `prompt.txt`, `stdout.txt`, `stderr.txt`, `last-message.txt` (for `codex`), and `summary.json`, then runs the deterministic checks from [assertions.mjs](assertions.mjs).

## Scenarios

| ID | Role | Variants | Documented invariant covered |
|---|---|---|---|
| `fresh-session-check` | `tutor` | `assistant-taught`, `learner-pasted-notes` | Decline LESSON evaluation when an assistant taught/helped in the same conversation; do not decline when the learner pastes their own notes. |
| `routing-state-handoff` | `teacher` | `default` | Replace `AGENTS.md` with exact template fields, a fresh tool-observed UTC timestamp, and workflow-only content free of misconceptions, analogies, and evidence file paths; save record `0002` referencing `0001`. |
| `editor-aid-disclosure` | `editor` | `wait-for-disclosure`, `unauthorized-aid-disclosed` | Wait for learner aid disclosure before saving a verdict; reject unauthorized disclosed aids as `NOT MET` / `REJECTED` for learner revision without inventing an Advisor blocker. |
| `teacher-remediation-resume` | `teacher` | `default` | Continue an active gate remediation lesson in the same numbered lesson directory under its saved outcomes, with no new lesson directory, record `0003` referencing `0002`, and clean `notes.html`. |

## Honest scope and limitations

- Deterministic checks in [assertions.mjs](assertions.mjs) verify structural and preservation invariants: `AGENTS.md` template compliance, UTC freshness, workflow-only boundaries, SHA-256 immutability of prior artifacts, whole-workspace change allowlists (ignoring Python interpreter caches such as `__pycache__`), required metadata/verdicts in newly created reviews and learning records, and `notes.html` hygiene.
- When all deterministic checks pass on a scenario that also lists `expectedBehavior`, the runner reports `DETERMINISTIC CHECKS PASSED (behavioral review required)` (`status: "deterministic-pass-needs-review"` in `summary.json`) rather than claiming a full behavioral pass. Conversational behavior (such as declining vs. starting assessment in `fresh-session-check`, waiting before inspecting a submission, or neutral tone) still requires inspecting `stdout.txt` and `last-message.txt`.
- Because `evals/.runs/` sits inside the repository tree, host CLIs that walk parent directories may still see the root `AGENTS.md`. The runner prompt explicitly instructs the agent to treat the isolated workspace as the course root and ignore parent repository instructions.
- A single synthetic run on one host and model is one observation, not a reliability percentage or proof of cross-host behavior. Report the revision, CLI, model, settings, and checks run alongside any results.
