#!/usr/bin/env bats
#
# Behavioural tests for scripts/sync-github-settings.sh and scripts/sync-github-metadata.sh:
# - active + public default scope (never leaks private drafts unless requested)
# - permission errors distinguished from disabled settings
# - --apply fails closed when write or recheck fails
# - metadata normalized GET + diff, surgical PATCH (including clearing stale null homepage), and --check mode

setup() {
  load 'helpers/common'
  export STUB_BIN="$BATS_TEST_TMPDIR/bin"
  mkdir -p "$STUB_BIN"
  export GH_CALLS="$BATS_TEST_TMPDIR/gh.calls"
  export GH_STATE="$BATS_TEST_TMPDIR/state.json"
  touch "$GH_CALLS"

  export TEST_CATALOG="$BATS_TEST_TMPDIR/repos.json"
  cat >"$TEST_CATALOG" <<'JSON'
{
  "organization": "TestOrg",
  "pagesBase": "https://testorg.github.io",
  "repos": [
    {
      "name": "ActiveSim",
      "type": "simulation",
      "isSimulation": true,
      "framework": "SceneryStack",
      "subject": "physics",
      "status": "active",
      "description": "Long active description.",
      "shortDescription": "Short active blurb.",
      "physicsTopics": ["Wave Interference", "Optics"],
      "deployedUrl": null
    },
    {
      "name": "SecretDraft",
      "type": "simulation",
      "isSimulation": true,
      "framework": "SceneryStack",
      "subject": "mathematics",
      "status": "draft",
      "private": true,
      "description": "Draft math simulation without shortDescription.",
      "physicsTopics": ["Limits"]
    },
    {
      "name": "SceneryStackTemplate",
      "type": "template",
      "isSimulation": false,
      "status": "template",
      "description": "Template repo.",
      "deployedUrl": null
    }
  ]
}
JSON
}

install_metadata_gh_stub() {
  cat >"$STUB_BIN/gh" <<'GH'
#!/usr/bin/env bash
set -euo pipefail
if [[ "$1" == "auth" && "$2" == "status" ]]; then
  exit 0
fi
if [[ "$1" == "api" ]]; then
  shift
  method="GET"
  if [[ "${1:-}" == "-X" ]]; then
    method="$2"
    shift 2
  fi
  endpoint="$1"
  shift
  body=""
  if [[ "${1:-}" == "--input" ]]; then
    body="$(cat)"
  fi
  printf '%s %s %s\n' "$method" "$endpoint" "$body" >>"$GH_CALLS"
  python3 - "$GH_STATE" "$method" "$endpoint" "$body" "${GH_FAIL_WRITE:-0}" "${GH_IGNORE_WRITE:-0}" <<'PY'
import json, sys
state_path, method, endpoint, body, fail_write, ignore_write = sys.argv[1:7]
state = json.load(open(state_path))
parts = endpoint.split("/")
repo = parts[2]
is_topics = len(parts) > 3 and parts[3] == "topics"
if repo not in state:
    sys.stderr.write("HTTP 404: Not Found\n")
    sys.exit(1)
if method == "GET":
    if is_topics:
        print(json.dumps({"names": state[repo]["topics"]}))
    else:
        print(json.dumps(state[repo]["repo"]))
    sys.exit(0)
if fail_write == "1":
    sys.stderr.write("HTTP 403: Resource not accessible by integration\n")
    sys.exit(1)
payload = json.loads(body) if body else {}
if ignore_write != "1":
    if is_topics:
        state[repo]["topics"] = payload.get("names", [])
    else:
        state[repo]["repo"].update(payload)
    json.dump(state, open(state_path, "w"))
print("{}")
PY
  exit $?
fi
exit 1
GH
  chmod +x "$STUB_BIN/gh"
}

@test "sync-github-metadata default scope excludes private drafts before logging" {
  cat >"$GH_STATE" <<'JSON'
{
  "ActiveSim": {
    "repo": { "description": "Short active blurb.", "homepage": "", "is_template": false },
    "topics": ["optics", "physics", "scenerystack", "simulation", "wave-interference"]
  },
  "SceneryStackTemplate": {
    "repo": { "description": "Template repo.", "homepage": "", "is_template": true },
    "topics": ["physics", "scenerystack", "simulation", "template"]
  }
}
JSON
  install_metadata_gh_stub

  run env PATH="$STUB_BIN:$PATH" REPOS_JSON="$TEST_CATALOG" \
    "$BATON_ROOT/scripts/sync-github-metadata.sh" --check
  assert_success
  assert_output --partial "ok=2 diff=0 errors=0 total=2 mode=check"
  refute_output --partial "SecretDraft"
  ! grep -q "SecretDraft" "$GH_CALLS"
}

@test "sync-github-metadata --check fails on diff and --apply surgically patches and clears stale homepage" {
  cat >"$GH_STATE" <<'JSON'
{
  "ActiveSim": {
    "repo": { "description": "Long active description.", "homepage": "https://stale.example/ActiveSim", "is_template": false },
    "topics": ["physics", "scenerystack", "simulation", "wave-interference", "optics"]
  }
}
JSON
  install_metadata_gh_stub

  # --check detects description + stale homepage diff and exits 1
  run env PATH="$STUB_BIN:$PATH" REPOS_JSON="$TEST_CATALOG" \
    "$BATON_ROOT/scripts/sync-github-metadata.sh" --check --simulation
  assert_failure
  assert_output --partial "ActiveSim: DIFF"
  assert_output --partial "homepage: https://stale.example/ActiveSim -> (none)"

  # --apply PATCHes description + homepage="" and does NOT call PUT /topics since topics match
  : >"$GH_CALLS"
  run env PATH="$STUB_BIN:$PATH" REPOS_JSON="$TEST_CATALOG" \
    "$BATON_ROOT/scripts/sync-github-metadata.sh" --apply --simulation
  assert_success
  assert_output --partial "patched: description, homepage"
  assert_output --partial "now: ok"
  grep -q '^PATCH repos/TestOrg/ActiveSim ' "$GH_CALLS"
  ! grep -q '^PUT repos/TestOrg/ActiveSim/topics ' "$GH_CALLS"
  [ "$(jq -r '.ActiveSim.repo.homepage' "$GH_STATE")" = "" ]
  [ "$(jq -r '.ActiveSim.repo.description' "$GH_STATE")" = "Short active blurb." ]
}

@test "sync-github-metadata --include-drafts falls back to description and --apply fails on write error" {
  cat >"$GH_STATE" <<'JSON'
{
  "ActiveSim": {
    "repo": { "description": "Short active blurb.", "homepage": "", "is_template": false },
    "topics": ["optics", "physics", "scenerystack", "simulation", "wave-interference"]
  },
  "SecretDraft": {
    "repo": { "description": "Wrong blurb", "homepage": "https://testorg.github.io/SecretDraft", "is_template": false },
    "topics": ["limits", "mathematics", "scenerystack", "simulation"]
  }
}
JSON
  install_metadata_gh_stub

  run env PATH="$STUB_BIN:$PATH" REPOS_JSON="$TEST_CATALOG" GH_FAIL_WRITE=1 \
    "$BATON_ROOT/scripts/sync-github-metadata.sh" --apply --simulation --include-drafts
  assert_failure
  assert_output --partial "SecretDraft: DIFF"
  assert_output --partial "FAIL: PATCH repos/TestOrg/SecretDraft"
}

@test "sync-github-settings distinguishes permission errors and exits 1 when --apply fails" {
  cat >"$STUB_BIN/gh" <<'GH'
#!/usr/bin/env bash
set -euo pipefail
if [[ "$1" == "auth" && "$2" == "status" ]]; then
  exit 0
fi
if [[ "$1" == "api" ]]; then
  shift
  method="GET"
  if [[ "${1:-}" == "-X" ]]; then
    method="$2"
    shift 2
  fi
  endpoint="$1"
  printf '%s %s\n' "$method" "$endpoint" >>"$GH_CALLS"
  if [[ "$method" != "GET" ]]; then
    echo "HTTP 403: Must have admin rights to Repository." >&2
    exit 1
  fi
  case "$endpoint" in
    repos/TestOrg/ActiveSim)
      cat <<'JSON'
{
  "private": false,
  "permissions": { "admin": false, "push": false, "pull": true },
  "has_issues": true,
  "has_wiki": false,
  "has_projects": false,
  "has_downloads": true,
  "allow_auto_merge": true,
  "allow_update_branch": true,
  "delete_branch_on_merge": true,
  "web_commit_signoff_required": false,
  "default_branch": "main",
  "allow_squash_merge": true,
  "allow_merge_commit": true,
  "allow_rebase_merge": true,
  "squash_merge_commit_title": "PR_TITLE",
  "squash_merge_commit_message": "PR_BODY",
  "merge_commit_title": "MERGE_MESSAGE",
  "merge_commit_message": "PR_TITLE",
  "has_pages": false,
  "homepage": ""
}
JSON
      exit 0
      ;;
    repos/TestOrg/ActiveSim/vulnerability-alerts|repos/TestOrg/ActiveSim/private-vulnerability-reporting)
      echo "HTTP 403: Must have admin rights to Repository." >&2
      exit 1
      ;;
  esac
fi
exit 1
GH
  chmod +x "$STUB_BIN/gh"

  # Default --simulation scope skips SecretDraft and reports PERMISSION: rather than =off
  run env PATH="$STUB_BIN:$PATH" REPOS_JSON="$TEST_CATALOG" \
    "$BATON_ROOT/scripts/sync-github-settings.sh" --apply --simulation
  assert_failure
  refute_output --partial "SecretDraft"
  assert_output --partial "PERMISSION: vulnerability_alerts unreadable"
  assert_output --partial "PERMISSION: secret_scanning unreadable"
  assert_output --partial "PERMISSION: private_vulnerability_reporting unreadable"
}
