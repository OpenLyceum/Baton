/**
 * Stable finding IDs shared by the conformance checkers (doc/conformance.md).
 *
 * A finding ID is `<source>/<probe>:<sim>:<token>`. The token names the offending file,
 * key or class, so one carve-out bullet that exempts several tokens still produces one
 * ID per token, and a ratchet can compare sets instead of counts.
 *
 * check-repo-compliance.sh computes the same token in Python; keep the two in step
 * (tests/test_conformance.py checks they agree).
 */
import { createHash } from "node:crypto";

const MAX_TOKEN = 96;

/** Lower-case slug with digit runs folded to "n", so counts and versions in a message don't churn the ID. */
export function findingToken(text) {
  const slug = String(text ?? "")
    .toLowerCase()
    .replace(/[0-9]+/g, "n")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (slug.length <= MAX_TOKEN) return slug || "none";
  const hash = createHash("sha1").update(slug).digest("hex").slice(0, 8);
  return `${slug.slice(0, MAX_TOKEN - 9).replace(/-+$/, "")}-${hash}`;
}

export function findingId(source, probe, sim, token) {
  return `${source}/${probe}:${sim}:${findingToken(token)}`;
}

/** A finding record as every checker emits it under --json. */
export function finding({ source, probe, sim, level, token, path = null, detail = "" }) {
  return {
    id: findingId(source, probe, sim, token),
    source,
    probe: `${source}/${probe}`,
    level,
    path,
    detail,
  };
}
