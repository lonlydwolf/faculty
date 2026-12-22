# Unit Contract: Conditional Requests and Validators

**Unit ID:** `U01`
**Entry:** `STANDARD`

## Intent

Develop accurate mental models of HTTP validators and conditional requests so the learner can trace cache revalidation without confusing validation headers with storage directives.

## Core Sources

- RFC 9110: HTTP Semantics (Section 13: Conditional Requests), https://www.rfc-editor.org/rfc/rfc9110.html

## Scaffolding and Friction

**Possible Scaffolds:** Side-by-side HTTP request and response traces showing 200 OK vs 304 Not Modified.
**Known Friction:** None established.
**Constraints:** None established.

## Scope and Cut List

**In Scope:** Strong vs weak ETag semantics, `If-None-Match`, and `304 Not Modified` responses.
**Cut List:** `If-Match` optimistic concurrency writes and range requests.

## Milestones

### M01: Conditional Revalidation Trace

**Position:** `FINAL`
**Evidence Type:** `CONCEPTUAL`
**Target Capability:** `Predict conditional request headers and origin status codes during cache revalidation.`
**Conceptual Evidence:** `Closed-book trace of ETag comparison, If-None-Match evaluation, and 304 Not Modified vs 200 OK responses.`
**Applied Evidence:** `N/A`
