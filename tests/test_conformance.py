"""Phase 2 conformance: finding IDs, carve-out parsing, shaped probes, levels, and the report."""
import json
import os
from pathlib import Path
import subprocess
import tempfile
import textwrap
import unittest

BATON = Path(__file__).resolve().parents[1]


def node(script):
    """Run an ES module snippet from Baton's scripts/ directory and return its parsed JSON stdout."""
    result = subprocess.run(
        ["node", "--input-type=module", "-e", script],
        cwd=BATON / "scripts", capture_output=True, text=True, check=True,
    )
    return json.loads(result.stdout)


CATALOG = {
    "organization": "OpenLyceum",
    "repos": [{
        "name": "Demo", "displayName": "Demo Sim", "isSimulation": True, "framework": "SceneryStack",
        "status": "active", "lineage": "phet-port", "upstream": {"org": "PhET"}, "screens": [{"id": "demo"}],
    }],
}

SCREEN_OPTIONS = """\
      name: screenNames.demoStringProperty,
      tandem: Tandem.ROOT.createTandem("demoScreen"),
      backgroundColorProperty: DemoColors.backgroundColorProperty,
      createKeyboardHelpNode: () => new DemoKeyboardHelpContent(),
"""

SIM = {
    "package.json": json.dumps({
        "name": "demo", "license": "AGPL-3.0-or-later",
        "scripts": {"dev": "vite", "test": "vitest run"}, "openlyceum": {"template": "abc"},
    }),
    "src/main.ts": textwrap.dedent("""\
        import "./brand.js";
        import { onReadyToLaunch, PreferencesModel, Sim } from "scenerystack/sim";
        import { Tandem } from "scenerystack/tandem";
        import { DemoScreen } from "./demo/DemoScreen.js";
        import { StringManager } from "./i18n/StringManager.js";

        onReadyToLaunch(() => {
          const screenNames = StringManager.getInstance().getScreenNames();
          const screens = [
            new DemoScreen({
        __OPTIONS__    }),
          ];
          const sim = new Sim(titleProperty, screens, {
            preferencesModel: new PreferencesModel({
              visualOptions: { supportsProjectorMode: true, supportsInteractiveHighlights: true },
              localizationOptions: { supportsDynamicLocale: true },
            }),
          });
          sim.start();
        });
        """).replace("__OPTIONS__", SCREEN_OPTIONS),
    "src/demo/DemoScreen.ts": textwrap.dedent("""\
        import { optionize } from "scenerystack/phet-core";
        import { Screen } from "scenerystack/sim";
        import { DemoModel } from "./model/DemoModel.js";
        import { DemoScreenView } from "./view/DemoScreenView.js";

        export class DemoScreen extends Screen<DemoModel, DemoScreenView> {
          public constructor(providedOptions: DemoScreenOptions) {
            const options = optionize<DemoScreenOptions, SelfOptions, ScreenOptions>()({}, providedOptions);
            super(() => new DemoModel(), (model) => new DemoScreenView(model), options);
          }
        }
        """),
    "src/demo/model/DemoModel.ts": "export class DemoModel {\n  public reset(): void {}\n}\n",
    "src/demo/view/DemoScreenView.ts": textwrap.dedent("""\
        import { ScreenView } from "scenerystack/sim";
        import { VBox } from "scenerystack/scenery";
        import { Checkbox } from "scenerystack/sun";

        export class DemoScreenView extends ScreenView {
          public constructor(model: DemoModel) {
            super({ screenSummaryContent: new DemoScreenSummaryContent(model) });
            const box = new VBox({ accessibleHelpText: h });
            box.addAccessibleContextResponse(r);
          }
        }
        """),
    "src/demo/view/DemoKeyboardHelpContent.ts": "export const s = new SliderControlsKeyboardHelpSection();\n",
    "src/init.ts": textwrap.dedent("""\
        import { init, madeWithSceneryStackSplashDataURI } from "scenerystack/init";
        import { version } from "../package.json";

        init({
          name: "demo",
          availableLocales: ["en"],
          version,
          brand: "made-with-scenerystack",
          locale: "en",
          splashDataURI: madeWithSceneryStackSplashDataURI,
          allowLocaleSwitching: true,
          colorProfiles: ["default", "projector"],
        });
        """),
    "src/i18n/StringManager.ts": textwrap.dedent("""\
        import { LocalizedString } from "scenerystack/chipper";
        import strings_en from "./strings_en.json";

        const StringsProperties = LocalizedString.getNestedStringProperties({ en: strings_en });
        """),
    "src/i18n/strings_en.json": json.dumps({"a11y": {
        "demo": {"screenSummary": {"playArea": "Play.", "controlArea": "Controls.", "interactionHint": "Hint."}},
        "common": {},
    }}),
    "src/preferences/DemoPreferencesModel.ts": textwrap.dedent("""\
        export class DemoPreferencesModel {
          public constructor() {
            demo.register("DemoPreferencesModel", DemoPreferencesModel);
          }
          public reset(): void {}
        }
        """),
    "src/preferences/DemoPreferencesNode.ts": "export const node = new Checkbox(property, label);\n",
    "sim.config.json": json.dumps({"title": "Demo Sim", "shortName": "Demo"}),
    "README.md": textwrap.dedent("""\
        # Demo Sim

        ## Features

        - Demonstrates things. Live demo: https://openlyceum.github.io/Demo/

        ## Quick Start

        Requires Node 26.

        ## Scripts

        | Command | What it does |
        |---|---|
        | `npm run dev` | Dev server |
        | `npm test` | Unit tests |

        ## Tech Stack

        SceneryStack.

        ## License

        GNU Affero General Public License v3.0 or later.

        ## Contributing

        See the org guide.
        """),
    "AGENTS.md": textwrap.dedent("""\
        # Demo Sim

        ## Project

        A demo.

        ## Key files

        - `src/main.ts`

        ## Accessibility

        Every control has an accessible name and a context response.

        ## Compliance carve-outs

        - `connectSrc`: talks to the demo telemetry endpoint. (review: 2099-01)

        ## Testing

        `tests/demo/DemoModel.test.ts` covers the model.
        """),
    "CREDITS.md": "# Credits — Demo Sim\n\nAdapted from a PhET Interactive Simulations original.\n",
    "tests/demo/DemoModel.test.ts": textwrap.dedent("""\
        import { describe, it } from "vitest";
        import { DemoModel } from "../../src/demo/model/DemoModel.js";

        describe("DemoModel", () => {
          it("resets", () => new DemoModel().reset());
        });
        """),
    "tests/soak/headless.soak.ts": "const screens = [new DemoScreen({ tandem })];\n",
}


class ShapedProbeTests(unittest.TestCase):
    """Each shaped probe follows on a fully wired sim and reports a gap for one broken detail."""

    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        root = Path(self.directory.name)
        self.sim = root / "Demo"
        self.catalog = root / "repos.json"
        self.catalog.write_text(json.dumps(CATALOG))
        self.write(SIM)

    def write(self, files):
        for rel, text in files.items():
            path = self.sim / rel
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text)

    def edit(self, rel, old, new):
        path = self.sim / rel
        text = path.read_text()
        self.assertIn(old, text)
        path.write_text(text.replace(old, new))

    def probes(self):
        result = subprocess.run(
            ["node", str(BATON / "scripts/check-skill-conformance.mjs"), "--json", "--dir", str(self.sim)],
            capture_output=True, text=True, check=False, env={**os.environ, "FLEET_CATALOG": str(self.catalog)},
        )
        return {p["id"]: p for p in json.loads(result.stdout)[0]["probes"]}

    def assertGap(self, probe, fragment):
        p = self.probes()[probe]
        self.assertEqual(p["status"], "gap", p)
        self.assertIn(fragment, p["detail"])
        self.assertTrue(p["findingId"].startswith(f"skill/{probe}:Demo:"), p["findingId"])

    def test_wired_sim_follows_every_shaped_probe(self):
        probes = self.probes()
        shaped = ["shell-main", "shell-init", "shell-i18n", "shell-preferences", "shell-screens",
                  "catalog-screens", "sim-config", "docs-readme", "docs-agents", "docs-credits", "test-floor"]
        self.assertEqual({k: probes[k]["status"] for k in shaped}, {k: "follow" for k in shaped})
        self.assertTrue(all(probes[k]["level"] == "warn" for k in shaped))

    def test_shell_main_needs_the_template_preference_flags(self):
        self.edit("src/main.ts", "supportsDynamicLocale: true", "supportsDynamicLocale: false")
        self.assertGap("shell-main", "supportsDynamicLocale")

    def test_shell_main_needs_a_tandem_per_screen(self):
        self.edit("src/main.ts", '      tandem: Tandem.ROOT.createTandem("demoScreen"),\n', "")
        self.assertGap("shell-main", "has no tandem")

    def test_shell_init_rejects_flags_outside_the_allowed_list(self):
        self.edit("src/init.ts", "  version,\n", "  version,\n  supportsPanAndZoom: true,\n")
        self.assertGap("shell-init", "supportsPanAndZoom")

    def test_shell_i18n_flags_locale_disagreement(self):
        self.write({"src/i18n/strings_fr.json": "{}"})
        self.assertGap("shell-i18n", "locale sets disagree")

    def test_shell_i18n_flags_non_standard_a11y_siblings(self):
        self.write({"src/i18n/strings_en.json": json.dumps({"a11y": {
            "demo": {"screenSummary": {"playArea": "p", "controlArea": "c", "interactionHint": "h"}},
            "sliders": {},
        }})})
        self.assertGap("shell-i18n", "non-standard a11y siblings: sliders")

    def test_shell_preferences_flags_an_empty_panel(self):
        self.write({"src/preferences/DemoPreferencesNode.ts": "export const node = new Text(title);\n"})
        self.assertGap("shell-preferences", "has no preference control")

    def test_shell_screens_needs_keyboard_help(self):
        self.edit("src/main.ts", "      createKeyboardHelpNode: () => new DemoKeyboardHelpContent(),\n", "")
        self.assertGap("shell-screens", "no createKeyboardHelpNode")

    def test_catalog_screens_must_match_main(self):
        catalog = json.loads(json.dumps(CATALOG))
        catalog["repos"][0]["screens"] = [{"id": "demo"}, {"id": "lab"}]
        self.catalog.write_text(json.dumps(catalog))
        self.assertGap("catalog-screens", "in the catalog, not main.ts: lab")

    def test_sim_config_permissions_need_a_carve_out(self):
        self.write({"sim.config.json": json.dumps({"title": "Demo Sim", "shortName": "Demo", "allowPermissions": ["camera"]})})
        self.assertGap("sim-config", "allowPermissions is non-empty without a carve-out")

    def test_sim_config_accepts_carved_out_connect_src(self):
        self.write({"sim.config.json": json.dumps({"title": "Demo Sim", "shortName": "Demo", "connectSrc": ["https://x"]})})
        self.assertEqual(self.probes()["sim-config"]["status"], "follow")

    def test_docs_readme_scripts_table_must_match_package_json(self):
        self.edit("README.md", "| `npm test` | Unit tests |\n", "")
        self.assertGap("docs-readme", "Scripts table lacks: test")

    def test_docs_readme_license_must_say_or_later(self):
        self.edit("README.md", "v3.0 or later.", "v3.0.")
        self.assertGap("docs-readme", "License section disagrees")

    def test_docs_agents_flags_the_testing_stub(self):
        self.edit("AGENTS.md", "`tests/demo/DemoModel.test.ts` covers the model.",
                  "Add sim-specific unit tests under `tests/` as physics and UI logic land.")
        self.assertGap("docs-agents", "Testing is the boilerplate stub")

    def test_docs_credits_flags_template_leftovers(self):
        self.write({"CREDITS.md": "# Credits — SceneryStackTemplate\n\nPhET.\n"})
        self.assertGap("docs-credits", "SceneryStackTemplate")

    def test_docs_credits_needs_upstream_credit(self):
        self.write({"CREDITS.md": "# Credits — Demo Sim\n\nWritten from scratch.\n"})
        self.assertGap("docs-credits", "no upstream credit")

    def test_test_floor_soak_screens_must_match_main(self):
        self.write({"tests/soak/headless.soak.ts": "const screens = [new OtherScreen({ tandem })];\n"})
        self.assertGap("test-floor", "headless soak screens")

    def test_test_floor_needs_a_model_test(self):
        (self.sim / "tests/demo/DemoModel.test.ts").unlink()
        self.assertGap("test-floor", "no executable unit test")


class FindingIdTests(unittest.TestCase):
    def test_js_tokens(self):
        out = node(
            'import { findingToken, findingId } from "./lib/findings.mjs";'
            'console.log(JSON.stringify([findingToken("Missing src/Foo2Bar.ts (12 files)"), findingToken(""),'
            ' findingToken("x".repeat(200)).length, findingId("drift", "differs", "Demo", "src/a.ts")]));'
        )
        self.assertEqual(out[0], "missing-src-foonbar-ts-n-files")
        self.assertEqual(out[1], "none")
        self.assertEqual(out[2], 96)
        self.assertEqual(out[3], "drift/differs:Demo:src-a-ts")

    def test_compliance_ids_match_the_js_token(self):
        with tempfile.TemporaryDirectory() as tmp:
            sim = Path(tmp) / "Bare"
            (sim / "src").mkdir(parents=True)
            (sim / "src/main.ts").write_text('import "./other.js";\n')
            (sim / "LICENSE").write_text("x\n")
            result = subprocess.run(
                ["bash", str(BATON / "scripts/check-repo-compliance.sh"), "--local", "--json", str(sim)],
                capture_output=True, text=True, check=False,
            )
            report = json.loads(result.stdout)
        self.assertEqual(report["result"], "fail")
        self.assertEqual(report["sim"], "Bare")
        findings = report["findings"]
        self.assertTrue(any(f["probe"] == "compliance/org-defaults" for f in findings))
        details = json.dumps([f["detail"] for f in findings])
        tokens = node(
            'import { findingToken } from "./lib/findings.mjs";'
            f"console.log(JSON.stringify({details}.map(findingToken)));"
        )
        for f, token in zip(findings, tokens):
            self.assertEqual(f["id"], f"{f['probe']}:Bare:{token}")
        self.assertEqual(len({f["id"] for f in findings}), len(findings))


class CarveOutTests(unittest.TestCase):
    def test_parsing_and_expiry(self):
        out = node(
            'import { parseCarveOuts, isExpired } from "./lib/carve-outs.mjs";'
            'const md = "## Compliance carve-outs\\n\\n- `skill:drag-listener`, `src/a.ts`: reason here. (review: 2026-01, ref: #12)\\n'
            '- `knip.json`: permanent configuration choice.\\n\\n## Testing\\n\\n- `not-a-carve-out`: ignored.\\n";'
            "const b = parseCarveOuts(md);"
            'const now = new Date("2026-06-15T00:00:00Z");'
            "console.log(JSON.stringify({ b, expired: b.map((x) => isExpired(x.review, now)),"
            ' sameMonth: isExpired("2026-06", now) }));'
        )
        self.assertEqual(len(out["b"]), 2)
        self.assertEqual(out["b"][0]["tokens"], ["skill:drag-listener", "src/a.ts"])
        self.assertEqual(out["b"][0]["review"], "2026-01")
        self.assertEqual(out["b"][0]["kind"], "temporary")
        self.assertEqual(out["b"][1]["kind"], "permanent")
        self.assertEqual(out["expired"], [True, False])
        self.assertFalse(out["sameMonth"])


LEVEL_CASES = r"""
import { levelOf } from "./conformance-score.mjs";
const ok = { status: "pass" };
const base = () => ({
  sources: { compliance: ok, drift: ok, skill: { status: "pass", unknownProbes: [] }, carveOuts: ok, leakInventory: ok },
  findings: [], carveOuts: [], leakGaps: [], templateStamp: "s", expectedStamp: "s",
});
const warn = { source: "skill", level: "warn", id: "skill/x:D:t" };
const fail = { source: "skill", level: "fail", id: "skill/y:D:t" };
const with_ = (f) => { const r = base(); f(r); return levelOf(r).level; };
console.log(JSON.stringify({
  clean: with_(() => {}),
  complianceFail: with_((r) => { r.sources.compliance = { status: "fail" }; }),
  complianceMissing: with_((r) => { delete r.sources.compliance; }),
  drift: with_((r) => { r.sources.drift = { status: "fail" }; }),
  driftError: with_((r) => { r.sources.drift = { status: "error" }; }),
  driftErrorButFailGap: with_((r) => { r.sources.drift = { status: "error" }; r.findings.push(fail); }),
  failGap: with_((r) => r.findings.push(fail)),
  warnGap: with_((r) => r.findings.push(warn)),
  complianceWarn: with_((r) => { r.sources.compliance = { status: "warn" }; r.findings.push({ ...warn, source: "compliance" }); }),
  unknownProbe: with_((r) => { r.sources.skill.unknownProbes = ["shell-main"]; }),
  expired: with_((r) => r.carveOuts.push({ expired: true })),
  unread: with_((r) => r.carveOuts.push({ expired: false, unread: true })),
  leak: with_((r) => r.leakGaps.push("Foo")),
  stale: with_((r) => { r.templateStamp = "old"; }),
  leakUnknown: with_((r) => { r.sources.leakInventory = { status: "error" }; }),
}));
"""


class LevelTests(unittest.TestCase):
    def test_levels(self):
        self.assertEqual(node(LEVEL_CASES), {
            "clean": "L3", "complianceFail": "L0", "complianceMissing": "unknown", "drift": "L1",
            "driftError": "unknown", "driftErrorButFailGap": "L1", "failGap": "L1", "warnGap": "L2",
            "complianceWarn": "L2", "unknownProbe": "L2", "expired": "L2", "unread": "L2", "leak": "L2", "stale": "L2",
            "leakUnknown": "L2",
        })


REPORT_CASES = r"""
import { mergeReport, issuePlan, parseGithubCheck, renderHtml, summaryMarkdown } from "./conformance-report.mjs";
const catalog = { organization: "OpenLyceum", repos: [
  { name: "A", isSimulation: true, status: "active" },
  { name: "B", isSimulation: true, status: "active" },
  { name: "C", isSimulation: true, status: "active" },
  { name: "D", isSimulation: true, status: "draft", private: true },
  { name: "E", isSimulation: true, status: "active" },
] };
const now = new Date("2026-12-20T12:00:00Z");
const recent = "2026-12-18T00:00:00Z";
const ok = { status: "pass" };
const score = (sim, over = {}) => ({
  sim, sha: "abc", generatedAt: recent, templateStamp: "s", expectedStamp: "s",
  sources: { compliance: ok, drift: ok, skill: { status: "pass", unknownProbes: [] }, carveOuts: ok, leakInventory: ok },
  findings: [], carveOuts: [], leakGaps: [], ...over,
});
const scores = [
  score("A"),
  score("B", { sources: { ...score("B").sources, compliance: { status: "fail" } },
               findings: [{ id: "compliance/x:B:t", source: "compliance", level: "fail", detail: "broken" }] }),
  score("C", { generatedAt: "2026-11-01T00:00:00Z" }),
  score("D"),
];
const health = [
  { sim: "A", generatedAt: recent, status: "pass", steps: {} },
  { sim: "B", generatedAt: recent, status: "pass", steps: {} },
  { sim: "E", generatedAt: recent, status: "fail", steps: { build: "fail" } },
];
const settings = parseGithubCheck("A: DRIFT\n  - has_wiki: want false, got true\nB: ok\nE: DRIFT\n  - PERMISSION: admin read needed\n\nok=1 drift=2 errors=0 total=3 mode=check\n");
const metadata = parseGithubCheck("ok=4 diff=0 errors=0 total=4 mode=check\n");
const records = mergeReport({ catalog, scores, health, metadata, settings, now });
const plan = Object.fromEntries(issuePlan(records).map((p) => [p.sim, p.action]));
const by = Object.fromEntries(records.map((r) => [r.sim, r]));
const html = renderHtml(records, { generatedAt: now.toISOString() });
console.log(JSON.stringify({
  sims: records.map((r) => r.sim),
  levels: Object.fromEntries(records.map((r) => [r.sim, r.level])),
  health: Object.fromEntries(records.map((r) => [r.sim, r.health.status])),
  plan,
  aSettings: by.A.sources.githubSettings.status,
  aFindingIds: by.A.findings.map((f) => f.id),
  eSettings: by.E.sources.githubSettings.status,
  noGithub: mergeReport({ catalog, scores, health, metadata: null, settings: null, now })[0].sources.githubSettings.status,
  bodyHasFinding: issuePlan(records).find((p) => p.sim === "B").body.includes("compliance/x:B:t"),
  htmlEscapes: renderHtml([{ ...records[0], sim: "<x>" }], {}).includes("&lt;x&gt;"),
  htmlRows: (html.match(/<tr data-level=/g) || []).length,
  summary: summaryMarkdown(records, "now").includes("| B | L0 | pass | 1 | 0 | 0 |"),
}));
"""


class ReportTests(unittest.TestCase):
    def test_merge_issue_plan_and_rendering(self):
        out = node(REPORT_CASES)
        self.assertEqual(out["sims"], ["A", "B", "C", "E"])  # drafts/private never reach the public report
        self.assertEqual(out["levels"], {"A": "L2", "B": "L0", "C": "unknown", "E": "unknown"})
        self.assertEqual(out["health"], {"A": "pass", "B": "pass", "C": "unknown", "E": "fail"})
        self.assertEqual(out["plan"], {"A": "close", "B": "open", "C": "keep", "E": "open"})
        self.assertEqual(out["aSettings"], "warn")
        self.assertEqual(out["aFindingIds"], ["github/settings:A:has-wiki-want-false-got-true"])
        self.assertEqual(out["eSettings"], "error")
        self.assertEqual(out["noGithub"], "unknown")
        self.assertTrue(out["bodyHasFinding"])
        self.assertTrue(out["htmlEscapes"])
        self.assertEqual(out["htmlRows"], 4)
        self.assertTrue(out["summary"])

    def test_cli_writes_all_outputs_and_placeholder(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "report"
            subprocess.run(["node", str(BATON / "scripts/conformance-report.mjs"), "--out", str(out)], check=True, capture_output=True)
            self.assertEqual(sorted(p.name for p in out.iterdir()), ["conformance.html", "conformance.json", "issues.json", "summary.md"])
            records = json.loads((out / "conformance.json").read_text())["records"]
            self.assertTrue(records and all(r["level"] == "unknown" for r in records))
            self.assertTrue(all(i["action"] == "keep" for i in json.loads((out / "issues.json").read_text())))
            placeholder = Path(tmp) / "pages"
            subprocess.run(["node", str(BATON / "scripts/conformance-report.mjs"), "--placeholder", "--out", str(placeholder)], check=True, capture_output=True)
            self.assertIn("No conformance data", (placeholder / "conformance.html").read_text())

    def test_issue_sync_dry_run_uses_only_read_calls(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "report").mkdir()
            (root / "report/issues.json").write_text(json.dumps([
                {"sim": "A", "action": "open", "title": "conformance: A", "body": "broken"},
                {"sim": "B", "action": "close", "title": "conformance: B", "body": None},
                {"sim": "C", "action": "open", "title": "conformance: C", "body": "new"},
            ]))
            (root / "report/summary.md").write_text("summary\n")
            bin_dir = root / "bin"
            bin_dir.mkdir()
            log = root / "gh.log"
            gh = bin_dir / "gh"
            gh.write_text(textwrap.dedent(f"""\
                #!/usr/bin/env bash
                echo "$*" >> {log}
                case "$*" in
                  *fleet-conformance-summary*) echo '[]' ;;
                  "issue list"*) echo '[{{"number": 7, "title": "conformance: A"}}, {{"number": 8, "title": "conformance: B"}}]' ;;
                  *) exit 1 ;;
                esac
                """))
            gh.chmod(0o755)
            result = subprocess.run(
                ["bash", str(BATON / "scripts/sync-conformance-issues.sh"), str(root / "report")],
                capture_output=True, text=True, check=True, env={**os.environ, "PATH": f"{bin_dir}:{os.environ['PATH']}"},
            )
            calls = log.read_text().splitlines()
        self.assertTrue(all(c.startswith("issue list") for c in calls), calls)
        self.assertIn("dry-run: gh issue edit 7", result.stdout)
        self.assertIn("dry-run: gh issue close 8", result.stdout)
        self.assertIn("dry-run: gh issue create --repo OpenLyceum/Baton --title conformance:\\ C", result.stdout)
        self.assertIn("opened=1 updated=1 closed=1 mode=dry-run", result.stdout)


if __name__ == "__main__":
    unittest.main()
