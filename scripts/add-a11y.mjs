#!/usr/bin/env node
/**
 * add-a11y.mjs — audit (and optionally patch) OpenLyceum sims against
 * ACCESSIBILITY.md structural expectations.
 *
 * Usage (from Baton, or with FLEET_WORKSPACE set):
 *   node scripts/add-a11y.mjs                  # list gaps for every local sim
 *   node scripts/add-a11y.mjs --summary         # counts only
 *   node scripts/add-a11y.mjs CirculationLab    # one or more named sims
 *   node scripts/add-a11y.mjs --apply           # auto-fix safe pointer-only comments
 *   node scripts/add-a11y.mjs --json            # machine-readable
 *   node scripts/add-a11y.mjs --write-status    # refresh doc/a11y-fleet-status.md (+ .json)
 *
 * Auto-apply only rewrites DragListener comments that already name an alternate
 * keyboard path (slider / keyboard path) so skill-conformance's drag-listener
 * probe accepts them. It does not invent keyboard listeners or a11y strings.
 *
 * Status tracking: `--write-status` regenerates the live Open/Notes sections of
 * `doc/a11y-fleet-status.md` so agents can see what is still missing and what
 * pattern to enforce on new sims. The Remediation log below the generated block
 * is preserved across refreshes.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const BATON = resolve(HERE, "..");
const WORKSPACE = resolve(process.env.FLEET_WORKSPACE || join(BATON, ".."));
const STATUS_MD = join(BATON, "doc/a11y-fleet-status.md");
const STATUS_JSON = join(BATON, "doc/a11y-fleet-status.json");
const GENERATED_START = "<!-- BEGIN GENERATED: add-a11y.mjs --write-status -->";
const GENERATED_END = "<!-- END GENERATED: add-a11y.mjs --write-status -->";

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith("--")));
const names = args.filter((a) => !a.startsWith("--"));
const WANT_JSON = flags.has("--json");
const WANT_SUMMARY = flags.has("--summary");
const WANT_APPLY = flags.has("--apply");
const WANT_WRITE_STATUS = flags.has("--write-status");

/** Stable descriptions for gap ids — also the new-sim watch list. */
const GAP_TAXONOMY = {
  "not-cloned": "Sim cataloged but not checked out locally",
  "no-strings_en": "Missing src/i18n/strings_en.json",
  "missing-a11y-strings": 'No top-level "a11y" group and no nested/flat a11y* keys',
  "a11y-strings-nested-or-flat": 'a11y text exists but not under top-level "a11y" (ACCESSIBILITY.md)',
  "a11y-missing-screenSummary-keys": 'Top-level "a11y" lacks screenSummary / playArea keys',
  "no-screen-summary": "No *ScreenSummaryContent.ts and no ScreenSummaryContent wiring",
  "no-KeyboardHelpContent": "No *KeyboardHelpContent.ts under src/",
  "stub-keyboard-help": "Keyboard help is still the template stub (BasicActions only)",
  "pointer-drag-no-keyboard": "DragListener without in-file keyboard path or pointer-only comment",
  "no-a11y-StringManager-getter": "StringManager lacks getA11yStrings / *A11yStrings getter",
};

function catalogSims() {
  const out = execFileSync(join(HERE, "parse-repos.sh"), ["names", "--simulation"], {
    encoding: "utf8",
    cwd: BATON,
  });
  return out
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b));
}

function walkTs(dir, acc = []) {
  if (!existsSync(dir)) {
    return acc;
  }
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "dist" || name === "build") {
      continue;
    }
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) {
      walkTs(p, acc);
    } else if (name.endsWith(".ts")) {
      acc.push(p);
    }
  }
  return acc;
}

function stripComments(code) {
  return code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

const KEYBOARD_IN_FILE =
  /\b(KeyboardDragListener|RichDragListener|SoundRichDragListener|KeyboardListener|AccessibleSlider|AccessibleValueHandler)\b/;

function loadJson(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}

function hasScreenSummaryKeys(a11y) {
  if (!a11y || typeof a11y !== "object") {
    return false;
  }
  const blob = JSON.stringify(a11y);
  return blob.includes("screenSummary") || blob.includes("playArea");
}

function findFlatA11y(data, prefix = "") {
  const hits = [];
  if (!data || typeof data !== "object") {
    return hits;
  }
  for (const [k, v] of Object.entries(data)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (k === "a11y" || k.startsWith("a11y")) {
      hits.push(path);
    }
    if (v && typeof v === "object" && !Array.isArray(v)) {
      hits.push(...findFlatA11y(v, path));
    }
  }
  return hits;
}

/**
 * If a DragListener file already documents that a slider / keyboard path owns
 * arrows, ensure the comment contains the skill-conformance token "pointer-only".
 */
function ensurePointerOnlyComment(raw) {
  if (/pointer-only/i.test(raw)) {
    return { text: raw, changed: false };
  }
  // Prefer rewriting an existing explanatory comment that names the keyboard path.
  const patterns = [
    {
      re: /(\/\/\s*)(.*?\b(?:slider|KeyboardListener|AccessibleSlider)\b.*?\bkeyboard\b.*)/i,
      to: (_, lead, rest) => `${lead}Pointer-only: ${rest.replace(/^Pointer-only:\s*/i, "")}`,
    },
    {
      re: /(\/\/\s*)(.*?\bkeyboard path\b.*)/i,
      to: (_, lead, rest) => `${lead}Pointer-only: ${rest.replace(/^Pointer-only:\s*/i, "")}`,
    },
    {
      re: /(\/\*\*?[\s\S]*?)(\*\/)/,
      to: (full, body, end) => {
        if (!/\b(slider|keyboard path|AccessibleSlider|KeyboardListener)\b/i.test(body)) {
          return full;
        }
        if (/pointer-only/i.test(body)) {
          return full;
        }
        return `${body.trimEnd()}\n * Pointer-only: an equivalent keyboard path already exists elsewhere.\n ${end}`;
      },
    },
  ];
  for (const { re, to } of patterns) {
    if (re.test(raw)) {
      const next = raw.replace(re, to);
      if (next !== raw && /pointer-only/i.test(next)) {
        return { text: next, changed: true };
      }
    }
  }
  return { text: raw, changed: false };
}

function auditSim(sim) {
  const root = join(WORKSPACE, sim);
  const src = join(root, "src");
  const gaps = [];
  const notes = [];

  if (!existsSync(src)) {
    return { sim, gaps: ["not-cloned"], notes, applied: [] };
  }

  const enPath = join(src, "i18n", "strings_en.json");
  const en = loadJson(enPath);
  if (!en) {
    gaps.push({ id: "no-strings_en", detail: "src/i18n/strings_en.json missing or invalid" });
  } else if (!("a11y" in en)) {
    const nested = findFlatA11y(en);
    if (nested.length > 0) {
      gaps.push({
        id: "a11y-strings-nested-or-flat",
        detail: `a11y keys present but not at top-level "a11y": ${nested.slice(0, 5).join(", ")}`,
      });
    } else {
      gaps.push({ id: "missing-a11y-strings", detail: "no a11y string group in strings_en.json" });
    }
  } else if (!hasScreenSummaryKeys(en.a11y)) {
    // Some older sims keep screen summaries under a top-level "screenSummary" /
    // "voicing" group instead of nesting them in "a11y" (OscillationsAndChaos).
    if (hasScreenSummaryKeys(en.screenSummary) || hasScreenSummaryKeys(en.voicing)) {
      notes.push('screenSummary strings live outside the "a11y" group (wired; prefer a11y.screenSummary)');
    } else {
      gaps.push({
        id: "a11y-missing-screenSummary-keys",
        detail: 'top-level "a11y" lacks screenSummary / playArea keys (ACCESSIBILITY.md)',
      });
    }
  }

  const tsFiles = walkTs(src).map((p) => {
    const raw = readFileSync(p, "utf8");
    return { path: p, rel: relative(root, p).split("\\").join("/"), raw, code: stripComments(raw) };
  });
  const allCode = tsFiles.map((f) => f.code).join("\n");

  const hasSummaryFile = tsFiles.some((f) => /ScreenSummaryContent\.ts$/.test(f.rel));
  const hasSummaryWiring =
    /screenSummaryContent\s*:/.test(allCode) ||
    /new\s+ScreenSummaryContent\s*\(/.test(allCode) ||
    /createScreenSummaryContent\s*\(/.test(allCode) ||
    /extends\s+ScreenSummaryContent\b/.test(allCode);
  if (!hasSummaryFile && !hasSummaryWiring) {
    gaps.push({ id: "no-screen-summary", detail: "no *ScreenSummaryContent.ts and no ScreenSummaryContent wiring" });
  } else if (!hasSummaryFile && hasSummaryWiring) {
    notes.push("screen summary wired inline (ok for compliance; template prefers *ScreenSummaryContent.ts)");
  }

  const kbFiles = tsFiles.filter((f) => /KeyboardHelpContent\.ts$/.test(f.rel));
  if (kbFiles.length === 0) {
    gaps.push({ id: "no-KeyboardHelpContent", detail: "no *KeyboardHelpContent.ts under src/" });
  } else {
    for (const f of kbFiles) {
      // Template stub = only BasicActions (empty right column). Custom create*KeyboardHelpSection
      // factories and the stock Slider/Time/Combo/Move sections count as real content.
      const hasRich =
        /SliderControlsKeyboardHelpSection|TimeControlsKeyboardHelpSection|ComboBoxKeyboardHelpSection|MoveDraggableItemsKeyboardHelpSection|fromHotkeyData|KeyboardHelpSectionRow|create\w+KeyboardHelpSection\s*\(|new\s+(?!BasicActions)\w*KeyboardHelpSection\b/.test(
          f.code,
        );
      const hasBasic = /BasicActionsKeyboardHelpSection/.test(f.code);
      if (hasBasic && !hasRich) {
        gaps.push({
          id: "stub-keyboard-help",
          detail: f.rel,
        });
      }
    }
  }

  const applied = [];
  const dragFiles = tsFiles.filter((f) => /\bnew\s+DragListener\b/.test(f.code));
  for (const f of dragFiles) {
    const hasKb = KEYBOARD_IN_FILE.test(f.code);
    const hasPointerOnly = /pointer-only/i.test(f.raw);
    if (hasKb || hasPointerOnly) {
      continue;
    }
    if (WANT_APPLY) {
      const { text, changed } = ensurePointerOnlyComment(f.raw);
      if (changed) {
        writeFileSync(f.path, text, "utf8");
        applied.push(f.rel);
        notes.push(`applied pointer-only comment in ${f.rel}`);
        continue;
      }
    }
    gaps.push({
      id: "pointer-drag-no-keyboard",
      detail: `${f.rel} — DragListener with no keyboard listener in-file and no pointer-only comment`,
    });
  }

  const sm = tsFiles.find((f) => f.rel === "src/i18n/StringManager.ts");
  if (sm && !/getA11yStrings|get\w*A11yStrings/.test(sm.code)) {
    gaps.push({ id: "no-a11y-StringManager-getter", detail: "StringManager has no *A11yStrings getter" });
  }

  return { sim, gaps, notes, applied };
}

function gapId(g) {
  return typeof g === "string" ? g : g.id;
}

function gapDetail(g) {
  return typeof g === "string" ? g : g.detail;
}

function countGaps(results) {
  const counts = new Map();
  for (const r of results) {
    for (const g of r.gaps) {
      const id = gapId(g);
      counts.set(id, (counts.get(id) || 0) + 1);
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

function buildGeneratedMarkdown(results, withGaps) {
  const today = new Date().toISOString().slice(0, 10);
  const counts = countGaps(results);
  const withNotes = results.filter((r) => r.notes.length > 0 && r.gaps.length === 0);
  const lines = [];
  lines.push(GENERATED_START);
  lines.push("");
  lines.push(`_Last refreshed ${today} by \`node scripts/add-a11y.mjs --write-status\`._`);
  lines.push("");
  lines.push(`Audited **${results.length}** local sims · **${withGaps.length}** with gaps · **${withNotes.length}** notes-only.`);
  lines.push("");
  lines.push("### Gap counts");
  lines.push("");
  if (counts.length === 0) {
    lines.push("_None._");
  } else {
    lines.push("| Count | Id | What it means |");
    lines.push("|---:|---|---|");
    for (const [id, n] of counts) {
      lines.push(`| ${n} | \`${id}\` | ${GAP_TAXONOMY[id] ?? "_see audit detail_"} |`);
    }
  }
  lines.push("");
  lines.push("### Open gaps (by sim)");
  lines.push("");
  if (withGaps.length === 0) {
    lines.push("_None — fleet clear on structural probes._");
  } else {
    for (const r of withGaps) {
      lines.push(`- **${r.sim}**`);
      for (const g of r.gaps) {
        lines.push(`  - \`${gapId(g)}\` — ${gapDetail(g)}`);
      }
    }
  }
  lines.push("");
  lines.push("### Soft notes (not gaps)");
  lines.push("");
  lines.push("These pass compliance but diverge from the preferred template shape — watch when touching the sim or forking a new one from it.");
  lines.push("");
  if (withNotes.length === 0) {
    lines.push("_None._");
  } else {
    for (const r of withNotes) {
      lines.push(`- **${r.sim}** — ${r.notes.join("; ")}`);
    }
  }
  lines.push("");
  lines.push(GENERATED_END);
  return `${lines.join("\n")}\n`;
}

function defaultStatusDocument(generated) {
  return `# Fleet accessibility status

Living inventory of structural a11y gaps across OpenLyceum SceneryStack sims.
Convention: [\`ACCESSIBILITY.md\`](../ACCESSIBILITY.md). Auditor: [\`scripts/add-a11y.mjs\`](../scripts/add-a11y.mjs).

Refresh the live sections anytime:

\`\`\`bash
cd Baton && npm run a11y:status
# or: node scripts/add-a11y.mjs --write-status
\`\`\`

Also writes \`doc/a11y-fleet-status.json\` (machine-readable; same snapshot).

## Gap taxonomy (what new sims must not ship)

| Id | Meaning | Fix pattern |
|---|---|---|
| \`missing-a11y-strings\` | No a11y strings | Add top-level \`"a11y"\` in every \`strings_*.json\` (template shape) |
| \`a11y-strings-nested-or-flat\` | a11y text not under top-level \`a11y\` | Move keys; keep en/es/fr parity; update StringManager |
| \`a11y-missing-screenSummary-keys\` | \`a11y\` lacks screenSummary/playArea | Add \`a11y.screenSummary.{playArea,controlArea,interactionHint}\` |
| \`no-a11y-StringManager-getter\` | No \`getA11yStrings\` / \`*A11yStrings\` | Expose \`stringProperties.a11y\` via a getter |
| \`no-screen-summary\` | Summary unwired | Add \`*ScreenSummaryContent.ts\` + \`screenSummaryContent\` option |
| \`no-KeyboardHelpContent\` | No \`?\` dialog content | Add \`*KeyboardHelpContent.ts\` + \`createKeyboardHelpNode\` |
| \`stub-keyboard-help\` | Template BasicActions-only dialog | Add Slider/Time/Combo/Move sections or \`fromHotkeyData\` / \`create*KeyboardHelpSection\` |
| \`pointer-drag-no-keyboard\` | Pointer drag, no keyboard path documented | Prefer \`RichDragListener\` / \`KeyboardDragListener\`, or \`AccessibleSlider\`, or a **pointer-only** comment naming the slider/hotkey path |

New sims forked from \`SceneryStackTemplate\` start with the right files — replace the keyboard-help **stub** and fill real \`a11y\` copy before release. Run \`npm run a11y:audit -- <Sim>\` from Baton before the a11y PR.

${generated}
## Remediation log

Hand-maintained. Newest first. Do not put this inside the generated markers above.

### 2026-12-14 — structural sweep (Cursor + Codex + Claude)

| Sim | Change |
|---|---|
| CirculationLab | \`pointer-only\` comment on Stokes view-orbit \`DragListener\` (slider owns keys) |
| ContourExplorer | \`pointer-only\` on Explore direction grip + Surface orbit drag |
| LinearTransformations | \`pointer-only\` on Eigen direction grip |
| ElectronConfiguration | Restructured \`a11y\` → \`screenSummary\` + \`currentDetails\`; added \`getA11yStrings()\` |
| ParticleZoo | Hadron Builder keyboard help: palette Enter/Space section (was BasicActions stub) |
| Resonance | _(Codex)_ normalize nested \`resonance.a11y\` → top-level \`a11y\` |
| RootFinding | _(Codex)_ promote flat \`a11yControls\`/\`a11yHint\` → top-level \`a11y\` + \`getA11yStrings()\` |
| SpectroscopyLab / TransitHunter / VernierScales | _(Codex)_ replace remaining keyboard-help stubs |
| DoubleIntegralBuilder / Lasers / LimitExplorer / MeanValueTheorem / QuantumPotential | _(Claude)_ extract dedicated \`*ScreenSummaryContent.ts\` where summaries were inline |

Tooling added: \`scripts/add-a11y.mjs\`, \`npm run a11y:audit\` / \`a11y:apply\` / \`a11y:status\`.
`;
}

function writeStatus(results, withGaps) {
  const generated = buildGeneratedMarkdown(results, withGaps);
  const payload = {
    generatedAt: new Date().toISOString(),
    workspace: WORKSPACE,
    audited: results.length,
    withGaps: withGaps.length,
    gapCounts: Object.fromEntries(countGaps(results)),
    taxonomy: GAP_TAXONOMY,
    results: results.map((r) => ({
      sim: r.sim,
      gaps: r.gaps,
      notes: r.notes,
    })),
  };
  writeFileSync(STATUS_JSON, `${JSON.stringify(payload, null, 2)}\n`, "utf8");

  let next;
  if (existsSync(STATUS_MD)) {
    const prev = readFileSync(STATUS_MD, "utf8");
    if (prev.includes(GENERATED_START) && prev.includes(GENERATED_END)) {
      next = prev.replace(
        new RegExp(`${GENERATED_START}[\\s\\S]*?${GENERATED_END}\\n?`),
        generated,
      );
    } else {
      next = defaultStatusDocument(generated);
    }
  } else {
    next = defaultStatusDocument(generated);
  }
  writeFileSync(STATUS_MD, next.endsWith("\n") ? next : `${next}\n`, "utf8");
  console.log(`Wrote ${relative(BATON, STATUS_MD)} and ${relative(BATON, STATUS_JSON)}`);
}

const sims = names.length > 0 ? names : catalogSims().filter((s) => existsSync(join(WORKSPACE, s, "src")));
const results = sims.map(auditSim);
const withGaps = results.filter((r) => r.gaps.length > 0);

if (WANT_WRITE_STATUS) {
  writeStatus(results, withGaps);
  process.exit(withGaps.length > 0 ? 1 : 0);
}

if (WANT_JSON) {
  console.log(JSON.stringify({ workspace: WORKSPACE, taxonomy: GAP_TAXONOMY, results }, null, 2));
  process.exit(withGaps.length > 0 ? 1 : 0);
}

if (WANT_SUMMARY) {
  console.log(`Audited ${results.length} sims; ${withGaps.length} with gaps.`);
  for (const [id, n] of countGaps(results)) {
    console.log(`  ${n}\t${id}`);
  }
  const applied = results.flatMap((r) => r.applied);
  if (applied.length) {
    console.log(`Applied pointer-only comments in ${applied.length} file(s).`);
  }
  process.exit(withGaps.length > 0 ? 1 : 0);
}

console.log(`OpenLyceum a11y audit (${WANT_APPLY ? "apply" : "report"}) — workspace ${WORKSPACE}`);
console.log(`Sims: ${results.length}; with gaps: ${withGaps.length}\n`);

for (const r of results) {
  if (r.gaps.length === 0 && r.notes.length === 0 && r.applied.length === 0) {
    continue;
  }
  const mark = r.gaps.length ? "⚠️ " : "ℹ️ ";
  console.log(`${mark}${r.sim}`);
  for (const g of r.gaps) {
    console.log(`   gap  ${gapId(g)}  ${gapDetail(g)}`);
  }
  for (const n of r.notes) {
    console.log(`   note ${n}`);
  }
  for (const a of r.applied) {
    console.log(`   fix  pointer-only → ${a}`);
  }
}

if (withGaps.length === 0) {
  console.log(WANT_APPLY ? "No remaining gaps after apply." : "No structural a11y gaps found.");
}

process.exit(withGaps.length > 0 ? 1 : 0);
