/**
 * Parse the bullets under a sim's AGENTS.md "## Compliance carve-outs" section.
 *
 * A bullet approves one or more tokens, named in backticks at its start:
 *   - `skill:drag-listener`, `src/foo.ts`: reason. (review: 2027-06, ref: #123)
 * The review date is optional until Phase 4 enforces the grammar (PLAN.md §7.4).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

const SECTION = /^## Compliance carve-outs?\s*$([\s\S]*?)(?=^## |(?![\s\S]))/gm;
const TEMPORARY = /(^|\s)#\d+\b|\/issues\/\d+|\b(pending|until|todo|temporary|migrate|follow-up)\b/i;

export function parseCarveOuts(text) {
  const bullets = [];
  for (const m of String(text ?? "").matchAll(SECTION)) {
    for (const raw of m[1].split(/\n(?=[-*] )/)) {
      const bullet = raw.trim();
      if (!/^[-*] /.test(bullet)) continue;
      const line = bullet.replace(/\s+/g, " ");
      const lead = line.match(/^[-*] +((?:`[^`]+`(?:\s*,\s*|\s+and\s+|\s*\/\s*)?)+)/);
      const tokens = lead ? [...lead[1].matchAll(/`([^`]+)`/g)].map((t) => t[1].trim()) : [];
      const reason = line.replace(/^[-*] +(`[^`]+`(,\s*`[^`]+`)*|\*\*[^*]+\*\*)/, "").replace(/^[\s:—–-]+/, "");
      const review = line.match(/\breview:\s*(\d{4}-\d{2})\b/)?.[1] ?? null;
      bullets.push({
        text: line.slice(0, 160),
        tokens,
        kind: TEMPORARY.test(line) ? "temporary" : "permanent",
        hasReason: reason.length >= 8,
        review,
      });
    }
  }
  return bullets;
}

export function readCarveOuts(simDir) {
  try {
    return parseCarveOuts(readFileSync(join(simDir, "AGENTS.md"), "utf8"));
  } catch {
    return [];
  }
}

/** A review month that has fully passed (YYYY-MM strictly before the current month). */
export function isExpired(review, now = new Date()) {
  if (!review) return false;
  const current = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  return review < current;
}
