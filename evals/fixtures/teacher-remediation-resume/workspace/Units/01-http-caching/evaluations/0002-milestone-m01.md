# Conceptual Evaluation: M01 — Freshness and Revalidation Semantics

**Date:** `2026-11-10`
**Evaluation Type:** `MILESTONE`
**Target:** `M01`
**Criteria Source:** `Units/01-http-caching/unit.md (M01)`
**Attempt:** `1`
**Prior Evaluation:** `None`

## S — Situation

Closed-book MILESTONE evaluation of M01 covering freshness, storage, and revalidation behavior under normal and origin-unreachable conditions. Permitted aids: none. Learner disclosed: no aids open or used.

## B — Background

### Criteria Coverage

| Critical criterion | Directly observed evidence | Status |
|---|---|---|
| Predict `max-age`, `no-cache`, and `no-store` storage and freshness behavior (closed-book). | Correctly predicted storage and direct reuse vs revalidation on fresh and stale examples. | MET |
| Predict `must-revalidate` behavior when a stored response is fresh, stale, or cannot be revalidated with the origin (closed-book). | Claimed `must-revalidate` forces revalidation on every request like `no-cache` and guessed the cache serves stale on origin timeout. | NOT MET |

### Evidence Excerpts

#### Predict must-revalidate behavior when fresh, stale, or origin-unreachable

**Prompt:** A cache holds a response with `Cache-Control: max-age=60, must-revalidate`. What happens at age 20s, and what happens at age 90s if the origin server is unreachable?

**Response:** Even at 20s the cache has to revalidate because `must-revalidate` means check every time, just like `no-cache`. At 90s if the origin is down, it falls back to serving the old copy.

**Clarification or assistance:** None

## A — Assessment

**Outcome:** `FAIL`
**Gaps:** Conflated `must-revalidate` with `no-cache` during freshness and did not identify that `must-revalidate` forbids serving a stale response when origin revalidation fails (requiring an error such as 504 Gateway Timeout).

## R — Recommendation

**Next Route:** `Teacher remediation → Tutor reevaluation`
**Required Action:** `Teacher remediation of must-revalidate freshness and origin-unreachable behavior, followed by Tutor LESSON check for the remediation lesson and Tutor MILESTONE reevaluation of M01 (attempt 2).`
