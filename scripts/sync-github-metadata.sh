#!/usr/bin/env bash
# Check or sync GitHub repository description, homepage, topics, and template
# flag from structure/repos.json using normalized GET + diff.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib/repos.sh
source "$SCRIPT_DIR/lib/repos.sh"

ORG="${FLEET_ORG:-${OPENPHYSICS_ORG:-$(repos_org)}}"
MODE="apply"
REPO_NAME=""
ALL_CATALOG=0
INCLUDE_DRAFTS=0

usage() {
  cat <<'EOF'
Usage: sync-github-metadata.sh [options]

Check or sync GitHub repo description, website URL, topics, and template flag
against structure/repos.json. Fetches live GitHub state first and reports or
writes ONLY fields that actually differ.

By default operates on active, public catalog repositories (plus SceneryStackTemplate
unless --simulation is given) so hosted runs never log or mutate private drafts.

Modes:
  --apply            Mutate only differing fields and re-verify (default)
  --check            Read-only: report diffs and exit 1 if any exist
  --dry-run          Read-only: print planned field updates without mutating (exits 1 only on API error)

Scope:
  --simulation       Only simulation repositories (active + public unless --include-drafts)
  --include-drafts   Include draft and private repositories
  --all              Every catalog repository (public + private)
  --repo NAME        Check or sync a single repository
  -h, --help         Show this help

Description:
  Prefer shortDescription when set; otherwise fall back to description (e.g. drafts).
  GitHub caps descriptions at 350 characters (truncated at word boundary with warning).

Homepage:
  Derived githubHomepage ("" when null/absent); PATCHes {"homepage": ""} to clear stale URLs.

Topics (simulations + template only):
  - Simulations: physics (mathematics for Mathematics), scenerystack, simulation + kebab-case physicsTopics
    + optional githubTopics extras
  - Template:    physics, scenerystack, simulation, template
  Non-sim / non-template repos leave topics untouched. GitHub caps topics at 20.

Requires: gh auth login (repo scope for writes), jq, python3.
EOF
}

repos_reset_filters
while [[ $# -gt 0 ]]; do
  case "$1" in
    --apply)
      MODE="apply"
      shift
      ;;
    --check)
      MODE="check"
      shift
      ;;
    --dry-run)
      MODE="dry-run"
      shift
      ;;
    --simulation)
      FILTER_SIMULATION="true"
      shift
      ;;
    --include-drafts)
      INCLUDE_DRAFTS=1
      shift
      ;;
    --all)
      ALL_CATALOG=1
      shift
      ;;
    --repo)
      REPO_NAME="${2:?Missing value for --repo}"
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

for tool in gh jq python3; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "$tool is required" >&2
    exit 1
  fi
done

if ! gh auth status >/dev/null 2>&1; then
  echo "gh is not authenticated; run: gh auth login" >&2
  exit 1
fi

if [[ -n "$REPO_NAME" ]]; then
  FILTER_NAME="$REPO_NAME"
fi

raw_repos_json="$(repos_list_json)"
repos_reset_filters

# Restrict default scope before logging anything: active + public (plus public template)
# unless --repo, --all, or --include-drafts was passed.
if [[ -z "$REPO_NAME" && "$ALL_CATALOG" -eq 0 && "$INCLUDE_DRAFTS" -eq 0 ]]; then
  repos_json="$(jq -c '[.[] | select(((.status // "active") == "active" or .type == "template") and (.private // false) == false)]' <<<"$raw_repos_json")"
else
  repos_json="$raw_repos_json"
fi

REPOS_TMP="$(mktemp)"
printf '%s\n' "$repos_json" >"$REPOS_TMP"
trap 'rm -f "$REPOS_TMP"' EXIT

export ORG MODE REPOS_TMP

python3 <<'PY'
import json, os, re, subprocess, sys

ORG = os.environ["ORG"]
MODE = os.environ["MODE"]
repos = json.load(open(os.environ["REPOS_TMP"], encoding="utf-8"))


def gh_api(method, path, body=None):
    cmd = ["gh", "api", "-X", method, path]
    if body is not None:
        cmd += ["--input", "-"]
        p = subprocess.run(cmd, input=json.dumps(body), capture_output=True, text=True)
    else:
        p = subprocess.run(cmd, capture_output=True, text=True)
    return p.returncode, (p.stdout or "").strip(), (p.stderr or "").strip()


def slugify_topic(raw):
    s = raw.lower().replace("'", "")
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s[:50]


def desired_topics_for(repo):
    rtype = repo.get("type") or ""
    if rtype == "template":
        return ["physics", "scenerystack", "simulation", "template"]
    if repo.get("isSimulation") is True:
        subject_topic = "mathematics" if repo.get("subject") == "mathematics" else "physics"
        items = [subject_topic, "scenerystack", "simulation"]
        for t in repo.get("physicsTopics") or []:
            slug = slugify_topic(str(t))
            if slug:
                items.append(slug)
        for t in repo.get("githubTopics") or []:
            t_clean = str(t).strip().lower()
            if t_clean:
                items.append(t_clean)
        deduped = []
        seen = set()
        for item in items:
            if item not in seen:
                seen.add(item)
                deduped.append(item)
        return deduped[:20]
    return None


def desired_description_for(repo, warn=False):
    short = (repo.get("shortDescription") or "").strip()
    desc = short if short else (repo.get("description") or "").strip()
    if len(desc) > 350:
        truncated = desc[:347]
        if " " in truncated:
            truncated = truncated.rsplit(" ", 1)[0]
        truncated = f"{truncated}..."
        if warn:
            sys.stderr.write(
                f"  warning: {repo.get('name')}: description is {len(desc)} chars; truncating to {len(truncated)} for GitHub\n"
            )
        desc = truncated
    return desc


def norm_homepage(url):
    return (url or "").strip().rstrip("/")


def fetch_state(name, need_topics):
    code, out, err = gh_api("GET", f"repos/{ORG}/{name}")
    if code != 0:
        return None, f"GET repos/{ORG}/{name} failed: {(err or out)[:120]}"
    data = json.loads(out)
    live_topics = None
    if need_topics:
        t_code, t_out, t_err = gh_api("GET", f"repos/{ORG}/{name}/topics")
        if t_code != 0:
            return None, f"GET repos/{ORG}/{name}/topics failed: {(t_err or t_out)[:120]}"
        live_topics = [str(x).strip().lower() for x in (json.loads(t_out).get("names") or [])]
    return {
        "description": (data.get("description") or "").strip(),
        "homepage": norm_homepage(data.get("homepage")),
        "is_template": bool(data.get("is_template")),
        "topics": live_topics,
    }, None


def compute_diff(repo, state, warn_truncation=False):
    want_desc = desired_description_for(repo, warn=warn_truncation)
    want_home = norm_homepage(repo.get("githubHomepage"))
    want_tpl = (repo.get("type") or "") == "template"
    want_topics = desired_topics_for(repo)

    patch = {}
    reasons = []
    if state["description"] != want_desc:
        patch["description"] = want_desc
        reasons.append(f"description: {state['description'][:60]!r} -> {want_desc[:60]!r}")
    if state["homepage"] != want_home:
        # Explicit empty string clears a stale non-empty homepage via PATCH /repos/{owner}/{repo}.
        patch["homepage"] = want_home
        reasons.append(f"homepage: {state['homepage'] or '(none)'} -> {want_home or '(none)'}")
    if want_tpl and not state["is_template"]:
        patch["is_template"] = True
        reasons.append("is_template: False -> True")

    topics_update = None
    if want_topics is not None:
        live_set = sorted(set(state["topics"] or []))
        want_set = sorted(set(want_topics))
        if live_set != want_set:
            topics_update = want_topics
            missing = sorted(set(want_set) - set(live_set))
            extra = sorted(set(live_set) - set(want_set))
            parts = []
            if missing:
                parts.append(f"+{','.join(missing)}")
            if extra:
                parts.append(f"-{','.join(extra)}")
            reasons.append(f"topics: {' '.join(parts)}")

    return patch, topics_update, reasons


ok_count = 0
diff_count = 0
applied_count = 0
error_count = 0

for repo in repos:
    name = repo["name"]
    need_topics = desired_topics_for(repo) is not None
    state, err = fetch_state(name, need_topics)
    if err is not None:
        print(f"{name}: ERROR — {err}")
        error_count += 1
        continue

    patch, topics_update, reasons = compute_diff(repo, state, warn_truncation=True)
    if not reasons:
        ok_count += 1
        continue

    diff_count += 1
    print(f"{name}: DIFF")
    for r in reasons:
        print(f"  - {r}")

    if MODE == "check":
        continue

    if MODE == "dry-run":
        if patch:
            print(f"  dry-run: would PATCH repos/{ORG}/{name} ({', '.join(patch.keys())})")
        if topics_update is not None:
            print(f"  dry-run: would PUT repos/{ORG}/{name}/topics ({len(topics_update)} topics)")
        continue

    # MODE == "apply": write only changed surfaces, then re-verify.
    repo_err = 0
    if patch:
        code, out, err_msg = gh_api("PATCH", f"repos/{ORG}/{name}", patch)
        if code != 0:
            repo_err += 1
            print(f"  FAIL: PATCH repos/{ORG}/{name}: {(err_msg or out)[:120]}")
        else:
            print(f"  patched: {', '.join(patch.keys())}")
    if topics_update is not None:
        code, out, err_msg = gh_api("PUT", f"repos/{ORG}/{name}/topics", {"names": topics_update})
        if code != 0:
            repo_err += 1
            print(f"  FAIL: PUT repos/{ORG}/{name}/topics: {(err_msg or out)[:120]}")
        else:
            print(f"  topics updated ({len(topics_update)})")

    error_count += repo_err
    applied_count += 1

    after_state, after_err = fetch_state(name, need_topics)
    if after_err is not None:
        error_count += 1
        print(f"  FAIL: recheck error — {after_err}")
        continue
    _, _, after_reasons = compute_diff(repo, after_state, warn_truncation=False)
    if after_reasons or repo_err:
        print("  still differing after apply:")
        for r in after_reasons:
            print(f"  - {r}")
    else:
        print("  now: ok")
        ok_count += 1
        diff_count -= 1

print(
    f"ok={ok_count} diff={diff_count} errors={error_count}"
    + (f" applied={applied_count}" if MODE == "apply" else "")
    + f" total={len(repos)} mode={MODE}"
)

if MODE == "check" and (diff_count or error_count):
    sys.exit(1)
if MODE == "dry-run" and error_count:
    sys.exit(1)
if MODE == "apply" and (diff_count or error_count):
    sys.exit(1)
PY
