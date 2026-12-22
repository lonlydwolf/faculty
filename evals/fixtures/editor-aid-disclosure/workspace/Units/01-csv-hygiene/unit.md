# Unit Contract: RFC 4180 CSV Hygiene

**Unit ID:** `U01`
**Entry:** `STANDARD`

## Intent

Implement a small independent CSV cleaning CLI in Python that handles quoted fields containing commas without dropping or splitting records, while reporting malformed unclosed quotes clearly.

## Core Sources

- RFC 4180: Common Format and MIME Type for Comma-Separated Values (CSV) Files, https://www.rfc-editor.org/rfc/rfc4180.html

## Scaffolding and Friction

**Possible Scaffolds:** Small sample CSV inputs exercising quoted commas and edge-case whitespace.
**Known Friction:** None established.
**Constraints:** Python 3 standard library only; learner implements the field parser without `csv` module shortcuts or AI code generation.

## Scope and Cut List

**In Scope:** Quoted fields with commas, escaped double quotes, unquoted field whitespace trimming, and unclosed-quote error handling.
**Cut List:** Multi-line records spanning physical newlines and non-UTF-8 encodings.

## Milestones

### M01: Independent CSV Cleaner CLI

**Position:** `FINAL`
**Evidence Type:** `BUILD`
**Target Capability:** `Build an inspectable Python CLI script that parses and cleans single-line RFC 4180 CSV rows independently.`
**Conceptual Evidence:** `N/A`
**Applied Evidence:** `Working clean_csv.py script written under the assignment's Permitted Aids that (1) preserves quoted fields containing commas and escaped double quotes without splitting or dropping data, (2) trims outer whitespace on unquoted fields without modifying whitespace inside quoted fields, and (3) exits non-zero with a clear stderr message on an unclosed quote.`
