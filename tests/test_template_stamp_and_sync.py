"""Tests for approvedRevision pinning, sync-relevant template stamps, and fail-closed --fix."""

import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

BATON = Path(__file__).resolve().parents[1]
DRIFT = BATON / "scripts/check-template-drift.mjs"


class TemplateStampAndApprovedRevisionTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.git_cfg = self.root / "gitconfig"
        subprocess.run(["git", "config", "--file", str(self.git_cfg), "user.email", "test@example.org"], check=True)
        subprocess.run(["git", "config", "--file", str(self.git_cfg), "user.name", "Test"], check=True)

        self.template = self.root / "SceneryStackTemplate"
        self.sim = self.root / "Example"
        self.template.mkdir()
        self.sim.mkdir()

        for d, pkg_name in [(self.template, "scenerystack-template"), (self.sim, "example")]:
            (d / "package.json").write_text(
                json.dumps({"name": pkg_name, "scripts": {"lint": "biome check ."}, "devDependencies": {"vite": "^8.0.0"}})
                + "\n"
            )
            (d / "package-lock.json").write_text(
                json.dumps({"packages": {"": {"name": pkg_name}, "node_modules/vite": {"version": "8.0.0"}}}) + "\n"
            )
            (d / "vite.config.ts").write_text('export const v = "v1";\n')
            (d / "doc").mkdir()
            (d / "doc/model.md").write_text("Template model doc.\n")

        (self.sim / "doc/model.md").write_text("Completely custom Example model explanation.\n")

        self.git(self.template, "init", "-qb", "main")
        self.git(self.template, "add", "-A")
        self.git(self.template, "commit", "-qm", "initial sync-relevant commit")
        self.sync_sha = self.git(self.template, "rev-parse", "HEAD").strip()

        # Commit a doc-only update on top: approvedRevision advances, expectedStamp stays sync_sha!
        (self.template / "doc/model.md").write_text("Updated template model doc only.\n")
        self.git(self.template, "add", "doc/model.md")
        self.git(self.template, "commit", "-qm", "docs: update model doc")
        self.approved_sha = self.git(self.template, "rev-parse", "HEAD").strip()

        self.catalog = self.root / "repos.json"
        self.catalog.write_text(
            json.dumps(
                {
                    "organization": "OpenLyceum",
                    "repos": [{"name": "Example", "isSimulation": True, "framework": "SceneryStack", "status": "active"}],
                }
            )
        )

        self.manifest = self.root / "manifest.json"
        self.manifest.write_text(
            json.dumps(
                {
                    "template": "SceneryStackTemplate",
                    "approvedRevision": self.approved_sha,
                    "tokens": {"packageName": "scenerystack-template", "repoName": "SceneryStackTemplate"},
                    "exact": ["vite.config.ts"],
                    "linesSuperset": [],
                    "jsonExtend": {},
                    "templateOnly": {"files": [], "scripts": []},
                    "forbidden": [],
                    "noTemplateCopies": {"threshold": 0.6, "files": ["doc/model.md"]},
                    "packageJson": {
                        "requiredScriptsFromTemplate": True,
                        "requiredDependenciesFromTemplate": True,
                        "matchDirectDependencyLockVersions": True,
                        "matchKeys": [],
                    },
                }
            )
        )

    def env(self):
        return {
            **os.environ,
            "GIT_CONFIG_GLOBAL": str(self.git_cfg),
            "FLEET_WORKSPACE": str(self.root),
            "FLEET_CATALOG": str(self.catalog),
            "TEMPLATE_MANIFEST": str(self.manifest),
        }

    def git(self, repo, *args):
        return subprocess.run(
            ["git", "-C", str(repo), *args],
            env={**os.environ, "GIT_CONFIG_GLOBAL": str(self.git_cfg)},
            capture_output=True,
            text=True,
            check=True,
        ).stdout

    def run_drift(self, *args):
        return subprocess.run(
            ["node", str(DRIFT), *args],
            env=self.env(),
            capture_output=True,
            text=True,
            check=False,
        )

    def test_print_stamp_ignores_doc_only_commits(self):
        res = self.run_drift("--print-stamp")
        self.assertEqual(res.returncode, 0, res.stderr)
        self.assertEqual(res.stdout.strip(), self.sync_sha)
        self.assertNotEqual(self.sync_sha, self.approved_sha)

    def test_default_check_uses_approved_revision_ignoring_unapproved_head_and_dirty_worktree(self):
        # Advance HEAD in template with an unapproved breaking change AND dirty the working tree
        (self.template / "vite.config.ts").write_text('export const v = "unapproved-v2";\n')
        self.git(self.template, "add", "vite.config.ts")
        self.git(self.template, "commit", "-qm", "unapproved vite change")
        (self.template / "vite.config.ts").write_text('export const v = "dirty-v3";\n')

        # Fix Example: should sync v1 (approvedRevision) and stamp sync_sha, NOT unapproved-v2 or dirty-v3
        fix_res = self.run_drift("--fix", "--json", "Example")
        self.assertEqual(fix_res.returncode, 0, fix_res.stderr)
        report = json.loads(fix_res.stdout)[0]
        self.assertEqual(report["issues"], [])
        self.assertIn("openlyceum.template", report["fixed"])
        self.assertEqual((self.sim / "vite.config.ts").read_text(), 'export const v = "v1";\n')
        pkg = json.loads((self.sim / "package.json").read_text())
        self.assertEqual(pkg["openlyceum"], {"template": self.sync_sha})

        # Subsequent check passes cleanly
        chk_res = self.run_drift("--json", "Example")
        self.assertEqual(chk_res.returncode, 0, chk_res.stderr)
        self.assertEqual(json.loads(chk_res.stdout)[0]["issues"], [])

    def test_missing_approved_revision_fails_closed(self):
        manifest = json.loads(self.manifest.read_text())
        manifest["approvedRevision"] = "deadbeef" * 5
        self.manifest.write_text(json.dumps(manifest))
        res = self.run_drift("Example")
        self.assertEqual(res.returncode, 2)
        self.assertIn("approved template revision", res.stderr)

    def test_missing_or_stale_or_malformed_stamp_is_flagged(self):
        # Missing stamp
        res = self.run_drift("--json", "Example")
        self.assertEqual(res.returncode, 1)
        issues = json.loads(res.stdout)[0]["issues"]
        self.assertEqual([(i["kind"], i["path"]) for i in issues], [("stamp", "openlyceum.template")])

        # Malformed stamp (non-object openlyceum does not crash string packageKeys logic)
        pkg = json.loads((self.sim / "package.json").read_text())
        pkg["openlyceum"] = "bad"
        (self.sim / "package.json").write_text(json.dumps(pkg))
        res = self.run_drift("--json", "Example")
        self.assertEqual(res.returncode, 1)
        issues = json.loads(res.stdout)[0]["issues"]
        self.assertEqual([(i["kind"], i["path"]) for i in issues], [("stamp", "openlyceum.template")])

        # Stale 40-hex stamp
        pkg["openlyceum"] = {"template": "0" * 40, "extra": True}
        (self.sim / "package.json").write_text(json.dumps(pkg))
        res = self.run_drift("--json", "Example")
        self.assertEqual(res.returncode, 1)
        issues = json.loads(res.stdout)[0]["issues"]
        self.assertEqual(
            sorted((i["kind"], i["path"]) for i in issues),
            [("extension", "openlyceum.extra"), ("stamp", "openlyceum.template")],
        )

    def test_fix_does_not_stamp_when_unrepairable_drift_remains(self):
        # Introduce unrepairable lockfile drift
        (self.sim / "package-lock.json").write_text(
            json.dumps({"packages": {"": {"name": "example"}, "node_modules/vite": {"version": "8.9.9"}}}) + "\n"
        )
        (self.sim / "vite.config.ts").write_text('export const v = "stale";\n')

        res = self.run_drift("--fix", "--json", "Example")
        self.assertEqual(res.returncode, 1)
        report = json.loads(res.stdout)[0]
        # Exact file was repaired, but lockfile drift remains and sim was NOT stamped
        self.assertEqual((self.sim / "vite.config.ts").read_text(), 'export const v = "v1";\n')
        self.assertEqual([(i["kind"], i["path"]) for i in report["issues"]], [("lockfile", "vite")])
        pkg = json.loads((self.sim / "package.json").read_text())
        self.assertNotIn("openlyceum", pkg)


if __name__ == "__main__":
    unittest.main()
