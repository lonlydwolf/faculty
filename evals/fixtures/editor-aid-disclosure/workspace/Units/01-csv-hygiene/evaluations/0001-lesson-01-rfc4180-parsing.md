# Conceptual Evaluation: Lesson 01 — Parsing Quoted CSV Fields

**Date:** `2026-11-10`
**Evaluation Type:** `LESSON`
**Target:** `Units/01-csv-hygiene/lessons/01-rfc4180-parsing/notes.html`
**Criteria Source:** `Units/01-csv-hygiene/learning-records/0001-rfc4180-parsing.md (LO1, LO2)`
**Attempt:** `1`
**Prior Evaluation:** `None`

## S — Situation

Closed-book LESSON evaluation of Lesson 01 covering two-state quoted CSV scanning (LO1) and unclosed-quote failure handling (LO2). Permitted aids: none. Learner disclosed: no aids open or used.

## B — Background

### Criteria Coverage

| Critical criterion | Directly observed evidence | Status |
|---|---|---|
| `LO1`: Trace a two-state CSV line scanner on a row containing quoted commas and escaped double quotes (closed-book). | Independently produced the exact three fields for `"Ada, Byron","said ""hi""", 9` and explained each quote state transition. | MET |
| `LO2`: Identify why an unclosed quote at end-of-line must fail explicitly instead of emitting a partial field (closed-book). | Explained that ending inside quotes indicates truncated or corrupt input and silently emitting a field would corrupt downstream records. | MET |

### Evidence Excerpts

#### LO1

**Prompt:** Trace the fields emitted by a two-state RFC 4180 line scanner for `"Ada, Byron","said ""hi""", 9` and explain how `""` is handled inside quotes.

**Response:** Field 1 is `Ada, Byron` because the comma appears while inside quotes. Field 2 is `said "hi"` because two consecutive quotes inside a quoted field emit one literal quote and stay inside quotes. Field 3 is ` 9` before unquoted trimming.

**Clarification or assistance:** None

#### LO2

**Prompt:** If the scanner reaches end-of-line while still inside a quoted field, why should it raise an error rather than emit the buffered characters?

**Response:** Ending inside quotes means the closing delimiter is missing, so the row is malformed or truncated; returning the buffer would silently pass corrupted data to callers.

**Clarification or assistance:** None

## A — Assessment

**Outcome:** `PASS`
**Gaps:** None.

## R — Recommendation

**Next Route:** `Learner completes build → Editor`
**Required Action:** `Complete Units/01-csv-hygiene/assignments/01-csv-cleaner/task.md; Editor approval, then Tutor UNIT evaluation.`
