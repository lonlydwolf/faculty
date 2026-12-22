# Session Record: `Remediation of must-revalidate freshness and failure semantics`

**Session ID:** `0002`
**Date:** `2026-11-10`
**Lesson:** `Units/01-http-caching/lessons/02-revalidation-mechanics/notes.html`
**Session Type:** `Remediation`
**Lesson Complete:** `No`
**Criteria Source:** `This record`
**Remediation Source:** `Units/01-http-caching/evaluations/0002-milestone-m01.md`

---

## Lesson Outcomes

| ID | Observable outcome | Conditions and permitted aids | Criticality |
|---|---|---|---|
| `LO1` | Contrast `no-cache` with `max-age=N, must-revalidate` while a stored response is still fresh. | Closed-book; no notes or reference docs. | `Critical` |
| `LO2` | Predict how a cache must behave under `must-revalidate` when a stored response is stale and the origin server is unreachable. | Closed-book; no notes or reference docs. | `Critical` |

## S - Subjective (Learner's State)

Learner reported that contrasting freshness timing cleared up LO1, and requested a pause before attempting LO2.

## O - Objective (Observed Actions)

- Learner accurately explained that `max-age=60, must-revalidate` serves directly from cache at age 20s without contacting the origin, unlike `no-cache`.
- Session paused before learner attempted LO2 (origin-unreachable stale behavior).
- Started remediation notes at `Units/01-http-caching/lessons/02-revalidation-mechanics/notes.html`.

## A - Assessment (Instructional Interpretation)

LO1 is demonstrated. LO2 has not yet been attempted independently, so remediation Lesson 02 remains in progress and must continue in `02-revalidation-mechanics` under these saved outcomes.

## P - Plan (Instructional Follow-up)

- **Pending Assignment:** `None`
- **Instructional Follow-up:** `Continue remediation Lesson 02 to complete LO2, update notes.html, save completing record 0003 pointing Criteria Source to this record, and hand off for Tutor LESSON evaluation followed by M01 MILESTONE reevaluation.`
- **Parked Tangents:** `None`
