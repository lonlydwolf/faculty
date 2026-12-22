# Unit Contract: HTTP Caching and Revalidation

**Unit ID:** `U01`
**Entry:** `STANDARD`

## Intent

Build reliable conceptual understanding of HTTP response caching and revalidation semantics so the learner can predict cache behavior during both normal operation and origin-unavailability events.

## Core Sources

- RFC 9111: HTTP Caching (Sections 4 and 5.2), https://www.rfc-editor.org/rfc/rfc9111.html

## Scaffolding and Friction

**Possible Scaffolds:** Side-by-side failure-mode tables comparing `no-cache` and `must-revalidate`.
**Known Friction:** None established.
**Constraints:** None established.

## Scope and Cut List

**In Scope:** `max-age`, `no-cache`, `no-store`, `must-revalidate`, and stale-response failure behavior.
**Cut List:** `stale-while-revalidate` and `stale-if-error` extensions.

## Milestones

### M01: Freshness and Revalidation Semantics

**Position:** `NON-FINAL`
**Evidence Type:** `CONCEPTUAL`
**Target Capability:** `Predict storage, freshness, and revalidation behavior including origin-unreachable error handling.`
**Conceptual Evidence:** `Closed-book explanation and prediction of max-age, no-cache, no-store, and must-revalidate behavior when a stored response is fresh, stale, or cannot be revalidated.`
**Applied Evidence:** `N/A`

### M02: End-to-End Caching Policy Design

**Position:** `FINAL`
**Evidence Type:** `CONCEPTUAL`
**Target Capability:** `Choose and justify Cache-Control header sets for diverse API endpoints.`
**Conceptual Evidence:** `Closed-book selection and defense of Cache-Control policies across public, private, and sensitive endpoints.`
**Applied Evidence:** `N/A`
