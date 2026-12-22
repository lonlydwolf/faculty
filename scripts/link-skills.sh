#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd -P)"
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
  ~/.claude/skills/<name>  -> ../../.agents/skills/<name> (or resolved path if ~/.claude is symlinked)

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

# Resolve a path's physical location even if leaf directories do not exist yet.
resolve_physical_path() {
  local p="$1"
  if [ -d "$p" ]; then
    (cd "$p" && pwd -P)
    return 0
  fi
  local suffix=""
  local cur="$p"
  while [ ! -d "$cur" ] && [ "$cur" != "/" ] && [ "$cur" != "." ]; do
    suffix="/$(basename "$cur")$suffix"
    cur="$(dirname "$cur")"
  done
  local base
  base="$(cd "$cur" && pwd -P)"
  if [ "$base" = "/" ]; then
    echo "$suffix"
  else
    echo "${base}${suffix}"
  fi
}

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

is_replaceable_symlink() {
  local kind="$1"
  local skill="$2"
  local current_dest="$3"

  case "$kind" in
    agents)
      case "$current_dest" in
        */skills/faculty/"$skill") return 0 ;;
        *) return 1 ;;
      esac
      ;;
    claude)
      case "$current_dest" in
        "../../.agents/skills/$skill"|*/.agents/skills/"$skill") return 0 ;;
        *) return 1 ;;
      esac
      ;;
    *)
      return 1
      ;;
  esac
}

verify_skill_link() {
  local target_path="$1"
  if [ "$DRY_RUN" = true ]; then
    return 0
  fi
  if [ ! -f "$target_path/SKILL.md" ]; then
    echo "Error: $target_path does not resolve to a readable SKILL.md" >&2
    exit 1
  fi
}

link_one() {
  local target_path="$1"
  local link_dest="$2"
  local kind="$3"
  local skill="$4"

  if [ -L "$target_path" ]; then
    local current_dest
    current_dest="$(readlink "$target_path")"
    if [ "$current_dest" = "$link_dest" ]; then
      verify_skill_link "$target_path"
      echo "ok: $target_path -> $link_dest"
      unchanged=$((unchanged + 1))
      return 0
    fi
    if ! is_replaceable_symlink "$kind" "$skill" "$current_dest"; then
      echo "WARN: skipping $target_path (symlink points to unrelated target: $current_dest)" >&2
      skipped=$((skipped + 1))
      return 2
    fi
    if [ "$DRY_RUN" = true ]; then
      echo "[dry-run] update symlink: $target_path -> $link_dest (was $current_dest)"
    else
      if ! ln -sfn "$link_dest" "$target_path"; then
        echo "Error: failed to update symlink $target_path -> $link_dest" >&2
        return 1
      fi
      verify_skill_link "$target_path"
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
    if ! ln -s "$link_dest" "$target_path"; then
      echo "Error: failed to create symlink $target_path -> $link_dest" >&2
      return 1
    fi
    verify_skill_link "$target_path"
    echo "linked: $target_path -> $link_dest"
  fi
  changed=$((changed + 1))
  return 0
}

unlink_one() {
  local target_path="$1"
  local expected_dest="$2"
  local alt_dest="${3:-}"

  if [ -L "$target_path" ]; then
    local current_dest
    current_dest="$(readlink "$target_path")"
    if [ "$current_dest" != "$expected_dest" ] && { [ -z "$alt_dest" ] || [ "$current_dest" != "$alt_dest" ]; }; then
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

AGENTS_REAL="$(resolve_physical_path "$AGENTS_SKILLS_DIR")"
CLAUDE_REAL="$(resolve_physical_path "$CLAUDE_SKILLS_DIR")"
SAME_DIR=false
if [ "$AGENTS_REAL" = "$CLAUDE_REAL" ]; then
  SAME_DIR=true
fi

CLAUDE_RELATIVE_WORKS=false
if [ "$SAME_DIR" = false ]; then
  claude_parent="$(dirname "$CLAUDE_REAL")"
  claude_grandparent="$(dirname "$claude_parent")"
  if [ "$claude_grandparent/.agents/skills" = "$AGENTS_REAL" ]; then
    CLAUDE_RELATIVE_WORKS=true
  fi
fi

claude_target_for() {
  local skill="$1"
  if [ "$CLAUDE_RELATIVE_WORKS" = true ]; then
    echo "../../.agents/skills/$skill"
  else
    echo "$AGENTS_REAL/$skill"
  fi
}

if [ "$UNLINK" = true ]; then
  if [ "$SAME_DIR" = true ]; then
    echo "note: $CLAUDE_SKILLS_DIR and $AGENTS_SKILLS_DIR resolve to the same directory; unlinking once"
  fi
  for skill in "${SKILLS[@]}"; do
    if [ "$SAME_DIR" = false ]; then
      unlink_one "$CLAUDE_SKILLS_DIR/$skill" "$(claude_target_for "$skill")" "../../.agents/skills/$skill"
    fi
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
  if [ "$SAME_DIR" = false ]; then
    ensure_dir "$CLAUDE_SKILLS_DIR"
  else
    echo "note: $CLAUDE_SKILLS_DIR and $AGENTS_SKILLS_DIR resolve to the same directory; skipping duplicate Claude symlinks"
  fi

  for skill in "${SKILLS[@]}"; do
    rc=0
    link_one "$AGENTS_SKILLS_DIR/$skill" "$FACULTY_DIR/$skill" "agents" "$skill" || rc=$?
    if [ "$rc" -eq 0 ]; then
      if [ "$SAME_DIR" = false ]; then
        claude_rc=0
        link_one "$CLAUDE_SKILLS_DIR/$skill" "$(claude_target_for "$skill")" "claude" "$skill" || claude_rc=$?
        if [ "$claude_rc" -eq 1 ]; then
          exit 1
        fi
      fi
    elif [ "$rc" -eq 2 ]; then
      if [ "$SAME_DIR" = false ]; then
        echo "WARN: skipping $CLAUDE_SKILLS_DIR/$skill (paired target $AGENTS_SKILLS_DIR/$skill was skipped)" >&2
        skipped=$((skipped + 1))
      fi
    else
      exit "$rc"
    fi
  done
fi

echo "Summary: changed=$changed unchanged=$unchanged skipped=$skipped"
