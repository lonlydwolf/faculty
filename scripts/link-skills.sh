#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
FACULTY_DIR="$REPO_ROOT/skills/faculty"

SKILLS=(
  init-course
  academic-advisor
  teacher
  tutor
  editor
  librarian
  roommate
)

DRY_RUN=false
UNLINK=false

usage() {
  cat <<'EOF'
Usage: scripts/link-skills.sh [--dry-run] [--unlink] [-h|--help]

Symlink all 7 Faculty skills into:
  ~/.agents/skills/<name>  -> <repo>/skills/faculty/<name>
  ~/.claude/skills/<name>  -> ../../.agents/skills/<name>

Options:
  --dry-run   Show planned symlink changes without modifying the filesystem.
  --unlink    Remove symlinks created for the 7 Faculty skills.
  -h, --help  Show this help message.

Environment:
  HOME        Target home directory (override for safe testing).
EOF
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --dry-run)
      DRY_RUN=true
      ;;
    --unlink)
      UNLINK=true
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Error: unknown option '$1'" >&2
      usage >&2
      exit 1
      ;;
  esac
  shift
done

if [ -z "${HOME:-}" ]; then
  echo "Error: HOME is not set." >&2
  exit 1
fi

AGENTS_SKILLS_DIR="$HOME/.agents/skills"
CLAUDE_SKILLS_DIR="$HOME/.claude/skills"

skipped=0
changed=0
unchanged=0

ensure_dir() {
  local dir="$1"
  if [ -d "$dir" ]; then
    return 0
  fi
  if [ "$DRY_RUN" = true ]; then
    echo "[dry-run] mkdir -p $dir"
  else
    mkdir -p "$dir"
  fi
}

link_one() {
  local target_path="$1"
  local link_dest="$2"

  if [ -L "$target_path" ]; then
    local current_dest
    current_dest="$(readlink "$target_path")"
    if [ "$current_dest" = "$link_dest" ]; then
      echo "ok: $target_path -> $link_dest"
      unchanged=$((unchanged + 1))
      return 0
    fi
    if [ "$DRY_RUN" = true ]; then
      echo "[dry-run] update symlink: $target_path -> $link_dest (was $current_dest)"
    else
      ln -sfn "$link_dest" "$target_path"
      echo "updated: $target_path -> $link_dest (was $current_dest)"
    fi
    changed=$((changed + 1))
    return 0
  fi

  if [ -e "$target_path" ]; then
    echo "WARN: skipping $target_path (exists and is not a symlink)" >&2
    skipped=$((skipped + 1))
    return 2
  fi

  if [ "$DRY_RUN" = true ]; then
    echo "[dry-run] ln -s $link_dest $target_path"
  else
    ln -s "$link_dest" "$target_path"
    echo "linked: $target_path -> $link_dest"
  fi
  changed=$((changed + 1))
  return 0
}

unlink_one() {
  local target_path="$1"
  local expected_dest="$2"

  if [ -L "$target_path" ]; then
    local current_dest
    current_dest="$(readlink "$target_path")"
    if [ "$current_dest" != "$expected_dest" ]; then
      echo "WARN: skipping $target_path (symlink points to $current_dest, expected $expected_dest)" >&2
      skipped=$((skipped + 1))
      return 0
    fi
    if [ "$DRY_RUN" = true ]; then
      echo "[dry-run] rm $target_path"
    else
      rm "$target_path"
      echo "unlinked: $target_path"
    fi
    changed=$((changed + 1))
    return 0
  fi

  if [ -e "$target_path" ]; then
    echo "WARN: skipping $target_path (exists and is not a symlink)" >&2
    skipped=$((skipped + 1))
    return 0
  fi

  echo "absent: $target_path"
  unchanged=$((unchanged + 1))
}

if [ "$UNLINK" = true ]; then
  for skill in "${SKILLS[@]}"; do
    unlink_one "$CLAUDE_SKILLS_DIR/$skill" "../../.agents/skills/$skill"
    unlink_one "$AGENTS_SKILLS_DIR/$skill" "$FACULTY_DIR/$skill"
  done
else
  for skill in "${SKILLS[@]}"; do
    if [ ! -f "$FACULTY_DIR/$skill/SKILL.md" ]; then
      echo "Error: missing source skill at $FACULTY_DIR/$skill/SKILL.md" >&2
      exit 1
    fi
  done

  ensure_dir "$AGENTS_SKILLS_DIR"
  ensure_dir "$CLAUDE_SKILLS_DIR"

  for skill in "${SKILLS[@]}"; do
    if link_one "$AGENTS_SKILLS_DIR/$skill" "$FACULTY_DIR/$skill"; then
      link_one "$CLAUDE_SKILLS_DIR/$skill" "../../.agents/skills/$skill" || true
    else
      echo "WARN: skipping $CLAUDE_SKILLS_DIR/$skill (paired target $AGENTS_SKILLS_DIR/$skill was skipped)" >&2
      skipped=$((skipped + 1))
    fi
  done
fi

echo "Summary: changed=$changed unchanged=$unchanged skipped=$skipped"
