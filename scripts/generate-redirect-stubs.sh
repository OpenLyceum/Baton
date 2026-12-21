#!/usr/bin/env bash
# Generate a static redirect site that forwards a retired Pages host to the
# current one.
#
# Renaming a GitHub organization moves every repo, but NOT its Pages URLs:
# https://<old-org>.github.io/<Sim> starts returning 404 and every link a
# teacher, syllabus or LMS ever stored goes dead. GitHub publishes no redirect
# for the github.io domain, so the only fix is to re-register the old org name
# and serve the redirects ourselves from <old-org>.github.io.
#
# Output (default: build/redirect-site):
#   index.html         -> the new Pages root
#   404.html           -> catch-all; forwards ANY unmatched path, so deep links
#                         into a sim's assets or query parameters keep working
#   <Repo>/index.html  -> one stub per deployed catalog entry, so the common
#                         case resolves without relying on the 404 handler
#
# Each stub carries a meta refresh (works with JavaScript disabled), a canonical
# link (so search engines follow the move), and a script that preserves the query
# string and hash - sims use those for deep links such as ?screens=1.
#
#   scripts/generate-redirect-stubs.sh --old-host openphysics.github.io
#   scripts/generate-redirect-stubs.sh --old-host old.github.io --out /tmp/site
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib/repos.sh
source "$SCRIPT_DIR/lib/repos.sh"

repos_require_jq

CATALOG="$(repos_catalog_path)"
NEW_BASE="${FLEET_PAGES_BASE:-$(repos_pages_base)}"
OLD_HOST=""
OUT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)/build/redirect-site"

usage() {
  cat <<EOF
Usage: generate-redirect-stubs.sh --old-host HOST [--out DIR] [--new-base URL]

  --old-host HOST   Retired Pages host, e.g. openphysics.github.io (required)
  --out DIR         Output directory (default: Baton/build/redirect-site)
  --new-base URL    Target Pages base (default: catalog pagesBase, $NEW_BASE)
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --old-host) OLD_HOST="${2:?Missing value for --old-host}"; shift 2 ;;
    --out) OUT_DIR="${2:?Missing value for --out}"; shift 2 ;;
    --new-base) NEW_BASE="${2:?Missing value for --new-base}"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "unknown option: $1" >&2; usage >&2; exit 1 ;;
  esac
done

[[ -n "$OLD_HOST" ]] || { echo "--old-host is required" >&2; usage >&2; exit 1; }
NEW_BASE="${NEW_BASE%/}"

# HTML-escape for the few places a catalog string reaches markup.
esc() { sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g' -e 's/"/\&quot;/g'; }

# $1 = target URL, $2 = human label
emit_stub() {
  local target="$1" label="$2"
  cat <<HTML
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Moved - $label</title>
<link rel="canonical" href="$target">
<meta name="robots" content="noindex">
<!-- No-JS fallback. The script below runs first and additionally carries over
     any query string and hash, which a meta refresh cannot express. -->
<meta http-equiv="refresh" content="0; url=$target">
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center;
         font: 16px/1.6 system-ui, -apple-system, "Segoe UI", sans-serif;
         background: #f7f8fa; color: #16181d; padding: 24px; }
  @media (prefers-color-scheme: dark) { body { background: #101317; color: #e8eaed; } }
  main { max-width: 34rem; text-align: center; }
  a { color: #2b6cb0; } @media (prefers-color-scheme: dark) { a { color: #7cb3f0; } }
</style>
<script>
  // Preserve deep links: ?screens=1, #fragment, and any sub-path.
  (function () {
    var target = "$target";
    try { location.replace(target + location.search + location.hash); }
    catch (e) { location.href = target; }
  })();
</script>
</head>
<body>
<main>
  <h1>This page has moved</h1>
  <p>The organization was renamed. You are being redirected to its new home.</p>
  <p><a href="$target">$target</a></p>
</main>
</body>
</html>
HTML
}

rm -rf "$OUT_DIR"
mkdir -p "$OUT_DIR"

# Root.
emit_stub "$NEW_BASE/" "$(jq -r '.displayName // .organization' "$CATALOG" | esc)" > "$OUT_DIR/index.html"

# Catch-all: any path we did not generate a stub for is mapped 1:1 onto the new
# host, so asset URLs and future repos keep resolving without regenerating this.
cat > "$OUT_DIR/404.html" <<HTML
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Moved</title>
<meta name="robots" content="noindex">
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center;
         font: 16px/1.6 system-ui, -apple-system, "Segoe UI", sans-serif;
         background: #f7f8fa; color: #16181d; padding: 24px; }
  @media (prefers-color-scheme: dark) { body { background: #101317; color: #e8eaed; } }
  main { max-width: 34rem; text-align: center; }
  a { color: #2b6cb0; } @media (prefers-color-scheme: dark) { a { color: #7cb3f0; } }
</style>
<script>
  // Map the whole path onto the new host, preserving query and hash.
  (function () {
    var base = "$NEW_BASE";
    var to = base + location.pathname + location.search + location.hash;
    try { location.replace(to); } catch (e) { location.href = to; }
  })();
</script>
</head>
<body>
<main>
  <h1>This page has moved</h1>
  <p>The organization was renamed. If you are not redirected automatically,
     visit <a href="$NEW_BASE/">$NEW_BASE/</a>.</p>
</main>
</body>
</html>
HTML

# One stub per deployed catalog entry.
count=0
while IFS=$'\t' read -r name url; do
  [[ -z "$name" || -z "$url" ]] && continue
  mkdir -p "$OUT_DIR/$name"
  emit_stub "$url" "$(printf '%s' "$name" | esc)" > "$OUT_DIR/$name/index.html"
  count=$((count + 1))
done < <(
  jq -r --arg base "$NEW_BASE" '
    .repos[]
    | . as $r
    | (if (has("deployedUrl") | not) then "\($base)/\($r.name)"
       elif .deployedUrl == null then empty
       else (.deployedUrl | rtrimstr("/")) end) as $u
    | "\($r.name)\t\($u)"
  ' "$CATALOG"
)

echo "Wrote $OUT_DIR"
echo "  index.html, 404.html, and $count per-repo stub(s)"
echo "  $OLD_HOST -> $NEW_BASE"
