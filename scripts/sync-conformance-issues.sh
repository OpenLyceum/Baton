#!/usr/bin/env bash
# sync-conformance-issues.sh — reconcile fleet-conformance issues in Baton with the
# desired state conformance-report.mjs wrote (PLAN.md §5.2, doc/conformance.md).
#
#   one open issue per failing active sim, titled "conformance: <Sim>", label fleet-conformance;
#   closed automatically once compliance and fleet health are both green;
#   one rolling summary issue, label fleet-conformance-summary, edited in place each week.
#
# Usage: scripts/sync-conformance-issues.sh [--apply] [--repo <owner/name>] <report-dir>
#   <report-dir> holds issues.json and summary.md. Without --apply it prints the plan only.
#   Needs gh with issues: write on the target repo when applying.
set -euo pipefail

APPLY=0
REPO="${GITHUB_REPOSITORY:-OpenLyceum/Baton}"
DIR=""
while [ $# -gt 0 ]; do
  case "$1" in
    --apply) APPLY=1 ;;
    --repo) REPO="${2:?--repo needs a value}"; shift ;;
    -h|--help) sed -n '2,12p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    -*) echo "unknown option $1" >&2; exit 2 ;;
    *) DIR="$1" ;;
  esac
  shift
done
[ -n "$DIR" ] && [ -f "$DIR/issues.json" ] && [ -f "$DIR/summary.md" ] || {
  echo "usage: $0 [--apply] [--repo <owner/name>] <report-dir with issues.json and summary.md>" >&2
  exit 2
}

LABEL="fleet-conformance"
SUMMARY_LABEL="fleet-conformance-summary"
SUMMARY_TITLE="Fleet conformance summary"

act() {
  if [ "$APPLY" -eq 1 ]; then
    "$@"
  else
    printf 'dry-run:'
    printf ' %q' "$@"
    printf '\n'
  fi
}

if [ "$APPLY" -eq 1 ]; then
  gh label create "$LABEL" --repo "$REPO" --color B60205 --description "Fleet conformance failure for one sim" --force >/dev/null
  gh label create "$SUMMARY_LABEL" --repo "$REPO" --color 0E8A16 --description "Rolling weekly fleet conformance summary" --force >/dev/null
fi

open_issues="$(gh issue list --repo "$REPO" --label "$LABEL" --state open --limit 500 --json number,title 2>/dev/null || echo '[]')"
body_file="$(mktemp)"
trap 'rm -f "$body_file"' EXIT

opened=0 updated=0 closed=0
while IFS=$'\t' read -r sim action title; do
  number="$(jq -r --arg t "$title" '[.[] | select(.title == $t)][0].number // empty' <<<"$open_issues")"
  case "$action" in
    open)
      jq -r --arg s "$sim" '.[] | select(.sim == $s) | .body' "$DIR/issues.json" >"$body_file"
      if [ -n "$number" ]; then
        act gh issue edit "$number" --repo "$REPO" --body-file "$body_file"
        updated=$((updated + 1))
      else
        act gh issue create --repo "$REPO" --title "$title" --label "$LABEL" --body-file "$body_file"
        opened=$((opened + 1))
      fi
      ;;
    close)
      if [ -n "$number" ]; then
        act gh issue close "$number" --repo "$REPO" --comment "Compliance and fleet health are both green; closing automatically."
        closed=$((closed + 1))
      fi
      ;;
  esac
done < <(jq -r '.[] | [.sim, .action, .title] | @tsv' "$DIR/issues.json")

summary="$(gh issue list --repo "$REPO" --label "$SUMMARY_LABEL" --state open --limit 20 --json number,title 2>/dev/null \
  | jq -r --arg t "$SUMMARY_TITLE" '[.[] | select(.title == $t)][0].number // empty' || true)"
if [ -n "$summary" ]; then
  act gh issue edit "$summary" --repo "$REPO" --body-file "$DIR/summary.md"
else
  act gh issue create --repo "$REPO" --title "$SUMMARY_TITLE" --label "$SUMMARY_LABEL" --body-file "$DIR/summary.md"
fi

echo "conformance issues: opened=$opened updated=$updated closed=$closed mode=$([ "$APPLY" -eq 1 ] && echo apply || echo dry-run)"
