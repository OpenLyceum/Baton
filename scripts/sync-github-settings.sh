#!/usr/bin/env bash
# Check or apply the canonical GitHub repository settings baseline.
# Source of truth: config/github-repo-baseline.json
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib/repos.sh
source "$SCRIPT_DIR/lib/repos.sh"

ORG="${FLEET_ORG:-${OPENPHYSICS_ORG:-$(repos_org)}}"
BASELINE_PATH="$(cd "$SCRIPT_DIR/.." && pwd)/config/github-repo-baseline.json"
MODE="check"
DRY_RUN=0
REPO_NAME=""
# Default: active, public simulations + SceneryStackTemplate
FILTER_SIMULATION=""
INCLUDE_TEMPLATE=1
ALL_CATALOG=0
INCLUDE_DRAFTS=0

usage() {
  cat <<'EOF'
Usage: sync-github-settings.sh [options]

Check or apply GitHub repository settings from config/github-repo-baseline.json
(wiki/projects off, Dependabot alerts + security updates, secret scanning +
push protection, private vulnerability reporting, Pages build_type=workflow).

By default operates on active, public catalog simulations plus SceneryStackTemplate
so hosted runs never log or mutate private drafts unless explicitly asked.

Modes:
  --check            Report drift; exit 1 if any (default)
  --apply            Enable missing baseline settings via the GitHub API; exit 1 on any fetch/write/recheck failure
  --dry-run          With --apply, print actions without calling mutating APIs

Scope:
  --simulation       Simulations only (skip template; active + public unless --include-drafts)
  --include-drafts   Include draft and private simulations in the scope
  --all              Every catalog repo (public + private)
  --repo NAME        A single repository

Requires: gh auth login (repo + admin scope for writes), jq, python3.

Examples:
  scripts/sync-github-settings.sh --check
  scripts/sync-github-settings.sh --apply --repo CrystalLattice
  scripts/sync-github-settings.sh --apply --all
  scripts/sync-github-settings.sh --apply --dry-run --simulation
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --check)
      MODE="check"
      shift
      ;;
    --apply)
      MODE="apply"
      shift
      ;;
    --dry-run)
      DRY_RUN=1
      shift
      ;;
    --simulation)
      FILTER_SIMULATION="true"
      INCLUDE_TEMPLATE=0
      shift
      ;;
    --include-drafts)
      INCLUDE_DRAFTS=1
      shift
      ;;
    --all)
      ALL_CATALOG=1
      INCLUDE_TEMPLATE=0
      shift
      ;;
    --repo)
      REPO_NAME="${2:?Missing value for --repo}"
      INCLUDE_TEMPLATE=0
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage >&2
      exit 2
      ;;
  esac
done

if ! command -v gh >/dev/null 2>&1; then
  echo "gh CLI is required" >&2
  exit 1
fi
if ! command -v python3 >/dev/null 2>&1; then
  echo "python3 is required" >&2
  exit 1
fi
if [[ ! -f "$BASELINE_PATH" ]]; then
  echo "Baseline not found: $BASELINE_PATH" >&2
  exit 1
fi

repos_require_jq

if ! gh auth status >/dev/null 2>&1; then
  echo "gh is not authenticated; run: gh auth login" >&2
  exit 1
fi

repos_reset_filters
if [[ -n "$REPO_NAME" ]]; then
  FILTER_NAME="$REPO_NAME"
elif [[ "$ALL_CATALOG" -eq 0 ]]; then
  FILTER_SIMULATION="true"
  if [[ "$INCLUDE_DRAFTS" -eq 0 ]]; then
    FILTER_STATUS="active"
    FILTER_PUBLIC="true"
  fi
fi

repos_json="$(repos_list_json)"
repos_reset_filters

names="$(jq -r '.[].name' <<<"$repos_json")"
if [[ "$INCLUDE_TEMPLATE" -eq 1 ]]; then
  tpl_ok="$(jq -r --argjson drafts "$INCLUDE_DRAFTS" '
    first(.repos[] | select(.name == "SceneryStackTemplate" and ($drafts == 1 or (.private // false) == false)) | .name) // empty
  ' "$(repos_catalog_path)")"
  if [[ -n "$tpl_ok" ]] && ! grep -qx 'SceneryStackTemplate' <<<"$names"; then
    names="${names}"$'\n'"SceneryStackTemplate"
  fi
fi

# Deduplicate while preserving order
names="$(printf '%s\n' "$names" | awk 'NF && !seen[$0]++')"

export ORG BASELINE_PATH MODE DRY_RUN
export NAMES_FILE
NAMES_FILE="$(mktemp)"
printf '%s\n' "$names" >"$NAMES_FILE"
trap 'rm -f "$NAMES_FILE"' EXIT

python3 <<'PY'
import json, os, subprocess, sys

ORG = os.environ["ORG"]
BASELINE = json.load(open(os.environ["BASELINE_PATH"]))
MODE = os.environ["MODE"]
DRY_RUN = os.environ.get("DRY_RUN", "0") == "1"
names = [n.strip() for n in open(os.environ["NAMES_FILE"]) if n.strip()]

repo_want = BASELINE["repository"]
sec_want = BASELINE["security"]
pages_want = (BASELINE.get("pages") or {}).get("build_type")

REPO_KEYS = [
    "has_issues", "has_wiki", "has_projects", "has_downloads",
    "allow_auto_merge", "allow_update_branch", "delete_branch_on_merge",
    "web_commit_signoff_required", "default_branch",
    "allow_squash_merge", "allow_merge_commit", "allow_rebase_merge",
    "squash_merge_commit_title", "squash_merge_commit_message",
    "merge_commit_title", "merge_commit_message",
]

SEC_STATUS_KEYS = [
    "dependabot_security_updates",
    "secret_scanning",
    "secret_scanning_push_protection",
    "secret_scanning_non_provider_patterns",
    "secret_scanning_validity_checks",
]


def gh_api(method, path, body=None, check=False):
    cmd = ["gh", "api", "-X", method, path]
    if body is not None:
        cmd += ["--input", "-"]
        p = subprocess.run(cmd, input=json.dumps(body), capture_output=True, text=True)
    else:
        p = subprocess.run(cmd, capture_output=True, text=True)
    if check and p.returncode != 0:
        raise RuntimeError(p.stderr.strip() or p.stdout.strip() or f"gh api failed: {path}")
    return p.returncode, (p.stdout or "").strip(), (p.stderr or "").strip()


def is_permission_error(err, out="", has_admin=True):
    combined = f"{err} {out}".lower()
    if any(
        marker in combined
        for marker in (
            "http 403",
            "must have admin rights",
            "resource not accessible",
            "admin access",
            "insufficient",
            "forbidden",
        )
    ):
        return True
    if not has_admin and "http 404" in combined:
        return True
    return False


def st(sec, key):
    return (sec.get(key) or {}).get("status", "?")


def evaluate(name):
    """Return (issues, private, wants_pages), fetch_ok for one repo. Empty issues == compliant."""
    code, out, err = gh_api("GET", f"repos/{ORG}/{name}")
    if code != 0:
        msg = (err or out)[:120]
        if is_permission_error(err, out, has_admin=True):
            return ([f"PERMISSION: repo fetch denied ({msg})"], False, False), False
        return ([f"fetch failed ({msg})"], False, False), False

    data = json.loads(out)
    private = bool(data.get("private"))
    perms = data.get("permissions")
    # Only treat has_admin as False when permissions object is present and admin is explicitly falsey.
    has_admin = True if not isinstance(perms, dict) else bool(perms.get("admin"))
    sec = data.get("security_and_analysis") or {}
    homepage = data.get("homepage") or ""
    wants_pages = bool(data.get("has_pages")) or "github.io" in homepage
    issues = []

    for k in REPO_KEYS:
        if k not in repo_want:
            continue
        actual = data.get(k)
        expected = repo_want[k]
        if actual != expected:
            issues.append(f"{k}={actual!r} (want {expected!r})")

    # Vulnerability alerts: GET returns 204 when enabled, 404 when disabled (or when lacking admin rights)
    vuln_code, vuln_out, vuln_err = gh_api("GET", f"repos/{ORG}/{name}/vulnerability-alerts")
    vuln_on = vuln_code == 0
    if sec_want.get("vulnerability_alerts") and not vuln_on:
        if is_permission_error(vuln_err, vuln_out, has_admin=has_admin):
            issues.append(f"PERMISSION: vulnerability_alerts unreadable ({(vuln_err or vuln_out)[:80]})")
        else:
            issues.append("vulnerability_alerts=off")

    if not private:
        for k in SEC_STATUS_KEYS:
            if k not in sec_want:
                continue
            actual = st(sec, k)
            expected = sec_want[k]
            if actual != expected:
                if actual == "?" and not has_admin:
                    issues.append(f"PERMISSION: {k} unreadable (security_and_analysis requires admin/security scope)")
                else:
                    issues.append(f"{k}={actual} (want {expected})")

        if sec_want.get("private_vulnerability_reporting"):
            pvr_code, pvr_out, pvr_err = gh_api("GET", f"repos/{ORG}/{name}/private-vulnerability-reporting")
            if pvr_code != 0 and is_permission_error(pvr_err, pvr_out, has_admin=has_admin):
                issues.append(f"PERMISSION: private_vulnerability_reporting unreadable ({(pvr_err or pvr_out)[:80]})")
            else:
                pvr_on = False
                if pvr_code == 0:
                    try:
                        pvr_on = bool(json.loads(pvr_out).get("enabled"))
                    except Exception:
                        pvr_on = False
                if not pvr_on:
                    issues.append("private_vulnerability_reporting=off")

        # Pages: only require workflow when the repo already has Pages or a homepage Pages URL
        if wants_pages and pages_want:
            p_code, p_out, p_err = gh_api("GET", f"repos/{ORG}/{name}/pages")
            if p_code != 0:
                if "http 403" in f"{p_err} {p_out}".lower() or "resource not accessible" in f"{p_err} {p_out}".lower():
                    issues.append(f"PERMISSION: pages unreadable ({(p_err or p_out)[:80]})")
                else:
                    issues.append("pages=missing (want build_type=workflow)")
            else:
                build = json.loads(p_out).get("build_type")
                if build != pages_want:
                    issues.append(f"pages.build_type={build!r} (want {pages_want!r})")
    else:
        # Private: secret scanning / PVR often unavailable without Advanced Security.
        dep = st(sec, "dependabot_security_updates")
        if dep == "?" and not has_admin:
            issues.append("PERMISSION: dependabot_security_updates unreadable (admin scope required)")
        elif dep not in ("enabled", "?"):
            issues.append(f"dependabot_security_updates={dep} (want enabled)")

    return (issues, private, wants_pages), True


def apply_baseline(name, private, wants_pages):
    """Enable every baseline setting the GitHub API exposes for this repo. Returns error count."""
    errors = 0
    patch = {k: repo_want[k] for k in REPO_KEYS if k in repo_want}
    if not private:
        patch["security_and_analysis"] = {
            "dependabot_security_updates": {"status": sec_want["dependabot_security_updates"]},
            "secret_scanning": {"status": sec_want["secret_scanning"]},
            "secret_scanning_push_protection": {"status": sec_want["secret_scanning_push_protection"]},
        }
    code, out, err = gh_api("PATCH", f"repos/{ORG}/{name}", patch)
    if code != 0:
        errors += 1
    print(f"  patch: {'ok' if code == 0 else 'FAIL: ' + (err or out)[:120]}")

    if sec_want.get("vulnerability_alerts"):
        code, out, err = gh_api("PUT", f"repos/{ORG}/{name}/vulnerability-alerts")
        if code != 0:
            errors += 1
        print(f"  vulnerability-alerts: {'ok' if code == 0 else 'FAIL: ' + (err or out)[:80]}")

    code, out, err = gh_api("PUT", f"repos/{ORG}/{name}/automated-security-fixes")
    if code != 0:
        errors += 1
    print(f"  automated-security-fixes: {'ok' if code == 0 else 'FAIL: ' + (err or out)[:80]}")

    if not private and sec_want.get("private_vulnerability_reporting"):
        code, out, err = gh_api("PUT", f"repos/{ORG}/{name}/private-vulnerability-reporting")
        if code != 0:
            errors += 1
        print(f"  private-vulnerability-reporting: {'ok' if code == 0 else 'FAIL: ' + (err or out)[:80]}")

    if not private and wants_pages and pages_want:
        p_code, _, _ = gh_api("GET", f"repos/{ORG}/{name}/pages")
        if p_code != 0:
            code, out, err = gh_api("POST", f"repos/{ORG}/{name}/pages", {"build_type": pages_want})
            if code != 0:
                errors += 1
            print(f"  pages create: {'ok' if code == 0 else 'FAIL: ' + (err or out)[:80]}")
        else:
            code, out, err = gh_api("PUT", f"repos/{ORG}/{name}/pages", {"build_type": pages_want})
            if code != 0:
                errors += 1
            print(f"  pages update: {'ok' if code == 0 else 'FAIL: ' + (err or out)[:80]}")
    return errors


drift_count = 0
ok_count = 0
applied_count = 0
error_count = 0

for name in names:
    (issues, private, wants_pages), fetch_ok = evaluate(name)
    if not fetch_ok:
        error_count += 1

    if not issues:
        print(f"{name}: ok")
        ok_count += 1
        continue

    drift_count += 1
    print(f"{name}: DRIFT")
    for item in issues:
        print(f"  - {item}")

    if MODE != "apply":
        continue

    if DRY_RUN:
        print("  dry-run: would apply baseline")
        continue

    if not fetch_ok:
        print("  skipped: cannot apply — repo fetch failed")
        continue

    write_errors = apply_baseline(name, private, wants_pages)
    error_count += write_errors
    applied_count += 1

    # Re-evaluate so the summary and exit status reflect post-apply state.
    (after, _, _), after_fetch_ok = evaluate(name)
    if not after_fetch_ok:
        error_count += 1
    if after or not after_fetch_ok:
        print("  still drifting after apply:")
        for item in after:
            print(f"  - {item}")
    else:
        print("  now: ok")
        ok_count += 1
        drift_count -= 1

print()
if MODE == "apply" and not DRY_RUN:
    print(
        f"ok={ok_count} drift={drift_count} errors={error_count} applied={applied_count} total={len(names)} mode={MODE}"
    )
    if drift_count or error_count:
        sys.exit(1)
else:
    print(f"ok={ok_count} drift={drift_count} errors={error_count} total={len(names)} mode={MODE}")
    if MODE == "check" and (drift_count or error_count):
        sys.exit(1)
    if DRY_RUN and error_count:
        sys.exit(1)
PY
