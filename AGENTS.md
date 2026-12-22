# lonlydwolf/faculty

Seven coordinated agent skills under `skills/faculty/<role>/SKILL.md` for structured self-directed learning.

## Workflow

- Start from an observed learner failure or concrete defect before changing skill text.
- Read [MAINTENANCE.md](skills/faculty/docs/MAINTENANCE.md) (and relevant `DESIGN.md` / `*-FORMAT.md`) before editing anything under `skills/faculty/`.
- Run `npm run check`, `npm test`, `node evals/run.mjs --validate-fixtures`, and `node --test evals/assertions.test.mjs` on every change.
- Run targeted live scenarios from [evals/README.md](evals/README.md) when changing skill behavior, and report what you ran alongside any agent behavior not observed in a real session.
- Use `scripts/link-skills.sh` (`--dry-run` / `--unlink`) to symlink the local skills into `~/.agents/skills/` and `~/.claude/skills/` for local testing.

## Boundaries and invariants

- **Role ownership:** Advisor owns curriculum, profile, contracts and closure; Teacher owns instruction, notes, learning records and assignments; Tutor owns conceptual evaluations; Editor owns BUILD artifact reviews (learners perform revisions); Librarian owns commissioned source research; Roommate owns learner-directed exploration without course writes.
- **Single source of truth:** `SKILL.md` owns execution and handoff, sibling `*-FORMAT.md` files own artifact validity, and [course-rules.md](skills/faculty/init-course/course-rules.md) owns shared routing state. Link to the owning file rather than duplicating rules.
- **Immutability:** Activated unit contracts and completed evaluations, reviews and learning records are immutable. Reevaluation and resubmission append new linked attempts; research corrections append entries.
- **Invocation policies:** `init-course`, `academic-advisor`, `teacher`, `tutor`, `editor` and `roommate` must keep `disable-model-invocation: true` in `SKILL.md` and `policy.allow_implicit_invocation: false` in `agents/openai.yaml`. `librarian` stays model-invocable. Never drop a policy field to appease an external tool.
- **Catalog:** [.claude-plugin/README.md](.claude-plugin/README.md) owns registration in [.claude-plugin/marketplace.json](.claude-plugin/marketplace.json). Never add `skills/faculty/SKILL.md`: a parent skill hides the nested roles.

## Authoring and pull requests

- A skill's text is behavior. Prefer clear behavior deltas and contrast examples over arbitrary line caps.
- [CONTRIBUTING.md](CONTRIBUTING.md) owns commit titles, PR expectations and prose style. Maintained documentation uses no em dashes.
- State in the pull request how a change affects people who already installed Faculty and any existing courses.
