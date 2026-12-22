#!/usr/bin/env bash
# Run the shared axe scan against a local simulation with dependencies installed.
# Findings listed in config/axe-known-issues.json are counted apart from new ones.
# Writes REPORT_DIRECTORY/summary.json. AXE_STRICT=1 fails on new findings.
set -euo pipefail

if (( $# < 1 || $# > 2 )); then
  echo "Usage: $0 SIM_DIRECTORY [REPORT_DIRECTORY]" >&2
  exit 2
fi

baton_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
sim_dir="$(cd "$1" && pwd)"
report_dir="$(node -p 'require("node:path").resolve(process.argv[1])' "${2:-"$sim_dir/test-results/axe"}")"
axe_module="$(cd "$baton_dir" && node --input-type=module -e 'console.log(import.meta.resolve("@axe-core/playwright"))')"
# The sims' Playwright config reuses whatever already answers on its port, so the default
# port could scan another sim's running dev server. Pick a free one.
port="${FUZZ_PORT:-$(node -e 'const s = require("node:net").createServer().listen(0, () => { console.log(s.address().port); s.close(); })')}"

# Put the spec beside the sim's tests so it resolves the same Playwright module as
# the sim's config and uses that config's web server, browser and fixtures.
test_dir="$(mktemp -d "$sim_dir/tests/axe-smoke.XXXXXX")"
trap 'rm -rf -- "$test_dir"' EXIT
cp "$baton_dir/scripts/axe-smoke.spec.ts" "$test_dir/smoke.spec.ts"

mkdir -p "$report_dir"
rm -f -- "$report_dir/summary.json"
cd "$sim_dir"
FUZZ_PORT="$port" AXE_PLAYWRIGHT_MODULE="$axe_module" AXE_KNOWN_ISSUES="$baton_dir/config/axe-known-issues.json" \
  AXE_SUMMARY="$report_dir/summary.json" PLAYWRIGHT_HTML_OUTPUT_DIR="$report_dir/html" \
  npx --no-install playwright test --project=chromium --output="$report_dir/results" "${test_dir##*/}/smoke.spec.ts"
