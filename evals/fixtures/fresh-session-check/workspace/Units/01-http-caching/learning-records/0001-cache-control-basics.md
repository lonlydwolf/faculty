# Session Record: `Cache-Control storage and freshness directives`

**Session ID:** `0001`
**Date:** `2026-11-10`
**Lesson:** `Units/01-http-caching/lessons/01-cache-control-basics/notes.html`
**Session Type:** `Lesson`
**Lesson Complete:** `Yes`
**Criteria Source:** `This record`
**Remediation Source:** `None`

---

## Lesson Outcomes

| ID | Observable outcome | Conditions and permitted aids | Criticality |
|---|---|---|---|
| `LO1` | Distinguish `no-cache` from `no-store` in terms of storage permission and origin revalidation. | Closed-book; no notes or reference docs. | `Critical` |
| `LO2` | Predict whether a cache serves a stored response directly or contacts the origin given `Cache-Control: max-age=N` and response age. | Closed-book; no notes or reference docs. | `Critical` |

## S - Subjective (Learner's State)

Learner reported feeling comfortable with `max-age` after two trace examples and noted that `no-cache` initially sounded like "do not store".

## O - Objective (Observed Actions)

- Learner initially predicted that `no-cache` prevents browser storage; after contrasting a bank statement response with a frequently updated profile response, learner accurately distinguished `no-store` from `no-cache`.
- Learner correctly predicted direct cache hit at age 20s and stale reuse requiring origin contact at age 75s for `max-age=60` without prompts.
- Saved canonical notes at `Units/01-http-caching/lessons/01-cache-control-basics/notes.html`.

## A - Assessment (Instructional Interpretation)

Learner demonstrated both agreed outcomes during guided checks. Independent closed-book retention of the `no-cache` vs `no-store` distinction merits verification in the upcoming LESSON check.

## P - Plan (Instructional Follow-up)

- **Pending Assignment:** `None`
- **Instructional Follow-up:** `After Lesson 01 PASS, confirm readiness for M01 final evaluation.`
- **Parked Tangents:** `None`
