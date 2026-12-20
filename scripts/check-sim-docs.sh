#!/usr/bin/env bash
# Check a sim's doc/model.md and doc/implementation-notes.md against the shared spine in
# Baton/doc/sim-docs.md: spine sections, companion links, template leftovers, fleet
# boilerplate, and backticked file references that no longer exist.
#
# Advisory: it checks structure and dangling references, not whether the physics is right.
# Usage: Baton/scripts/check-sim-docs.sh <sim-dir> [<sim-dir> ...]
# Exit status: 0 when every sim is clean, 1 when any warning was printed, 2 on bad usage.
set -euo pipefail

if [ "$#" -eq 0 ]; then
  echo "usage: $0 <sim-dir> [<sim-dir> ...]" >&2
  exit 2
fi

status=0

warn() {
  printf '  WARN %s\n' "$1"
  status=1
}

# Markdown with fenced code blocks removed, so `# comment` lines in shell snippets are not
# mistaken for headings.
prose() {
  awk '/^[[:space:]]*(```|~~~)/ { fence = !fence; next } !fence' "$1"
}

# require_section <file> <label> <heading-regex>: accepted heading variants are listed in
# Baton/doc/sim-docs.md; new docs should use the canonical label.
# Note: use `grep -c` rather than `grep -q` so early-exit does not send SIGPIPE to `prose` under pipefail.
require_section() {
  if ! prose "$1" | grep -ciE "^## ($3)" >/dev/null; then
    warn "$(basename "$1"): missing spine section '## $2'"
  fi
}

# check_order <file> <label>:<regex> ...: spine sections that are present appear in this order.
check_order() {
  local file="$1" prev_line=0 prev_label="" pair label regex line
  shift
  for pair in "$@"; do
    label="${pair%%:*}"
    regex="${pair#*:}"
    line=$(prose "$file" | { grep -niE "^## ($regex)" || true; } | sed -n '1s/:.*//p')
    [ -n "$line" ] || continue
    if [ "$line" -lt "$prev_line" ]; then
      warn "$(basename "$file"): '## $label' should come after '## $prev_label'"
    fi
    prev_line="$line"
    prev_label="$label"
  done
}

# check_refs <file> <repo-root>: backticked root-relative paths (src/…, tests/…, scripts/…,
# doc/…) and bare *.ts / *.mjs file names must exist in this sim, a sibling repo (cross-repo
# mentions such as BackwardAcceleration's `src/…`), or a shared @openlyceum package. Text inside
# Markdown links is skipped: those usually point at another repository.
check_refs() {
  local file="$1" root="$2" ref
  local siblings
  siblings="$(dirname "$root")"
  { sed -E 's/\[[^]]*\]\([^)]*\)//g' "$file" | grep -oE '`[^`]+`' || true; } | tr -d '`' | sort -u |
    while IFS= read -r ref; do
      ref="${ref%%:*}"
      ref="${ref%%#*}"
      case "$ref" in
        *' '* | *'*'* | *'{'* | *'<'* | *'…'* | *'...'* | http* | node_modules/* | dist/*) continue ;;
      esac
      case "$ref" in
        ../*/*)
          # Outside a full workspace (e.g. a CI checkout of one sim) sibling repos are absent.
          [ -d "$siblings/Baseline" ] || continue
          # Pinned Baseline clones may not be fetched locally; their catalog paths still count.
          pinned=0
          case "$ref" in
            ../Baseline/*)
              rest="${ref#../Baseline/}"
              { grep -oE '"path": *"[^"]+"' "$siblings/Baseline/baselines.json" 2>/dev/null || true; } |
                sed -E 's/.*"([^"]+)"$/\1/' | while IFS= read -r p; do
                  case "$rest" in "$p" | "$p"/*) echo yes ;; esac
                done | grep -c yes >/dev/null && pinned=1 || true
              ;;
          esac
          if [ "$pinned" -eq 0 ] && [ ! -e "$root/$ref" ] && [ ! -e "$root/doc/$ref" ]; then
            printf '  WARN %s: `%s` does not exist\n' "$(basename "$file")" "$ref"
          fi
          ;;
        src/* | tests/* | scripts/* | doc/*)
          if [ ! -e "$root/$ref" ] && ! compgen -G "$siblings/*/${ref%/}" >/dev/null; then
            printf '  WARN %s: `%s` does not exist\n' "$(basename "$file")" "$ref"
          fi
          ;;
        *.ts | *.mjs | *.mts)
          case "$ref" in */*) continue ;; esac
          if [ -z "$(find "$root" -path "$root/node_modules" -prune -o -name "$ref" -print -quit)" ] &&
            [ -z "$(find "$root/node_modules/@openlyceum" -name "$ref" -print -quit 2>/dev/null)" ]; then
            printf '  WARN %s: `%s` not found in the repo or a shared @openlyceum package\n' "$(basename "$file")" "$ref"
          fi
          ;;
      esac
    done
}

for sim in "$@"; do
  sim="${sim%/}"
  echo "== $(basename "$sim")"
  model="$sim/doc/model.md"
  impl="$sim/doc/implementation-notes.md"
  for f in "$model" "$impl"; do
    if [ ! -f "$f" ]; then
      warn "$f is missing"
      continue
    fi
    name=$(basename "$f")
    h1=$(prose "$f" | grep -cE '^# ' || true)
    [ "$h1" -eq 1 ] || warn "$name: expected exactly one H1 title, found $h1"
    if grep -qiE 'do not ship|replace this entire file|known template stubs|\(example\)|SceneryStack Template' "$f"; then
      warn "$name: contains template placeholder text"
    fi
    if prose "$f" | grep -qiE '^## (PWA|Multi-screen( simulations| pattern)?|Common components)\b'; then
      warn "$name: template-derived section (PWA / Multi-screen / Common components); keep only sim-specific substance under another heading"
    fi
    if sed 's/[*_`]//g' "$f" | grep -qiE 'node[^a-z0-9]{0,6}26|engines\.node|devEngines'; then
      warn "$name: repeats fleet Node-version boilerplate"
    fi
    refs=$(check_refs "$f" "$sim")
    if [ -n "$refs" ]; then
      printf '%s\n' "$refs"
      status=1
    fi
  done
  if [ -f "$model" ]; then
    grep -q 'implementation-notes.md' "$model" || warn "model.md: no link to implementation-notes.md"
    m_over="Overview|What .* models|Goal"
    m_simp="Simplifications|Limitations|Idealizations|Approximations|Known simplifications|What the model simplifies"
    m_refs="References|Sources|Data and sources|Provenance"
    require_section "$model" "Overview" "$m_over"
    require_section "$model" "Simplifications and assumptions" "$m_simp"
    require_section "$model" "References" "$m_refs"
    check_order "$model" "Overview:$m_over" "Simplifications and assumptions:$m_simp" "References:$m_refs"
  fi
  if [ -f "$impl" ]; then
    grep -q 'model.md' "$impl" || warn "implementation-notes.md: no link to model.md"
    i_arch="Architecture|Layout|Structure|Shape|Source layout|Layers"
    i_dec="Key design decisions|Design decisions|Decisions"
    i_test="Testing|Tests|Tooling (and|&) testing|.*testing$"
    require_section "$impl" "Architecture" "$i_arch"
    require_section "$impl" "Key design decisions" "$i_dec"
    require_section "$impl" "Testing" "$i_test"
    check_order "$impl" "Architecture:$i_arch" "Key design decisions:$i_dec" "Testing:$i_test"
  fi
done

exit "$status"
