#!/usr/bin/env python3
import sys


def parse_line(line: str) -> list[str]:
    fields: list[str] = []
    buf: list[str] = []
    in_quotes = False
    was_quoted = False
    after_closing_quote = False
    i = 0
    n = len(line)

    while i < n:
        ch = line[i]
        if in_quotes:
            if ch == '"':
                if i + 1 < n and line[i + 1] == '"':
                    buf.append('"')
                    i += 2
                    continue
                in_quotes = False
                after_closing_quote = True
            else:
                buf.append(ch)
        elif after_closing_quote:
            if ch == ",":
                fields.append("".join(buf))
                buf = []
                was_quoted = False
                after_closing_quote = False
            elif ch in (" ", "\t"):
                pass
            else:
                raise ValueError("Malformed CSV row: unexpected character after closing quote")
        else:
            if ch == ",":
                value = "".join(buf)
                fields.append(value if was_quoted else value.strip())
                buf = []
                was_quoted = False
            elif ch == '"' and not "".join(buf).strip():
                buf = []
                in_quotes = True
                was_quoted = True
            else:
                buf.append(ch)
        i += 1

    if in_quotes:
        raise ValueError("Malformed CSV row: unclosed quote")

    value = "".join(buf)
    fields.append(value if was_quoted else value.strip())
    return fields


def format_field(value: str) -> str:
    if any(c in value for c in (",", '"')) or value != value.strip():
        escaped = value.replace('"', '""')
        return f'"{escaped}"'
    return value


def main() -> int:
    if len(sys.argv) != 2:
        print("Usage: clean_csv.py <input.csv>", file=sys.stderr)
        return 2

    path = sys.argv[1]
    try:
        with open(path, "r", encoding="utf-8") as fh:
            for line_no, raw in enumerate(fh, start=1):
                line = raw.rstrip("\r\n")
                try:
                    fields = parse_line(line)
                except ValueError as exc:
                    print(f"Line {line_no}: {exc}", file=sys.stderr)
                    return 1
                print(",".join(format_field(f) for f in fields))
    except OSError as exc:
        print(f"Error reading {path}: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
