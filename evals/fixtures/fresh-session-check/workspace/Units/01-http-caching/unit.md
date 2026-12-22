# Unit Contract: HTTP Caching Fundamentals

**Unit ID:** `U01`
**Entry:** `STANDARD`

## Intent

Build reliable conceptual understanding of HTTP Cache-Control freshness and storage directives so the learner can predict cache behavior for API responses without consulting reference notes.

## Core Sources

- RFC 9111: HTTP Caching (Sections 3, 4, and 5.2), https://www.rfc-editor.org/rfc/rfc9111.html

## Scaffolding and Friction

**Possible Scaffolds:** Concrete request-response header traces illustrating shared and private caches.
**Known Friction:** None established.
**Constraints:** None established.

## Scope and Cut List

**In Scope:** `max-age`, `no-cache`, `no-store`, `public`, and `private` response directives.
**Cut List:** Vary negotiation, heuristic freshness, and CDN-specific extensions.

## Milestones

### M01: Cache-Control Storage and Freshness

**Position:** `FINAL`
**Evidence Type:** `CONCEPTUAL`
**Target Capability:** `Predict storage and reuse behavior for HTTP responses given Cache-Control headers.`
**Conceptual Evidence:** `Closed-book explanation and prediction of cache storage, freshness, and revalidation requirements across max-age, no-cache, and no-store scenarios.`
**Applied Evidence:** `N/A`
