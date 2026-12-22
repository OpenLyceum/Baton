#!/usr/bin/env bash
# Sync canonical Dependabot configs from Baton/config/ to the fleet repositories.
#
# Targets are read from structure/repos.json (not a hardcoded list):
#   - Baton itself          → config/dependabot-npm.yml (Baton ships a package.json with devDeps)
#   - .github (org profile) → config/dependabot-actions.yml (actions-only; no package.json)
#   - SceneryStackTemplate, Almanach → config/dependabot-npm.yml
#   - simulations           → config/dependabot-npm-sim.yml, which leaves template-owned packages
#                             to the template, or config/dependabot-npm-private.yml (the same,
#                             monthly and grouped) for repos marked "private": true
#
# Writes sibling checkouts under FLEET_WORKSPACE; skips repos that are not
# present locally (clone with clone-fleet.sh first). Commit/push is left to you
# or to fleet-exec.sh.
#
#   scripts/sync-dependabot.sh --dry-run     # show targets only
#   scripts/sync-dependabot.sh               # copy templates
#   scripts/sync-dependabot.sh DopplerEffect # limit to named repo(s)
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
CONFIG_DIR="$REPO_ROOT/config"
CATALOG="${FLEET_CATALOG:-${OPENPHYSICS_CATALOG:-$REPO_ROOT/structure/repos.json}}"
WORKSPACE="${FLEET_WORKSPACE:-${OPENPHYSICS_WORKSPACE:-$(cd "$REPO_ROOT/.." && pwd)}}"

command -v jq >/dev/null || { echo "jq is required" >&2; exit 1; }
[ -f "$CATALOG" ] || { echo "missing catalog: $CATALOG" >&2; exit 1; }

DRY_RUN=0
FILTER=()
for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=1 ;;
    -*) echo "unknown option: $arg" >&2; exit 1 ;;
    *) FILTER+=("$arg") ;;
  esac
done

wants() {
  [ "${#FILTER[@]}" -eq 0 ] && return 0
  local name="$1"
  for f in "${FILTER[@]}"; do [ "$f" = "$name" ] && return 0; done
  return 1
}

# Like wants(), but for Baton's own file and the .github org profile. When a
# caller names specific repos, a scoped run must never silently dirty Baton or
# .github as a side effect — only touch them when they are explicitly named or
# no filter was given (the whole-fleet case).
self_wants() {
  [ "${#FILTER[@]}" -eq 0 ] && return 0
  local self="$1"
  for f in "${FILTER[@]}"; do [ "$f" = "$self" ] && return 0; done
  return 1
}

# True when <dir>/AGENTS.md approves a deviation for <path>: a bullet under
# "## Compliance carve-outs" that starts with `path`, or a "**Template drift"
# bullet naming it. Same rule as check-template-drift.mjs, so a sim that keeps
# its own Dependabot config (e.g. a monthly one on a private repo) isn't clobbered.
has_carve_out() {
  local agents="$1/AGENTS.md" path="$2"
  [ -f "$agents" ] || return 1
  awk -v tok="\`$path\`" '
    /^## Compliance carve-outs?[[:space:]]*$/ { inside = 1; next }
    /^## / { inside = 0 }
    inside && /^[[:space:]]*[-*] +/ {
      line = $0
      sub(/^[[:space:]]*[-*] +/, "", line)
      if (index(line, tok) == 1) found = 1
      if (line ~ /^\*\*[Tt]emplate drift/ && index(line, tok)) found = 1
    }
    END { exit !found }
  ' "$agents"
}

# True when the catalog marks <repo> "private": true (it then takes the monthly variant).
is_private() {
  jq -e --arg name "$1" '.repos[] | select(.name == $name and .private == true)' "$CATALOG" >/dev/null
}

is_simulation() {
  jq -e --arg name "$1" '.repos[] | select(.name == $name and .isSimulation == true)' "$CATALOG" >/dev/null
}

sync_file() {
  local template="$1"
  local target="$2"
  if [ "$DRY_RUN" -eq 1 ]; then
    echo "WOULD sync $template → $target"
    return 0
  fi
  mkdir -p "$(dirname "$target")"
  cp "$template" "$target"
  echo "Synced $target"
}

# npm repos: SceneryStack fleet + Almanach (see header comment).
mapfile -t NPM_REPOS < <(
  jq -r '
    .repos[]
    | select(
        .name != "Baton" and .name != ".github" and
        (.framework == "SceneryStack" or .name == "Almanach")
      )
    | .name
  ' "$CATALOG" | sort
)

# No pip-template targets in the catalog today (config/dependabot-pip.yml kept for future use).
PIP_REPOS=()

echo "Syncing Dependabot configs from $CONFIG_DIR"
echo "Catalog: $CATALOG"
echo "Workspace: $WORKSPACE"
[ "$DRY_RUN" -eq 1 ] && echo "(dry-run — no files written)"

# Baton itself ships a package.json with devDeps → npm config. Gated so a
# scoped run (specific repos named) doesn't dirty Baton's working tree.
self_wants "Baton" && sync_file "$CONFIG_DIR/dependabot-npm.yml" "$REPO_ROOT/.github/dependabot.yml"

# The .github org-profile repo is actions-only (no package.json).
self_wants ".github" && sync_file "$CONFIG_DIR/dependabot-actions.yml" "$WORKSPACE/.github/.github/dependabot.yml"

npm_synced=0
npm_skipped=0
for repo in "${NPM_REPOS[@]}"; do
  wants "$repo" || continue
  dir="$WORKSPACE/$repo"
  if [ ! -d "$dir" ]; then
    echo "SKIP $repo (not checked out at $dir)"
    npm_skipped=$((npm_skipped + 1))
    continue
  fi
  if has_carve_out "$dir" ".github/dependabot.yml"; then
    echo "SKIP $repo (AGENTS.md carve-out for .github/dependabot.yml)"
    npm_skipped=$((npm_skipped + 1))
    continue
  fi
  if is_private "$repo"; then
    sync_file "$CONFIG_DIR/dependabot-npm-private.yml" "$dir/.github/dependabot.yml"
  elif is_simulation "$repo"; then
    sync_file "$CONFIG_DIR/dependabot-npm-sim.yml" "$dir/.github/dependabot.yml"
  else
    sync_file "$CONFIG_DIR/dependabot-npm.yml" "$dir/.github/dependabot.yml"
  fi
  npm_synced=$((npm_synced + 1))
done

pip_synced=0
pip_skipped=0
for repo in "${PIP_REPOS[@]}"; do
  wants "$repo" || continue
  dir="$WORKSPACE/$repo"
  if [ ! -d "$dir" ]; then
    echo "SKIP $repo (not checked out at $dir)"
    pip_skipped=$((pip_skipped + 1))
    continue
  fi
  sync_file "$CONFIG_DIR/dependabot-pip.yml" "$dir/.github/dependabot.yml"
  pip_synced=$((pip_synced + 1))
done

echo "Dependabot sync complete: npm $npm_synced synced ($npm_skipped skipped), pip $pip_synced synced ($pip_skipped skipped)."
