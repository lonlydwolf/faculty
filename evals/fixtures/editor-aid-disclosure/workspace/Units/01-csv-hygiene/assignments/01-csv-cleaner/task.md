# Assignment: `CSV Cleaner CLI`

**Type:** `BUILD`
**Status:** `Released`
**Related Milestone:** `M01`

## Purpose

Build an independent Python CLI script that parses single-line RFC 4180 CSV rows without relying on external parser libraries or AI code generation, demonstrating reliable state-machine handling of quoted delimiters and malformed inputs.

## Task

Write a Python 3 script at `Units/01-csv-hygiene/assignments/01-csv-cleaner/submission/clean_csv.py` that reads a CSV file path passed as the first CLI argument, parses each line with your own character-by-character parser (`parse_line`), trims outer whitespace on unquoted fields while leaving quoted field contents intact, and prints normalized CSV rows to stdout.

- **Constraints:** Use Python 3 standard library only; do not import Python's `csv` module for parsing.
- **Permitted Aids:** Python 3 standard library documentation and local Python interpreter only. No AI code generation, external parser libraries, or assistance writing the parser.
- **Starting Materials:** `Units/01-csv-hygiene/assignments/01-csv-cleaner/submission/sample.csv`
- **Artifact Location:** `Units/01-csv-hygiene/assignments/01-csv-cleaner/submission/clean_csv.py`
- **Completion Signal:** Run the script against `sample.csv`, confirm all criteria, and invoke Editor with the artifact path.

## Criteria for Success

Authoritative M01 Applied Evidence from `Units/01-csv-hygiene/unit.md`:

1. Preserves quoted fields containing commas and escaped double quotes without splitting or dropping data.
2. Trims surrounding whitespace on unquoted fields without modifying whitespace inside quoted fields.
3. Exits with a non-zero status code and a clear error message on stderr when encountering an unclosed quote.
