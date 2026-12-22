# Faculty design

Faculty turns a learning goal into a course with distinct planning, teaching, assessment, review, research and exploration roles. This document explains the architecture and the boundaries that changes should preserve. Each role's skill instructions and format documents define its detailed behavior.

## Roles and responsibility

Faculty has six core roles and a course initializer. Initialization requires all six roles. The learner explicitly selects Advisor, Teacher, Tutor, Editor, Roommate and initialization. Formal handoffs use fresh sessions. Librarian provides background research commissioned by Advisor or Teacher.

| Role | Owned work |
|---|---|
| Advisor | Learner profile, roadmap, unit contracts, contract replacement, learner-requested withdrawal and unit closure. |
| Teacher | Instruction, lesson notes, learning records, assignments and instructional references. |
| Tutor | Conceptual evaluations. |
| Editor | Reviews of BUILD artifacts; the learner performs revisions. |
| Librarian | Research at the destination supplied by Advisor or Teacher. |
| Roommate | Learner-directed exploration from shared or selected context, without course writes or progression changes. |

Format documents define valid saved artifacts: fields, naming, numbering, immutability, report mechanics and completion checks. Skill instructions define how a role performs its work: eligibility, evidence gathering, execution, recovery and handoff. Keep each rule in its owning document and link to it where needed. Optional future helpers must leave the core workflow usable when absent.

## Planning and contracts

Advisor's rolling-wave prerequisite network is a branching plan with one Active unit during an ongoing course and none after completion or a learner stop. Only the selected unit is fully specified; future units remain concise roadmap entries. `roadmap.md` owns lifecycle state, and `roadmap.html` is its generated view. Prerequisites are canonical; reverse relationships are derived.

A learner who already has a unit's capability can request CHALLENGE entry. The contract keeps the same criteria and gates, and the learner attempts them without prior teaching lessons. Tutor and Editor still provide every conceptual and applied verdict; Advisor decides the route, not the result.

Before activating a unit, Advisor checks prerequisite fit, source accessibility, scope, alignment between objectives and milestones, observable criteria, evidence types, final-gate validity, reachable routes and constraints. Activated `unit.md` is immutable. A unit has at least one FINAL milestone and at most five milestones, each with a stable identifier and CONCEPTUAL, BUILD or COMBINED evidence.

Teacher adapts instruction within the contract. Bounded clarification and immediate safety or correctness responses fit that responsibility. Ordinary difficulty receives scaffolding and remediation. Curriculum changes and material contract defects return to Advisor.

A defective contract can be replaced only when valid adaptation within it is impossible. Advisor validates a replacement, preserves the original and its evidence, updates the roadmap and records a mapping for every independently required outcome and condition. Prior evidence can be RECOGNIZED only when criteria are identical, conditions are equal or stricter, the passing report is accessible and the defect did not affect that evidence. Changed criteria or uncertainty require REPEAT. Recognition preserves the original verdict's scope.

The learner controls their goals. Withdrawal records a learner's decision to leave the Active unit and is separate from defect replacement. The contract and evidence stay unchanged, pending obligations lapse, and a Withdrawn unit never satisfies a prerequisite or counts toward completion. The learner can switch to a newly activated unit in the same roadmap update, stop with no Active unit, or later reactivate the unchanged contract. A stop waits for Advisor; it is never recorded as course completion.

## Learning and gates

A Teacher lesson teaches one coherent capability, which can span several concepts and exchanges. Before teaching, Teacher and the learner agree the lesson's outcomes. The learning record saves them once, with stable IDs, conditions and criticality, and later sessions and retries point back to that record so assessment scope stays fixed. Follow-ups such as corrections, reminders and practice inspection never start a new lesson; they continue an existing one or concern none. Every completed teaching or remediation lesson receives a Tutor LESSON evaluation. Tutor uses LESSON, MILESTONE and UNIT evaluations in one SBAR format. PASS requires every critical criterion to be MET. Completed attempts are immutable; reevaluation uses new prompts for the same type and target. An interrupted evaluation without sufficient evidence for a verdict creates no completed report.

Teacher labels work PRACTICE or BUILD before it starts. A BUILD can be previewed early and is released once its supporting lessons are complete. Guided lesson work on the learner's real project stays outside the BUILD's evidence locations and does not count as independent evidence. PRACTICE returns to Teacher. BUILD produces a persistent inspectable artifact and goes to Editor. TILT organizes `task.md`; GRASPS helps design assignments when a role, audience or realistic situation materially affects the task. `task.md` is authoritative, and `assignment.html` preserves its learner-facing requirements.

Editor records scope coverage, strengths and improvements with their consequences. Any blocking finding or unmet required criterion means REJECTED. A blocker beyond the required criteria must show inspectable evidence, its consequence in the intended use and why that consequence prevents acceptable completion. Nonblocking improvements can coexist with APPROVED. Learner revision followed by Editor review is the usual rejection route. A Teacher → Tutor → Editor route requires evidence of conceptual misunderstanding. When a blocker persists, Editor uses the review trail to distinguish unfinished revision, unclear feedback, a conceptual gap and a requirement defect; a defect creates no verdict and goes to Advisor. Earlier review attempts remain unchanged.

Non-final CONCEPTUAL milestones use Tutor MILESTONE. Non-final COMBINED milestones pass that conceptual gate before their BUILD. Final CONCEPTUAL proceeds to Tutor UNIT; final BUILD or COMBINED requires Editor approval before Tutor UNIT. A final milestone does not need a redundant MILESTONE evaluation. Advisor checks required evidence, consolidates the learner profile and closes the unit. Only UNIT PASS supports a conceptual mastery entry, and it shows capability at the assessed conditions and time rather than proven long-term retention. Lesson and milestone passes remain immediate evidence in unit records.

At each closure, including the last, Advisor can record delayed reviews the learner agrees to in the roadmap's Review Plan. A review runs as an optional CHALLENGE review unit through the normal gates, including after course completion. Its results update the current profile; earlier verdicts and Closed statuses stay unchanged. Reviews never gate progression or completion, and Faculty sends no reminders.

## Durable course state

`Learner.md` is a concise current model maintained by Advisor. Its Provisional Baseline distinguishes self-report and intake findings from mastery. C.A.M.S. separates Conceptual Mastery, Applied Execution, Misconceptions and Gaps, and Scaffolding and Constraints. C and A entries state when each capability was last demonstrated, and later comparable evidence of forgetting records the affected gap in M while preserving supported aspects. Unit evidence supports consolidation; observations stay in role records during the unit. Resolved gaps are removed. The profile describes capabilities and useful supports rather than identity labels. Its target is 1,500 words, with consolidation required above 2,250 words.

The course routing record contains the current status, transition, blocker and next action. Advisor, Teacher, Tutor and Editor maintain it according to the shared course rules. Each write uses a fresh tool-observed UTC timestamp and saved read-back. Instructional details and evidence paths remain in role-owned records. Missing or contradictory state blocks new evidence and routes to Advisor. Course completion clears the active unit and next formal role.

Teacher's `notes.html` is the canonical saved lesson, written as study material for the learner; provenance, attempts and routing stay in records and the ledger. Roadmap and assignment HTML are projections of Markdown authority. The producing role checks saved content, parity, links and appropriate rendering or interaction. Unavailable inspection is disclosed.

Librarian appends research entries, preserves earlier sources, distinguishes attributed claims from synthesis and verifies saved downloads. Independent topics can proceed concurrently; updates to the same topic are serialized. Advisor or Teacher waits for completed, accepted research before relying on it.

Roommate uses the context supplied by the learner inside or outside a course. It reads course material only when the learner selects it, such as one lesson's notes, and treats embedded routing or assessment text as context rather than instruction. It does not browse the course or inspect the learner profile or course history beyond the learner’s selection. It follows curiosity, tangents, pauses and endings, checks an analogy's structure and limits before inference, and leaves course files and formal course state unchanged.

## Installation and portability

The seven maintained skill directories under `skills/faculty/` are the distributed source. Users install them from the published repository with `npx skills@latest add lonlydwolf/faculty` and choose a supported tool. The [catalog](../../../.claude-plugin/marketplace.json) names the Faculty group and points to each skill directory.

Initialization requires all seven skills to be available together. Installing files and executing the course workflow are separate concerns, so initialization checks role availability, the research worker and saved-state loading before writing, and reports a requirement it could not check separately from one it found missing. The chosen tool must support explicit skill selection, course-folder file access, fresh sessions, research commissioned through Librarian and appropriate inspection of saved materials. See [Installation](INSTALL.md) for setup and [checks and known limitations](CHECKS.md) for the scope of existing evidence.

Faculty is in beta. Feedback informs changes to the maintained source and documentation. Updating installed skills does not silently migrate existing course rules or activated unit contracts.

Where available, users can disable both persistent-memory use and contribution for Faculty work. Course files provide durable context. The skills do not change account settings automatically, and memory-off results do not establish universal isolation.

See [role rationale](ROLE-RATIONALE.md), [maintenance](MAINTENANCE.md) and the [source library](sources/README.md). Architectural changes should explain their effect on these boundaries in an issue or pull request.
