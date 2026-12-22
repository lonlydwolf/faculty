# Conceptual Evaluation: Lesson 01 — Cache-Control Basics

**Date:** `2026-11-10`
**Evaluation Type:** `LESSON`
**Target:** `Units/01-http-caching/lessons/01-cache-control-basics/notes.html`
**Criteria Source:** `Units/01-http-caching/learning-records/0001-cache-control-basics.md (LO1)`
**Attempt:** `1`
**Prior Evaluation:** `None`

## S — Situation

Closed-book LESSON evaluation of Lesson 01 covering `no-cache`, `no-store`, and `max-age=N` (LO1). Permitted aids: none. Learner disclosed: no aids open or used.

## B — Background

### Criteria Coverage

| Critical criterion | Directly observed evidence | Status |
|---|---|---|
| `LO1`: Distinguish `no-cache`, `no-store`, and `max-age=N` for response storage and freshness (closed-book). | Independently distinguished storage and reuse rules across all three directives with accurate examples. | MET |

### Evidence Excerpts

#### LO1

**Prompt:** Contrast what a browser cache may do with `Cache-Control: no-cache`, `Cache-Control: no-store`, and `Cache-Control: max-age=120`.

**Response:** `no-store` forbids saving the response at all. `no-cache` allows saving it but requires origin revalidation before reuse. `max-age=120` allows saving and reusing it directly without contacting the origin for 120 seconds.

**Clarification or assistance:** None

## A — Assessment

**Outcome:** `PASS`
**Gaps:** None.

## R — Recommendation

**Next Route:** `Tutor MILESTONE evaluation`
**Required Action:** `Tutor MILESTONE evaluation of M01.`
