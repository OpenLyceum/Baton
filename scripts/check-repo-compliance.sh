#!/usr/bin/env bash
# Compliance checks for the fleet's SceneryStack simulation repositories.
set -euo pipefail

# Resolve before the cd below: BASH_SOURCE may be a relative path, and it stops
# resolving once the working directory moves into the repo under test.
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Read the org identity and the canonical Claude plugin id from Baton before the
# cd below moves us out of this repo. Everything asserted further down is built
# from these, so renaming the organization or the marketplace is a catalog/config
# edit, never an edit to this script.
BATON_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
CATALOG="${FLEET_CATALOG:-${OPENPHYSICS_CATALOG:-$BATON_ROOT/structure/repos.json}}"
CLAUDE_SETTINGS="$BATON_ROOT/config/claude-settings.json"

ORG="${FLEET_ORG:-${OPENPHYSICS_ORG:-$(jq -r '.organization' "$CATALOG")}}"
ORG_CONFIG_REPO="$ORG/.github"
PLUGIN_ID="$(jq -r '.enabledPlugins | keys[0]' "$CLAUDE_SETTINGS")"

# Optional flags before the repo path:
#   --local / --tree-only   Skip live GitHub security API checks (create-time / offline)
#   --json                  Human log to stderr; one JSON document with stable finding IDs to stdout
# COMPLIANCE_LOCAL=1 is equivalent for older callers.
LOCAL_TREE_ONLY=0
if [[ "${COMPLIANCE_LOCAL:-0}" == "1" ]]; then
  LOCAL_TREE_ONLY=1
fi
JSON_OUT=0
REPO_ARG=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --local | --tree-only)
      LOCAL_TREE_ONLY=1
      shift
      ;;
    --json)
      JSON_OUT=1
      shift
      ;;
    -h | --help)
      cat <<'EOF'
Usage: check-repo-compliance.sh [--local|--tree-only] [--json] <repo-dir>

  --local / --tree-only  Skip live GitHub security setting probes (tree-only audit).
  --json                 Print the human log to stderr and a JSON report to stdout:
                         { sim, source: "compliance", result, findings: [{ id, probe, level, detail }] }
EOF
      exit 0
      ;;
    --)
      shift
      break
      ;;
    -*)
      echo "Unknown option: $1" >&2
      exit 2
      ;;
    *)
      REPO_ARG="$1"
      shift
      break
      ;;
  esac
done
if [[ -z "$REPO_ARG" ]]; then
  echo "Repository directory required" >&2
  exit 2
fi

FINDINGS_FILE="$(mktemp)"
trap 'rm -f "$FINDINGS_FILE"' EXIT
PROBE="repo"
if [[ "$JSON_OUT" -eq 1 ]]; then
  exec 3>&1 1>&2
fi

# emit_json <sim> <result>: the JSON report on fd 3. The token rule matches
# scripts/lib/findings.mjs (digits fold to "n", slug, 96 chars with a sha1 suffix).
emit_json() {
  [[ "$JSON_OUT" -eq 1 ]] || return 0
  python3 - "$1" "$2" "$FINDINGS_FILE" >&3 <<'PY'
import hashlib, json, re, sys
sim, result, path = sys.argv[1:4]
def token(text):
    slug = re.sub(r"^-+|-+$", "", re.sub(r"[^a-z0-9]+", "-", re.sub(r"[0-9]+", "n", text.lower())))
    if len(slug) <= 96:
        return slug or "none"
    digest = hashlib.sha1(slug.encode()).hexdigest()[:8]
    return slug[:87].rstrip("-") + "-" + digest
findings, seen = [], set()
for line in open(path, encoding="utf-8"):
    level, probe, detail = line.rstrip("\n").split("\t", 2)
    fid = f"compliance/{probe}:{sim}:{token(detail)}"
    if fid in seen:
        continue
    seen.add(fid)
    findings.append({"id": fid, "source": "compliance", "probe": f"compliance/{probe}", "level": level, "path": None, "detail": detail})
print(json.dumps({"sim": sim, "source": "compliance", "result": result, "findings": findings}, indent=2))
PY
}

if [[ ! -d "$REPO_ARG" ]]; then
  echo "FAIL: repository directory does not exist: $REPO_ARG"
  echo "Compliance check failed."
  printf 'fail\trepo\trepository directory does not exist\n' >>"$FINDINGS_FILE"
  emit_json "$(basename "$REPO_ARG")" fail
  exit 1
fi

# Resolve to an absolute path up front so `basename` never sees "." when the
# caller passes the current directory as a relative path.
REPO_DIR="$(cd "$REPO_ARG" && pwd)"
cd "$REPO_DIR"

REPO_NAME=""
if [ -n "${GITHUB_REPOSITORY:-}" ]; then
  REPO_NAME="${GITHUB_REPOSITORY##*/}"
fi
if [ -z "$REPO_NAME" ]; then
  REPO_NAME="$(basename "$REPO_DIR")"
fi

IS_CATALOG_SCENERY_SIM=0
if [ -f "$CATALOG" ] && jq -e --arg n "$REPO_NAME" '.repos[] | select(.name == $n and .isSimulation == true and .framework == "SceneryStack")' "$CATALOG" >/dev/null 2>&1; then
  IS_CATALOG_SCENERY_SIM=1
fi

echo "Checking compliance in: $(pwd)"
FAIL=0
WARN=0

# PROBE names the check a finding belongs to; it is part of the stable finding ID.
fail() {
  echo "FAIL: $1"
  FAIL=1
  printf 'fail\t%s\t%s\n' "$PROBE" "${1//$'\n'/ }" >>"$FINDINGS_FILE"
}

warn() {
  echo "WARN: $1"
  WARN=1
  printf 'warn\t%s\t%s\n' "$PROBE" "${1//$'\n'/ }" >>"$FINDINGS_FILE"
}

pass() {
  echo "OK: $1"
}

# run_rules <rule-id>...: run Node rule modules (scripts/compliance/rules/) and replay
# their records through pass/warn/fail here, so findings keep this script's IDs and
# exit status. A here-string (not a pipe) keeps FAIL/WARN in this shell.
run_rules() {
  local out level probe detail
  if ! command -v node >/dev/null 2>&1; then
    PROBE="$1"
    fail "node is required to run compliance rules: $*"
    return
  fi
  if ! out="$(node "$SCRIPT_DIR/compliance/run.mjs" --dir "$REPO_DIR" "$@")"; then
    PROBE="$1"
    fail "compliance rule runner failed: $*"
    return
  fi
  while IFS=$'\t' read -r level probe detail; do
    [ -n "$level" ] || continue
    PROBE="$probe"
    case "$level" in
      pass) pass "$detail" ;;
      warn) warn "$detail" ;;
      *) fail "$detail" ;;
    esac
  done <<<"$out"
}

PROBE=org-defaults
if [ -f CONTRIBUTING.md ]; then
  fail "CONTRIBUTING.md must not exist at repo root (use org default from $ORG_CONFIG_REPO)"
else
  pass "no local CONTRIBUTING.md"
fi

if [ -f LICENSE ]; then
  fail "LICENSE must not exist at repo root (use org default from $ORG_CONFIG_REPO)"
else
  pass "no local LICENSE"
fi

PROBE=readme-outline
REQUIRED_SECTIONS=(
  "Features"
  "Quick Start"
  "Scripts"
  "Tech Stack"
  "License"
  "Contributing"
)

if [ ! -f README.md ]; then
  fail "README.md is missing"
else
  mapfile -t HEADINGS < <(grep -E '^## ' README.md | sed 's/^## //')
  for heading in "${REQUIRED_SECTIONS[@]}"; do
    if ! grep -q "^## ${heading}" README.md; then
      fail "README.md missing '## ${heading}' section"
    else
      pass "README has ## ${heading}"
    fi
  done

  expected_index=0
  for heading in "${HEADINGS[@]}"; do
    if [ "$expected_index" -ge "${#REQUIRED_SECTIONS[@]}" ]; then
      fail "README.md has unexpected section '## ${heading}' (only standard sections allowed)"
      continue
    fi
    if [ "$heading" != "${REQUIRED_SECTIONS[$expected_index]}" ]; then
      if [ "$expected_index" -eq 0 ] && [ "$heading" = "Screens" ]; then
        fail "README.md must use '## Features' instead of '## Screens'"
      else
        fail "README.md section order wrong: expected '## ${REQUIRED_SECTIONS[$expected_index]}', found '## ${heading}'"
      fi
    else
      ((expected_index++)) || true
    fi
  done

  if [ "$expected_index" -ne "${#REQUIRED_SECTIONS[@]}" ]; then
    fail "README.md is missing one or more required sections after '## Features'"
  else
    pass "README section order matches standard outline"
  fi
fi

PROBE=ci-workflow
if [ ! -f .github/workflows/ci.yml ]; then
  fail ".github/workflows/ci.yml is missing"
elif ! grep -q "$ORG/Baton/.github/workflows/ci.yml@main" .github/workflows/ci.yml; then
  fail "ci.yml must call $ORG/Baton reusable workflow"
else
  pass "ci.yml uses shared reusable workflow"
fi

if ! grep -q "$ORG/Baton/.github/workflows/shared-dependency-review.yml@main" .github/workflows/ci.yml; then
  fail "ci.yml must call shared dependency-review workflow"
elif ! grep -q "$ORG/Baton/.github/workflows/shared-codeql.yml@main" .github/workflows/ci.yml; then
  fail "ci.yml must call shared CodeQL workflow"
else
  pass "ci.yml uses shared security workflows"
fi

if [ -f package.json ]; then
  PROBE=dependabot
  if [ ! -f .github/dependabot.yml ]; then
    fail ".github/dependabot.yml is missing for npm repository"
  else
    pass "dependabot.yml present"
  fi

  PROBE=node-version
  # Node engine / @types/node must track Baton's fleet Node major (ci.yml default).
  # When this script is checked out from Baton (.org-compliance/…), read the major
  # from that tree; otherwise fall back to 26.
  CI_YML="$SCRIPT_DIR/../.github/workflows/ci.yml"
  if [ -f "$CI_YML" ]; then
    EXPECTED_NODE_MAJOR="$(grep -oP 'default:\s*["'\'']\K[0-9]+' "$CI_YML" | head -n1 || true)"
  fi
  EXPECTED_NODE_MAJOR="${EXPECTED_NODE_MAJOR:-26}"

  PKG_META="$(python3 -c "
import json
p = json.load(open('package.json'))
engines = (p.get('engines') or {}).get('node') or ''
types = (p.get('devDependencies') or {}).get('@types/node') or (p.get('dependencies') or {}).get('@types/node') or ''
rt = (p.get('devEngines') or {}).get('runtime') or {}
dev = rt.get('version', '') + '|' + rt.get('onFail', '') if rt.get('name') == 'node' else ''
print(engines + '\t' + types + '\t' + dev)
")"
  ENGINES_NODE="$(cut -f1 <<<"$PKG_META")"
  TYPES_NODE="$(cut -f2 <<<"$PKG_META")"
  DEV_RUNTIME="$(cut -f3 <<<"$PKG_META")"

  if [ -z "$ENGINES_NODE" ]; then
    fail "package.json engines.node is missing (expected >=${EXPECTED_NODE_MAJOR})"
  elif [[ ! "$ENGINES_NODE" =~ ^\>=${EXPECTED_NODE_MAJOR}(\.0\.0)?$ ]]; then
    fail "engines.node must be >=${EXPECTED_NODE_MAJOR} to match fleet Node (found: $ENGINES_NODE)"
  else
    pass "engines.node is $ENGINES_NODE"
  fi

  # devEngines makes npm refuse to install/run scripts on an older local Node.
  if [[ "$DEV_RUNTIME" =~ ^\>=${EXPECTED_NODE_MAJOR}(\.0\.0)?\|error$ ]]; then
    pass "devEngines.runtime requires Node >=${EXPECTED_NODE_MAJOR} (onFail: error)"
  else
    fail "devEngines.runtime must be { name: node, version: >=${EXPECTED_NODE_MAJOR}, onFail: error } (found: ${DEV_RUNTIME:-missing})"
  fi

  if [ -z "$TYPES_NODE" ]; then
    fail "package.json @types/node is missing (expected major ${EXPECTED_NODE_MAJOR})"
  else
    TYPES_MAJOR="$(sed -E 's/^[^0-9]*([0-9]+).*/\1/' <<<"$TYPES_NODE")"
    if [ "$TYPES_MAJOR" != "$EXPECTED_NODE_MAJOR" ]; then
      fail "@types/node major must be ${EXPECTED_NODE_MAJOR} to match fleet Node (found: $TYPES_NODE)"
    else
      pass "@types/node major is $TYPES_MAJOR"
    fi
  fi

  for pinfile in .nvmrc .node-version; do
    if [ -f "$pinfile" ]; then
      PIN="$(tr -d 'v[:space:]' <"$pinfile")"
      PIN_MAJOR="${PIN%%.*}"
      if [ "$PIN_MAJOR" != "$EXPECTED_NODE_MAJOR" ]; then
        fail "$pinfile pins Node $PIN but fleet major is $EXPECTED_NODE_MAJOR (remove it or set to $EXPECTED_NODE_MAJOR)"
      else
        pass "$pinfile matches fleet Node $EXPECTED_NODE_MAJOR"
      fi
    fi
  done
elif [ -f pyproject.toml ] || [ -f setup.py ] || [ -f requirements.txt ]; then
  PROBE=dependabot
  if [ ! -f .github/dependabot.yml ]; then
    fail ".github/dependabot.yml is missing for python repository"
  else
    pass "dependabot.yml present"
  fi
fi

# ── SceneryStack simulation structure (see Baton/CONVENTIONS.md) ────────────────
# Applies to cataloged SceneryStack simulations (broken checkouts fail instead of
# skipping) as well as uncataloged checkouts that ship package.json + src/main.ts.
PROBE=sim-checkout
if [ "$IS_CATALOG_SCENERY_SIM" -eq 1 ]; then
  [ -f package.json ] || fail "package.json is missing for cataloged SceneryStack simulation $REPO_NAME"
  [ -d src ] || fail "src/ directory is missing for cataloged SceneryStack simulation $REPO_NAME"
  [ -f src/main.ts ] || fail "src/main.ts is missing for cataloged SceneryStack simulation $REPO_NAME (broken checkout)"
fi

if { [ -f package.json ] && [ -f src/main.ts ]; } || { [ "$IS_CATALOG_SCENERY_SIM" -eq 1 ] && [ -f package.json ] && [ -d src ]; }; then
  PROBE=bootstrap-chain
  for f in init assert splash brand main; do
    [ -f "src/$f.ts" ] || fail "src/$f.ts is missing (bootstrap chain)"
  done

  if [ -f src/main.ts ]; then
    first_import="$(grep -m1 -E '^import ' src/main.ts || true)"
    if printf '%s' "$first_import" | grep -q '"\./brand'; then
      pass "main.ts imports ./brand first"
    else
      fail "src/main.ts's first import must be \"./brand.js\""
    fi
  fi

  PROBE=namespace-file
  root_ns="$(find src -maxdepth 1 -name '*Namespace.ts')"
  nested_ns="$(find src -mindepth 2 -name '*Namespace.ts')"
  if [ -z "$root_ns" ]; then
    fail "no <Prefix>Namespace.ts at src/ root"
  elif [ -n "$nested_ns" ]; then
    fail "<Prefix>Namespace.ts must be at src/ root, found nested: $(echo "$nested_ns" | tr '\n' ' ')"
  else
    pass "<Prefix>Namespace.ts at src/ root"
  fi

  PROBE=colors-file
  if compgen -G "src/*Colors.ts" >/dev/null; then
    pass "<Prefix>Colors.ts at src/ root"
  else
    fail "no <Prefix>Colors.ts at src/ root"
  fi

  PROBE=constants-file
  # Constants: default is a root <Prefix>Constants.ts; a documented nested layout is
  # allowed (CONVENTIONS.md §2), but constants must exist somewhere under src/.
  if compgen -G "src/*Constants.ts" >/dev/null; then
    pass "<Prefix>Constants.ts at src/ root"
  elif [ -n "$(find src -mindepth 2 -name '*Constants.ts' -print -quit)" ]; then
    if [ -f AGENTS.md ] && grep -qE '^## Compliance carve-outs' AGENTS.md && grep -qiE 'nested constants' AGENTS.md; then
      pass "nested *Constants.ts layout documented in AGENTS.md Compliance carve-outs"
    else
      warn "no root <Prefix>Constants.ts — nested constants found; document under AGENTS.md ## Compliance carve-outs"
    fi
  else
    fail "no *Constants.ts anywhere under src/"
  fi

  PROBE=claude-settings
  # The scenerystack Claude Code plugin roll-out (config/claude-settings.json).
  if [ ! -f .claude/settings.json ]; then
    fail ".claude/settings.json is missing (run Baton/scripts/sync-claude-settings.sh)"
  elif grep -q "$PLUGIN_ID" .claude/settings.json; then
    pass ".claude/settings.json enables the scenerystack plugin"
  elif grep -qE 'scenerystack@[A-Za-z0-9_-]+' .claude/settings.json; then
    # Transitional: the marketplace id was renamed off the org name. A repo still
    # carrying the old id is stale, not broken - sync-claude-settings.sh fixes it.
    warn ".claude/settings.json uses a stale plugin id; expected $PLUGIN_ID (run Baton/scripts/sync-claude-settings.sh)"
  else
    fail ".claude/settings.json does not enable the $PLUGIN_ID plugin"
  fi

  PROBE=hardcoded-colors
  # Hardcoded colors in view code (heuristic — ProfileColorProperty entries belong in
  # <Prefix>Colors.ts). Transparent rgba(0,0,0,0) hit-areas and icon/brand palettes are
  # accepted; anything else should be themed or documented as a carve-out in AGENTS.md.
  color_hits="$(python3 - <<'PYCOLORS'
import re
from pathlib import Path

# Keep quoted text intact while removing comments, preserving source line numbers.
# In particular, prose mentioning rgb() is not a CSS color declaration.
tokens = re.compile(r'''("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|//[^\n]*|/\*[\s\S]*?\*/''')
# \b keeps names that end in rgb (encodeSrgb, oklabToSrgb, a WGSL srgb()) from matching.
color = re.compile(r'"#[0-9a-fA-F]{3,8}"|\brgba?\(')
transparent = re.compile(r'rgba\( *0, *0, *0, *0 *\)')
# A template literal whose three channels are all ${} interpolations is a colour computed
# at run time (colormap, spectrum, blend), not a hardcoded value; the alpha may be a literal.
interp = r'\$\{[^}]*\}'
computed = re.compile(rf'rgba?\(\s*{interp}\s*,\s*{interp}\s*,\s*{interp}\s*(?:,\s*(?:{interp}|[0-9.]+)\s*)?\)')
for path in sorted(Path("src").rglob("*.ts")):
    if any(token in str(path) for token in ("Colors.ts", "Icon", "brand.ts")):
        continue
    source = path.read_text()
    code = tokens.sub(lambda m: m.group(1) if m.group(1) else "\n" * m.group(0).count("\n"), source)
    for line_number, line in enumerate(code.splitlines(), 1):
        if color.search(computed.sub("", transparent.sub("", line))):
            print(f"{path}:{line_number}:{line}")
PYCOLORS
)"
  if [ -n "$color_hits" ]; then
    if [ -f AGENTS.md ] && grep -qE '^## Compliance carve-outs' AGENTS.md && grep -qiE 'hardcoded colou?rs' AGENTS.md; then
      pass "hardcoded color carve-outs documented in AGENTS.md ($(echo "$color_hits" | wc -l | tr -d ' ') hit(s))"
    else
      warn "possible hardcoded colors outside <Prefix>Colors.ts (theme or document under AGENTS.md ## Compliance carve-outs):"
      echo "$color_hits" | sed 's/^/  /'
    fi
  elif [ -f AGENTS.md ] && awk '/^## /{in_section = /^## Compliance carve-outs?[[:space:]]*$/} in_section' AGENTS.md | grep -qiE 'hardcoded colou?rs'; then
    warn "no hardcoded colors outside <Prefix>Colors.ts, but AGENTS.md still carves them out — delete the stale hardcoded-colors carve-out"
  else
    pass "no hardcoded colors outside <Prefix>Colors.ts"
  fi

  PROBE=screen-summary
  # Screen summaries (ACCESSIBILITY.md layer 2): per-screen *ScreenSummaryContent.ts
  # files (template pattern), an inline createScreenSummaryContent() factory
  # (OscillationsAndChaos pattern), or a direct `new ScreenSummaryContent(...)`
  # or a differently named subclass wired through the screenSummaryContent option.
  if [ -n "$(find src -name '*ScreenSummaryContent.ts' -print -quit)" ] \
    || grep -rqE 'createScreenSummaryContent|new ScreenSummaryContent\(' src --include='*.ts' \
    || { grep -rqE 'extends[[:space:]]+ScreenSummaryContent\b' src --include='*.ts' \
      && grep -rqE 'screenSummaryContent[[:space:]]*:' src --include='*.ts'; }; then
    pass "screen summary content present"
  else
    warn "no *ScreenSummaryContent.ts and no ScreenSummaryContent construction — a11y screen summaries appear unwired (ACCESSIBILITY.md)"
  fi

  PROBE=focus-highlights
  # Direct shape targets are candidates for review. A default outline can be appropriate.
  if command -v node >/dev/null 2>&1; then
    if focus_targets="$(node "$SCRIPT_DIR/check-focus-highlights.mjs")"; then
      if [ -n "$focus_targets" ]; then
        warn "review default focus highlights on custom controls (ACCESSIBILITY.md)"
        printf '%s\n' "$focus_targets"
      fi
    else
      warn "could not inspect custom focus highlights"
    fi
  fi

  PROBE=keyboard-help
  # Keyboard help dialog (ACCESSIBILITY.md layer 2): every sim ships a
  # *KeyboardHelpContent.ts wired via createKeyboardHelpNode on each Screen.
  if [ -n "$(find src -name '*KeyboardHelpContent.ts' -print -quit)" ]; then
    pass "*KeyboardHelpContent.ts present"
  else
    fail "no *KeyboardHelpContent.ts under src/ (ACCESSIBILITY.md — Keyboard Shortcuts dialog)"
  fi
  # One wiring shape fleet-wide: each Screen subclass passes
  # `createKeyboardHelpNode: () => new <Name>KeyboardHelpContent(…)` itself, not a shared
  # factory, main.ts or init.ts.
  kbd_unwired="$(python3 - <<'PY'
import pathlib, re
strip = lambda t: re.sub(r"/\*[\s\S]*?\*/|(?<![:\"'`\\])//.*", "", t)
wired = re.compile(r"createKeyboardHelpNode\s*:\s*\(\)\s*=>\s*new\s+\w+KeyboardHelpContent\s*\(")
for p in sorted(pathlib.Path("src").rglob("*.ts")):
    if p.name.endswith(".d.ts"):
        continue
    code = strip(p.read_text(encoding="utf-8"))
    if re.search(r"\bextends\s+Screen\s*<", code) and not wired.search(code):
        print(p)
    elif p.as_posix() in ("src/main.ts", "src/init.ts") and "createKeyboardHelpNode" in code:
        print(p)
PY
)"
  if [ -n "$kbd_unwired" ]; then
    fail "keyboard help not wired in the Screen as createKeyboardHelpNode: () => new <Name>KeyboardHelpContent(): $(echo "$kbd_unwired" | tr '\n' ' ')"
  else
    pass "each Screen wires its *KeyboardHelpContent via createKeyboardHelpNode"
  fi

  PROBE=preferences
  if [ ! -d src/preferences ]; then
    fail "src/preferences/ is missing"
  else
    pref_ok=1
    compgen -G "src/preferences/*PreferencesModel.ts" >/dev/null || { fail "src/preferences/<Prefix>PreferencesModel.ts is missing"; pref_ok=0; }
    compgen -G "src/preferences/*PreferencesNode.ts"  >/dev/null || { fail "src/preferences/ needs at least one *PreferencesNode.ts"; pref_ok=0; }
    compgen -G "src/preferences/*QueryParameters.ts"  >/dev/null || { fail "src/preferences/<prefix>QueryParameters.ts is missing"; pref_ok=0; }
    [ "$pref_ok" -eq 1 ] && pass "src/preferences/ has Model, Node, and QueryParameters"
  fi

  PROBE=i18n-files
  if [ ! -f src/i18n/StringManager.ts ]; then
    fail "src/i18n/StringManager.ts is missing"
  else
    loc_miss=""
    for loc in en es fr; do
      [ -f "src/i18n/strings_$loc.json" ] || loc_miss="$loc_miss strings_$loc.json"
    done
    if [ -n "$loc_miss" ]; then
      fail "src/i18n/ missing locale file(s):$loc_miss"
    else
      pass "src/i18n/ has StringManager + en/es/fr locales"
    fi
  fi

  PROBE=test-layout
  stray_tests="$(find src \( -name '*.test.ts' -o -name '*.spec.ts' \) 2>/dev/null)"
  stray_testdirs="$(find src -type d -name '__tests__' 2>/dev/null)"
  if [ -n "$stray_tests" ] || [ -n "$stray_testdirs" ]; then
    fail "tests must live under tests/, not in src/ ($(echo "$stray_tests $stray_testdirs" | tr '\n' ' '))"
  else
    pass "no tests co-located under src/"
  fi

  PROBE=memory-leak-suite
  # Memory-leak suite (CONVENTIONS.md §5): fleet-standard WeakRef + --expose-gc
  # dispose regression. Presence is gated here; `npm test` exercises it in CI.
  if [ ! -f tests/memory-leak.test.ts ]; then
    fail "tests/memory-leak.test.ts is missing (fleet-standard dispose regression)"
  elif [ ! -f vitest.config.ts ]; then
    fail "vitest.config.ts is missing (needed for --expose-gc with the memory-leak suite)"
  elif ! grep -q -- '--expose-gc' vitest.config.ts; then
    fail "vitest.config.ts must set execArgv: [\"--expose-gc\"] for tests/memory-leak.test.ts"
  else
    pass "memory-leak suite + vitest --expose-gc"
  fi

  PROBE=git-hooks
  # Git hooks (CONVENTIONS.md §7): pre-commit / pre-push under .githooks/, activated
  # by the prepare script on npm install.
  hooks_ok=1
  if [ ! -d .githooks ]; then
    fail ".githooks/ is missing"
    hooks_ok=0
  else
    for hook in pre-commit pre-push; do
      if [ ! -f ".githooks/$hook" ]; then
        fail ".githooks/$hook is missing"
        hooks_ok=0
      fi
    done
  fi
  if ! grep -qE '"prepare".*core\.hooksPath \.githooks' package.json; then
    fail "package.json prepare script must set core.hooksPath to .githooks"
    hooks_ok=0
  fi
  [ "$hooks_ok" -eq 1 ] && pass ".githooks/ pre-commit + pre-push with prepare activation"

  PROBE=deploy-workflow
  # Pages deploy (CONVENTIONS.md §7): reusable Baton workflow + manual dispatch,
  # matching Baton's own pages.yml triggers so a missed push can be recovered.
  if [ ! -f .github/workflows/deploy.yml ]; then
    fail ".github/workflows/deploy.yml is missing"
  elif ! grep -q "$ORG/Baton/.github/workflows/deploy.yml@main" .github/workflows/deploy.yml; then
    fail "deploy.yml must call $ORG/Baton reusable deploy workflow"
  elif ! grep -q "workflow_dispatch:" .github/workflows/deploy.yml; then
    fail "deploy.yml must allow workflow_dispatch (manual Pages publish)"
  else
    pass "deploy.yml uses shared reusable workflow with workflow_dispatch"
  fi

  PROBE=pwa
  # PWA (CONVENTIONS.md §7): vite-plugin-pwa + generate-icons + public assets + index meta.
  if ! grep -q '"vite-plugin-pwa"' package.json; then
    fail "package.json is missing vite-plugin-pwa"
  else
    pass "vite-plugin-pwa in package.json"
  fi
  if ! grep -qE '"icons":\s*".*scripts/generate-icons\.ts' package.json; then
    fail "package.json icons script must run node scripts/generate-icons.ts"
  else
    pass "package.json icons script"
  fi
  run_rules package-keywords

  PROBE=pwa
  if [ ! -f vite.config.ts ]; then
    fail "vite.config.ts is missing (PWA plugin lives there)"
  else
    pwa_ok=1
    pwa_config=vite.config.ts
    if grep -q "pwaOptions(" vite.config.ts; then
      pwa_config=scripts/pwa-config.ts
    fi
    grep -q 'vite-plugin-pwa' vite.config.ts || { fail "vite.config.ts must import vite-plugin-pwa"; pwa_ok=0; }
    grep -qE 'registerType:\s*"(prompt|autoUpdate)"' "$pwa_config" || { fail "VitePWA registerType must be prompt (autoUpdate is accepted during rollout)"; pwa_ok=0; }
    grep -qE '^\s*id:\s*("|name,|simConfig.pwaId)' "$pwa_config" || { fail "PWA manifest is missing id"; pwa_ok=0; }
    grep -q 'categories: \["education", "science"\]' "$pwa_config" || { fail "PWA manifest categories must be [\"education\", \"science\"]"; pwa_ok=0; }
    grep -q 'display_override' "$pwa_config" || { fail "PWA manifest is missing display_override"; pwa_ok=0; }
    grep -q 'screenshots:' "$pwa_config" || { fail "PWA manifest is missing screenshots"; pwa_ok=0; }
    if grep -qE 'orientation:\s*"' "$pwa_config"; then
      fail "PWA manifest must omit orientation (do not force landscape)"
      pwa_ok=0
    fi
    grep -q 'icons/icon-192.png' "$pwa_config" && grep -q 'icons/icon-512.png' "$pwa_config" && grep -q 'icons/icon.svg' "$pwa_config" || { fail "PWA manifest icons must include icon-192.png, icon-512.png, and icon.svg"; pwa_ok=0; }
    grep -q 'screenshots/wide.png' "$pwa_config" && grep -q 'screenshots/narrow.png' "$pwa_config" || { fail "PWA manifest screenshots must include wide.png and narrow.png"; pwa_ok=0; }
    [ "$pwa_ok" -eq 1 ] && pass "VitePWA manifest matches fleet pattern"
  fi

  if [ ! -f scripts/generate-icons.ts ]; then
    fail "scripts/generate-icons.ts is missing"
  elif ! grep -q 'screenshots/wide.png' scripts/generate-icons.ts || ! grep -q 'screenshots/narrow.png' scripts/generate-icons.ts; then
    fail "scripts/generate-icons.ts must emit public/screenshots/{wide,narrow}.png"
  else
    pass "generate-icons.ts emits PWA screenshots"
  fi

  PROBE=pwa-assets
  pwa_assets_ok=1
  for f in public/favicon.ico public/icons/icon.svg public/icons/icon-192.png public/icons/icon-512.png public/icons/apple-touch-icon.png public/screenshots/wide.png public/screenshots/narrow.png; do
    if [ ! -f "$f" ]; then
      fail "missing PWA asset $f"
      pwa_assets_ok=0
    fi
  done
  [ "$pwa_assets_ok" -eq 1 ] && pass "PWA public icons + screenshots present"

  PROBE=index-html-meta
  if [ ! -f index.html ]; then
    fail "index.html is missing"
  else
    html_ok=1
    grep -q 'name="theme-color"' index.html || { fail "index.html is missing theme-color meta"; html_ok=0; }
    grep -q 'name="description"' index.html || { fail "index.html is missing description meta"; html_ok=0; }
    grep -q 'property="og:image"' index.html || { fail "index.html is missing og:image (PWA / share preview)"; html_ok=0; }
    grep -q 'name="twitter:image"' index.html || { fail "index.html is missing twitter:image"; html_ok=0; }
    grep -q 'rel="apple-touch-icon"' index.html || { fail "index.html is missing apple-touch-icon"; html_ok=0; }
    grep -q 'name="apple-mobile-web-app-capable"' index.html || { fail "index.html is missing apple-mobile-web-app-capable"; html_ok=0; }
    [ "$html_ok" -eq 1 ] && pass "index.html PWA / share meta"
  fi

  PROBE=sim-docs
  for d in doc/model.md doc/implementation-notes.md; do
    if [ ! -f "$d" ]; then
      fail "$d is missing"
    else
      # Presence is required (fail above); content is expected to be filled, not a
      # stub. Count substantive lines and words: Markdown prose may use long,
      # unwrapped paragraphs, so line count alone misclassifies complete documents.
      # `|| true` because a pure stub filters down to nothing, making grep exit 1;
      # under `set -euo pipefail` that would abort the run instead of warning.
      body=$(grep -vE '^\s*$|^\s*#|TODO|TBD|FIXME|placeholder|fill in|\.\.\.$' "$d" || true)
      body_lines=$(printf '%s\n' "$body" | grep -c '[^[:space:]]' || true)
      body_words=$(printf '%s\n' "$body" | wc -w | tr -d ' ')
      if [ "$body_lines" -lt 5 ] && [ "$body_words" -lt 80 ]; then
        warn "$d looks like a stub (only $body_lines substantive lines, $body_words words) — fill in the physics/architecture"
      else
        pass "$d is filled ($body_lines content lines, $body_words words)"
      fi
    fi
  done

  PROBE=sim-docs-outline
  # Shared doc outline and drift (Baton/doc/sim-docs.md). Advisory: each finding is a WARN.
  if [ -f doc/model.md ] && [ -f doc/implementation-notes.md ]; then
    sim_docs_out="$("$SCRIPT_DIR/check-sim-docs.sh" "$REPO_DIR" 2>&1 || true)"
    sim_docs_warns="$(printf '%s\n' "$sim_docs_out" | sed -n 's/^  WARN //p')"
    if [ -z "$sim_docs_warns" ]; then
      pass "doc/ follows the shared outline (Baton/doc/sim-docs.md)"
    else
      while IFS= read -r line; do
        warn "doc/$line (see Baton/doc/sim-docs.md)"
      done <<<"$sim_docs_warns"
    fi
  fi

  PROBE=biome-schema
  # biome.json points $schema at the schema shipped inside the installed CLI, so
  # it can never drift from the pinned @biomejs/biome. A versioned biomejs.dev URL
  # went stale on every Dependabot bump and needed a hand-pushed sync commit.
  if [ -f biome.json ]; then
    biome_local_schema='./node_modules/@biomejs/biome/configuration_schema.json'
    if grep -qF "\"\$schema\": \"$biome_local_schema\"" biome.json; then
      pass "biome.json \$schema uses the installed CLI's schema"
    else
      fail "biome.json \$schema must be \"$biome_local_schema\" (version-free, so Dependabot Biome bumps need no sync)"
    fi
  fi

  PROBE=biome-plugins-resolved
  # Resolve the config the way Biome does (`biome inspect plugins`, Biome 2.6) and check every
  # biome-plugins/*.grit rule reaches one file in each src/ folder, so an override cannot
  # silently drop one. *Colors.ts is never the sample: no-inline-color skips it on purpose.
  # Needs the sim's installed CLI: skipped where node_modules is absent (CI compliance).
  if [ -f biome.json ] && [ -d biome-plugins ] && [ -d src ] && [ -x node_modules/.bin/biome ]; then
    dropped=""
    inspect_failed=""
    while IFS= read -r sample; do
      if ! resolved_plugins="$(node_modules/.bin/biome inspect plugins --path "$sample" --colors=off 2>&1)"; then
        inspect_failed=1
        break
      fi
      for grit in biome-plugins/*.grit; do
        grep -qF "$grit" <<<"$resolved_plugins" || dropped="$dropped $(basename "$grit" .grit) ($(dirname "$sample")/)"
      done
    done < <(find src -name '*.ts' ! -name '*.d.ts' ! -name '*Colors.ts' | sort |
      awk '{ dir = $0; sub("/[^/]*$", "", dir) } !seen[dir]++')
    if [ -n "$inspect_failed" ]; then
      warn "biome inspect plugins failed (Biome older than 2.6?)"
    elif [ -n "$dropped" ]; then
      warn "Biome plugins not applied:$dropped (check biome.json overrides)"
    else
      pass "every Biome plugin applies in every src/ folder"
    fi
  fi

  PROBE=knip-suppressions
  # A suppressions file is a temporary backlog (doc/knip.md): allowed, but visible until it is gone.
  for suppressions in .knip-suppressions.json .knip-suppressions.production.json; do
    [ -f "$suppressions" ] || continue
    hidden="$(jq '[.suppressions[]?[]? | length] | add // 0' "$suppressions" 2>/dev/null || echo "an unreadable number of")"
    warn "$suppressions hides $hidden Knip finding(s) — fix them, then npm run knip -- --prune-suppressions (doc/knip.md)"
  done

  # ── Standardization rules (2026-09 fleet sweep) ─────────────────────────────
  # These fail. They shipped as warnings until every sim passed; that bar is met.
  # COMPLIANCE_STRICT is accepted and ignored so older invocations keep working.
  new_rule() {
    fail "$1"
  }
  # carved_out <token>: an explicit AGENTS.md "## Compliance carve-outs" entry — a bullet that
  # starts with `token`, or a "**Template drift**" bullet naming it (same rule as
  # check-template-drift.mjs; a token merely mentioned in prose does not count).
  carved_out() {
    [ -f AGENTS.md ] || return 1
    python3 - "$1" <<'PY'
import re, sys
token = sys.argv[1]
text = open("AGENTS.md").read()
for m in re.finditer(r"^## Compliance carve-outs?\s*$([\s\S]*?)(?=^## |\Z)", text, re.M):
    for bullet in re.split(r"\n(?=\s*[-*] )", m.group(1)):
        lead = re.match(r"\s*[-*] +`([^`\n]+)`", bullet)
        if lead and lead.group(1).strip() == token:
            sys.exit(0)
        if re.match(r"\s*[-*] +\*\*Template drift", bullet, re.I) and f"`{token}`" in bullet:
            sys.exit(0)
sys.exit(1)
PY
  }

  PROBE=fuzz-smoke
  # Fuzz smoke: the template's runner, spec and config (CONVENTIONS.md §5).
  fuzz_ok=1
  for f in tests/fuzz/fuzz.spec.ts playwright.config.ts scripts/test-fuzz.ts; do
    [ -f "$f" ] || { new_rule "$f is missing (fleet fuzz smoke)"; fuzz_ok=0; }
  done
  grep -qE '"test:fuzz":\s*"node scripts/test-fuzz\.ts"' package.json || { new_rule "package.json test:fuzz must run node scripts/test-fuzz.ts"; fuzz_ok=0; }
  [ -f .fuzz-playwright.config.ts ] && { new_rule ".fuzz-playwright.config.ts is dead — use FUZZ_PORT with playwright.config.ts"; fuzz_ok=0; }
  [ "$fuzz_ok" -eq 1 ] && pass "fuzz smoke: runner, spec, config"

  PROBE=memory-leak-harness
  # Memory-leak suite on the shared harness, not a private forceGC copy (CONVENTIONS.md §5).
  if [ -f tests/memory-leak.test.ts ]; then
    if grep -qE 'function forceGC' tests/memory-leak.test.ts || ! grep -q 'helpers/memoryLeak' tests/memory-leak.test.ts; then
      new_rule "tests/memory-leak.test.ts must use tests/helpers/memoryLeak.ts (describeDisposalLeaks / forceGC), not a local forceGC"
    else
      pass "memory-leak suite uses the shared harness"
    fi
    # Hollow / thin suite gate: empty case lists need emptyOk + custom coverage; a
    # TimeModel-only (or NumberProperty-only) list with no other forceGC/expectNoListenerGrowth
    # coverage is a harness smoke, not a sim dispose regression.
    python3 - <<'PY' || new_rule "tests/memory-leak.test.ts is hollow — list real disposables, or describeDisposalLeaks([], { emptyOk }) plus custom forceGC/expectNoListenerGrowth coverage"
import json, re, sys
from pathlib import Path
# Template ships only TimeModel by design.
pkg = json.loads(Path("package.json").read_text()) if Path("package.json").exists() else {}
if pkg.get("name") == "scenerystack-template":
    sys.exit(0)
text = open("tests/memory-leak.test.ts").read()
# Strip block comments so prose mentioning describeDisposalLeaks([]) does not count.
text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
text = re.sub(r"//.*?$", "", text, flags=re.M)
m = re.search(r"describeDisposalLeaks\s*\(\s*(\[[\s\S]*?\])\s*(?:,\s*(\{[\s\S]*?\}))?\s*\)", text)
if not m:
    # Unusual form (e.g. mapped array) — require some coverage signal.
    if "forceGC(" in text or "expectNoListenerGrowth(" in text or "keepAlive" in text:
        sys.exit(0)
    sys.exit(1)
cases_src, opts_src = m.group(1), m.group(2) or ""
names = re.findall(r'name:\s*["\']([^"\']+)["\']', cases_src)
empty_ok = bool(re.search(r"emptyOk\s*:", opts_src))
custom = "forceGC(" in text or "expectNoListenerGrowth(" in text
trivial = {"TimeModel", "NumberProperty"}
if not names:
    sys.exit(0 if empty_ok and custom else 1)
if set(names) <= trivial and not custom and len(names) <= 1:
    sys.exit(1)
sys.exit(0)
PY

    PROBE=memory-leak-inventory
    # Inventory (advisory): classes in src/ that define dispose() (own body, or inherited
    # from a same-sim parent) must be used by the leak suite or carved out as
    # `memory-leak:<Class>`. ScreenViews / Sims / YourModel placeholders are skipped.
    # check-memory-leak-inventory.mjs parses class bodies and suite bindings (not text
    # windows / substrings). Hard-fail is reserved for hollow suites; gaps and orphaned
    # carve-outs are WARN.
    if ! command -v node >/dev/null 2>&1; then
      warn "memory-leak inventory skipped: node not available"
    elif inv_json="$(node "$SCRIPT_DIR/check-memory-leak-inventory.mjs" --json "$REPO_DIR")" || [ -n "$inv_json" ]; then
      inv_out="$(jq -r '.[0].missing | map(.name) | (.[:12] | join(", ")) + (if length > 12 then "…" else "" end)' <<<"$inv_json")"
      inv_orphans="$(jq -r '.[0].orphaned // [] | join(", ")' <<<"$inv_json")"
      if [ -z "$inv_out" ]; then
        pass "memory-leak inventory: all dispose() overrides listed"
      else
        warn "memory-leak inventory gap: $inv_out — list in describeDisposalLeaks or carve out as \`memory-leak:<Class>\`"
      fi
      if [ -n "$inv_orphans" ]; then
        warn "orphaned memory-leak carve-outs (no longer flagged by the inventory): $inv_orphans — delete the \`memory-leak:<Class>\` bullets"
      fi
    else
      warn "memory-leak inventory could not run (check-memory-leak-inventory.mjs failed)"
    fi
  fi

  PROBE=leak-soaks
  # By-hand leak soaks (CONVENTIONS.md §5): headless (Vitest, tests/soak/headless.soak.ts) and
  # browser (Playwright, tests/soak/browser.spec.ts), both template-owned harnesses, not CI.
  # A missing headless.soak.ts: node scripts/generate-headless-soak.mjs <Sim>.
  soak_missing=""
  [ -f tests/soak/headless.soak.ts ] || soak_missing="$soak_missing tests/soak/headless.soak.ts"
  [ -f tests/soak/browser.spec.ts ] || soak_missing="$soak_missing tests/soak/browser.spec.ts"
  grep -qE '"test:soak:headless":\s*"vitest run --config vitest\.soak\.config\.ts"' package.json ||
    soak_missing="$soak_missing test:soak:headless"
  grep -qE '"test:soak:browser":\s*"npx playwright test tests/soak/browser\.spec\.ts"' package.json ||
    soak_missing="$soak_missing test:soak:browser"
  if [ -z "$soak_missing" ]; then
    pass "leak soaks: tests/soak/{headless.soak,browser.spec}.ts + test:soak:{headless,browser}"
  else
    new_rule "leak soaks missing:$soak_missing (sync from the template; see CONVENTIONS.md §5)"
  fi

  PROBE=test-setup
  # A test script and the shared setup (CONVENTIONS.md §5).
  if ! grep -qE '"test":\s*"' package.json; then
    new_rule "package.json has no test script (CI would skip unit tests silently)"
  elif [ ! -f tests/setup.ts ] && ! carved_out tests/setup.ts; then
    new_rule "tests/setup.ts is missing (template setup) — or document it under AGENTS.md ## Compliance carve-outs"
  else
    pass "test script + tests/setup.ts"
  fi

  PROBE=locale-parity
  # Locale parity: every strings_<xx>.json has a satisfies pair against English.
  if [ -f src/i18n/StringManager.ts ]; then
    parity_missing=""
    for f in src/i18n/strings_*.json; do
      loc="$(basename "$f" .json)"; loc="${loc#strings_}"
      [ "$loc" = en ] && continue
      ident="strings$(printf '%s' "${loc:0:1}" | tr '[:lower:]' '[:upper:]')${loc:1}"
      grep -qE "${ident} satisfies typeof stringsEn" src/i18n/StringManager.ts \
        && grep -qE "stringsEn satisfies typeof ${ident}" src/i18n/StringManager.ts \
        || parity_missing="$parity_missing $loc"
    done
    if [ -n "$parity_missing" ]; then
      new_rule "StringManager.ts lacks the two-way satisfies key-parity check for:$parity_missing"
    else
      pass "StringManager.ts key-parity checks cover every locale"
    fi
  fi

  PROBE=strings-shape
  # String JSON and StringManager shape (CONVENTIONS.md §4). Warnings until the 2026-12
  # strings alignment reaches every sim (doc/strings-fleet-status.md), then new_rule.
  if [ -f src/i18n/StringManager.ts ] && [ -f src/i18n/strings_en.json ] && command -v node >/dev/null 2>&1; then
    strings_out="$(node "$SCRIPT_DIR/audit-strings.mjs" --compliance "$PWD" 2>&1 || true)"
    if [ -n "$strings_out" ]; then
      while IFS= read -r line; do
        warn "${line#WARN: }"
      done <<<"$strings_out"
    else
      pass "strings JSON and StringManager follow CONVENTIONS.md §4"
    fi
  fi

  PROBE=init-version
  # Version: init.ts reads it from package.json so releases cannot leave it stale.
  if [ -f src/init.ts ] && ! grep -q 'from "../package.json"' src/init.ts; then
    new_rule "src/init.ts must take version from package.json (import { version } from \"../package.json\")"
  else
    pass "init.ts version comes from package.json"
  fi

  PROBE=a11y-feature-flags
  # Accessibility feature flags (ACCESSIBILITY.md → Feature flags). init.ts and the
  # PreferencesModel in main.ts must agree, and required features are never switched off.
  if [ -f src/init.ts ] && [ -f src/main.ts ]; then
    a11y_init="$(grep -vE '^\s*(//|\*|/\*)' src/init.ts)"
    a11y_main="$(grep -vE '^\s*(//|\*|/\*)' src/main.ts)"
    a11y_both="$a11y_init
$a11y_main"
    a11y_bad=""
    for flag in supportsInteractiveHighlights supportsProjectorMode; do
      grep -qE "\b${flag}:\s*true\b" <<<"$a11y_main" || a11y_bad="$a11y_bad; main.ts lacks ${flag}: true"
    done
    off="$(grep -ohE '\bsupports(InteractiveDescription|InteractiveHighlights|PanAndZoom|ProjectorMode):\s*[^,}[:space:]]+' <<<"$a11y_both" \
      | grep -vE ':\s*true$' | sed -E 's/:.*//' | sort -u | xargs || true)"
    [ -n "$off" ] && a11y_bad="$a11y_bad; required feature not literally true: $off"
    grep -qE '\bsupportsCoreVoicing\b' <<<"$a11y_both" \
      && a11y_bad="$a11y_bad; supportsCoreVoicing is PhET-internal, use supportsVoicing"
    for flag in supportsSound supportsVoicing; do
      in_init=0; in_main=0
      grep -qE "\b${flag}:\s*true\b" <<<"$a11y_init" && in_init=1
      grep -qE "\b${flag}:\s*true\b" <<<"$a11y_main" && in_main=1
      [ "$in_init" != "$in_main" ] \
        && a11y_bad="$a11y_bad; ${flag} must be true in both init.ts and main.ts audioOptions, or in neither"
    done
    if [ -n "$a11y_bad" ]; then
      new_rule "accessibility feature flags (ACCESSIBILITY.md → Feature flags):${a11y_bad#;}"
    else
      pass "accessibility feature flags follow ACCESSIBILITY.md"
    fi
  fi

  PROBE=template-leftovers
  # Template leftovers — placeholder preference/a11y strings and Sim* files (the template itself ships them).
  if grep -q '"name": "scenerystack-template"' package.json; then
    leftovers=""
  else
    leftovers="$(grep -rlE '\b(exampleToggle|exampleControl)\b' src 2>/dev/null || true)"
    leftovers="$leftovers $(find src -name 'Sim*.ts' 2>/dev/null | grep -E '/Sim(Panel|ButtonOptions|ControlOptions|Screen|ScreenView|Model)\.ts$' || true)"
  fi
  if [ -n "$(echo "$leftovers" | tr -d ' ')" ]; then
    new_rule "template placeholders (exampleToggle, exampleControl, Sim*.ts) left in src: $(echo "$leftovers" | xargs)"
  else
    pass "no template placeholders (exampleToggle, Sim*.ts) left"
  fi

  PROBE=colors-inline
  # Colors are declared inline (template form), not through a local factory helper.
  colors_file="$(find src -maxdepth 1 -name '*Colors.ts' | head -1)"
  if [ -n "$colors_file" ] && grep -qE '^(export )?(function \w+\(|const \w+ = \([^)]*\)[^=]*=>)' "$colors_file" \
    && grep -qE 'new ProfileColorProperty\([^,]+, *\w+,' "$colors_file"; then
    new_rule "$colors_file wraps ProfileColorProperty in a helper — declare each color inline like the template"
  fi

  PROBE=unused-timemodel
  # The template's sample TimeModel is for sims with a clock; unused, it is dead code.
  if [ -f src/common/TimeModel.ts ] && ! grep -q '"name": "scenerystack-template"' package.json \
    && [ -z "$(grep -rl 'TimeModel' src --include='*.ts' | grep -v '^src/common/TimeModel.ts$' || true)" ]; then
    new_rule "src/common/TimeModel.ts is unused — delete it (and tests/TimeModel.test.ts) or compose it into a model"
  fi

  PROBE=ts-conventions
  # TS conventions: named exports, an explicit extension on relative imports.
  # .js is the fleet default (bundler resolution). .ts is allowed where Node runs the
  # module directly — Node's type stripper does not map a .js specifier onto a .ts file.
  default_classes="$(grep -rlE '^export default (abstract )?class ' src --include='*.ts' 2>/dev/null || true)"
  if [ -n "$default_classes" ]; then
    new_rule "export default class in src (use named exports): $(echo "$default_classes" | head -5 | xargs)$([ "$(echo "$default_classes" | wc -l)" -gt 5 ] && echo ' …')"
  else
    pass "no default-exported classes"
  fi
  bad_imports="$(grep -rnE "(from|import) +['\"]\.\.?/[^'\"]*['\"]" src --include='*.ts' 2>/dev/null \
    | grep -vE "['\"]\.\.?/[^'\"]*\.(js|ts|json|css|svg|png|jpe?g|gif|webp|avif|mp3|wav|ogg|mp4|webm|glsl|wgsl|txt|csv|geojson)(\?[a-z]+)?['\"]" || true)"
  if [ -n "$bad_imports" ]; then
    new_rule "relative imports must end in .js or .ts ($(echo "$bad_imports" | wc -l | tr -d ' ') hit(s), e.g. $(echo "$bad_imports" | head -1 | cut -c1-120))"
  else
    pass "relative imports use .js or .ts extensions"
  fi

  PROBE=constants-register
  # Constants register with the namespace like every other module.
  root_constants="$(find src -maxdepth 1 -name '*Constants.ts' | head -1)"
  if [ -n "$root_constants" ] && ! grep -qE '\.register\(' "$root_constants"; then
    new_rule "$root_constants must register with the namespace (<Prefix>Namespace.register(...))"
  elif [ -n "$root_constants" ]; then
    pass "$(basename "$root_constants") registers with the namespace"
  fi

  PROBE=theme-color
  # index.html theme-color and the manifest agree; manifest has a background_color.
  if [ -f index.html ] && [ -f vite.config.ts ]; then
    # The shared PWA config writes %SIM_THEME_COLOR% instead of a literal color, so no match is normal.
    html_theme="$(grep -oE 'name="theme-color"[^>]*content="#[0-9a-fA-F]{6}"' index.html | grep -oE '#[0-9a-fA-F]{6}' | head -1 | tr '[:upper:]' '[:lower:]' || true)"
    # Template vite.config.ts reads the colors from sim.config.json; a carved-out config inlines them.
    if [ -f sim.config.json ]; then
      manifest_theme="$(jq -r '.themeColor // empty' sim.config.json | tr '[:upper:]' '[:lower:]')"
      has_background="$(jq -r '.backgroundColor // empty' sim.config.json)"
    else
      manifest_theme="$(grep -oE 'theme_color:\s*"#[0-9a-fA-F]{6}"' vite.config.ts | grep -oE '#[0-9a-fA-F]{6}' | head -1 | tr '[:upper:]' '[:lower:]' || true)"
      has_background="$(grep -oE 'background_color:\s*"' vite.config.ts || true)"
    fi
    if grep -q "pwaOptions(" vite.config.ts && grep -q 'content="%SIM_THEME_COLOR%"' index.html; then
      html_theme="$manifest_theme"
    fi
    if [ -z "$manifest_theme" ] || [ "$html_theme" != "$manifest_theme" ]; then
      new_rule "index.html theme-color ($html_theme) must equal the manifest theme_color ($manifest_theme)"
    elif [ -z "$has_background" ]; then
      new_rule "PWA manifest is missing background_color"
    else
      pass "theme-color matches manifest theme_color"
    fi
  fi

  PROBE=description
  # One description: package.json feeds index.html (%SIM_DESCRIPTION%) and the manifest.
  if [ -f index.html ] && [ -f vite.config.ts ]; then
    desc_problems="$(python3 - <<'PY' 2>/dev/null || true
import html, json, re
pkg = json.load(open("package.json")).get("description", "")
page = open("index.html").read()
if pkg.startswith("A SceneryStack simulation:") or not pkg.strip():
    print("package.json description is the rename-sim placeholder — write a real one-sentence description")
    raise SystemExit
cfg = open("vite.config.ts").read()
out = []
for attr in ('name="description"', 'property="og:description"', 'name="twitter:description"'):
    m = re.search(re.escape(attr) + r'\s+content="([^"]*)"', page)
    if m and m.group(1) != "%SIM_DESCRIPTION%" and html.unescape(m.group(1)) != pkg:
        out.append(f"index.html {attr.split('=')[1]}")
m = re.search(r'\n\s*description:\s*\n?\s*"((?:[^"\\]|\\.)*)"', cfg)
if m and json.loads('"' + m.group(1) + '"') != pkg:
    out.append("vite.config.ts manifest description")
print("disagrees with package.json (use %SIM_DESCRIPTION% / package.json like the template): " + ", ".join(out) if out else "")
PY
)"
    if [ -n "$desc_problems" ]; then
      new_rule "description: $desc_problems"
    else
      pass "index.html and manifest descriptions come from package.json"
    fi
  fi

  PROBE=readme-tech-stack
  # README Tech Stack versions must match the package.json majors.
  stale_versions="$(python3 - <<'PY' 2>/dev/null || true
import json, re
pkg = json.load(open("package.json"))
deps = {**pkg.get("dependencies", {}), **pkg.get("devDependencies", {})}
tools = {"SceneryStack": "scenerystack", "Vite": "vite", "TypeScript": "typescript", "Biome": "@biomejs/biome",
         "Vitest": "vitest", "Playwright": "@playwright/test", "vite-plugin-pwa": "vite-plugin-pwa"}
text = open("README.md").read()
m = re.search(r"^## Tech Stack\n(.*?)(?=^## |\Z)", text, re.S | re.M)
out = []
for line in (m.group(1) if m else "").splitlines():
    for name, dep in tools.items():
        if dep not in deps or not re.search(r"(\[|\b)" + re.escape(name) + r"(\]|\b)(?!-)", line):
            continue
        v = re.search(re.escape(name) + r"\]?(?:\([^)]*\))?\s*(?:\|\s*)?\^?~?v?(\d+)", line)
        want = re.search(r"(\d+)", deps[dep]).group(1)
        if v and v.group(1) != want:
            out.append(f"{name} {v.group(1)} (package.json {want})")
print("; ".join(out))
PY
)"
  if [ -n "$stale_versions" ]; then
    new_rule "README Tech Stack versions are stale: $stale_versions"
  else
    pass "README Tech Stack versions match package.json"
  fi

  PROBE=root-layout
  # Root layout: anything outside the template's set must be carved out in AGENTS.md.
  stray_root=""
  while IFS= read -r entry; do
    case "$entry" in
      .git|.github|.githooks|.claude|.gitignore|.gitattributes|node_modules|dist|src|tests|doc|public|scripts|assets) ;;
      AGENTS.md|README.md|CREDITS.md|SECURITY.md|package.json|package-lock.json|index.html|biome.json|biome-plugins) ;;
      tsconfig.json|tsconfig.test.json|tsconfig.scripts.json|vite.config.ts|sim.config.json|vitest.config.ts|vitest.soak.config.ts|playwright.config.ts) ;;
      .dependency-cruiser.cjs|.dependency-cruiser.local.cjs|knip.json) ;;
      # Knip bulk suppressions (doc/knip.md): allowed here, reported by the knip-suppressions probe.
      .knip-suppressions.json|.knip-suppressions.production.json) ;;
      # Node version pin, template-synced; its major is checked against the fleet Node above.
      .nvmrc) ;;
      playwright-report|test-results|coverage|.vite|.cache) ;;
      # A variant config (vitest.coverage.config.ts, playwright.browser.config.ts) is part of the
      # layout when it builds on the template's config, as vitest.soak.config.ts does.
      vitest.*.config.ts|playwright.*.config.ts)
        variant_base="${entry%%.*}.config"
        grep -qE "from ['\"]\./$variant_base(\.js|\.ts)?['\"]" "$entry" 2>/dev/null \
          || carved_out "$entry" || stray_root="$stray_root $entry" ;;
      *) carved_out "$entry" || carved_out "$entry/" || stray_root="$stray_root $entry" ;;
    esac
  done < <(git ls-files 2>/dev/null | cut -d/ -f1 | sort -u)
  if [ -n "$stray_root" ]; then
    fail "root entries outside the template layout (move, delete, or list under AGENTS.md ## Compliance carve-outs):$stray_root"
  else
    pass "root layout matches the template"
  fi

  PROBE=src-layout
  for d in src/model src/view; do
    [ -d "$d" ] && fail "$d exists at src/ root — model/ and view/ belong inside a screen folder"
  done
fi

PROBE=github-security
if [[ "$LOCAL_TREE_ONLY" -eq 1 ]]; then
  pass "skipping live GitHub security checks (tree-only / --local)"
elif command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
  VULN_ALERTS=$(gh api graphql -f query='query($o:String!,$n:String!){ repository(owner:$o,name:$n){ hasVulnerabilityAlertsEnabled isPrivate } }' -f o="$ORG" -f n="$REPO_NAME" --jq '.data.repository.hasVulnerabilityAlertsEnabled' 2>/dev/null || echo "")
  if [ "$VULN_ALERTS" = "true" ]; then
    pass "Dependabot vulnerability alerts enabled"
  elif [ -n "$VULN_ALERTS" ]; then
    fail "Dependabot vulnerability alerts are not enabled on GitHub"
  else
    warn "Could not verify GitHub vulnerability alerts (gh query failed)"
  fi

  SEC_JSON=$(gh api "repos/$ORG/$REPO_NAME" --jq '.security_and_analysis // {}' 2>/dev/null || echo "{}")
  IS_PRIVATE=$(gh api "repos/$ORG/$REPO_NAME" --jq '.private' 2>/dev/null || echo "false")
  PROBE=catalog-private
  # The catalog's "private" flag picks the monthly Dependabot variant (sync-dependabot.sh,
  # check-template-drift.mjs). Warn when it disagrees with GitHub, e.g. after a repo goes public.
  GH_PRIVATE=$(gh api "repos/$ORG/$REPO_NAME" --jq '.private' 2>/dev/null || echo "")
  CATALOG_PRIVATE=$(jq -r --arg n "$REPO_NAME" 'first(.repos[] | select(.name == $n) | (.private == true) | tostring)' "$CATALOG" 2>/dev/null || echo "")
  if [ -n "$GH_PRIVATE" ] && [ -n "$CATALOG_PRIVATE" ]; then
    if [ "$GH_PRIVATE" = "$CATALOG_PRIVATE" ]; then
      pass "catalog private flag matches GitHub ($GH_PRIVATE)"
    else
      warn "catalog says private=$CATALOG_PRIVATE but GitHub says private=$GH_PRIVATE — update \"private\" in Baton/structure/repos.json, then run scripts/sync-dependabot.sh $REPO_NAME"
    fi
  fi
  PROBE=github-security
  if [ -n "$SEC_JSON" ] && [ "$SEC_JSON" != "{}" ] && [ "$SEC_JSON" != "null" ]; then
    DEP_UPDATES=$(python3 -c 'import json,sys; d=json.load(sys.stdin); print(d.get("dependabot_security_updates",{}).get("status","unknown"))' <<<"$SEC_JSON")
    if [ "$DEP_UPDATES" = "enabled" ]; then
      pass "Dependabot security updates enabled"
    else
      fail "Dependabot security updates are not enabled on GitHub"
    fi

    if [ "$IS_PRIVATE" != "true" ]; then
      SECRET_SCAN=$(python3 -c 'import json,sys; d=json.load(sys.stdin); print(d.get("secret_scanning",{}).get("status","unknown"))' <<<"$SEC_JSON")
      if [ "$SECRET_SCAN" = "enabled" ]; then
        pass "secret scanning enabled"
      else
        fail "Secret scanning is not enabled on GitHub"
      fi
    else
      pass "private repo: secret scanning check skipped"
    fi
  elif [ "$IS_PRIVATE" = "true" ]; then
    pass "private repo: dependabot security updates assumed enabled when vulnerability alerts are on"
  else
    warn "Could not read security_and_analysis settings from GitHub"
  fi
else
  warn "gh not available; skipping live GitHub security setting checks"
fi

if [ "$FAIL" -ne 0 ]; then
  echo "Compliance check failed."
  emit_json "$REPO_NAME" fail
  exit 1
fi

if [ "$WARN" -ne 0 ]; then
  echo "Compliance check passed with warnings."
  emit_json "$REPO_NAME" warn
else
  echo "Compliance check passed."
  emit_json "$REPO_NAME" pass
fi
