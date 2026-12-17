"""Repos marked "private": true are drift-checked against Baton's private variants."""

import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest


BATON = Path(__file__).resolve().parents[1]
DEPENDABOT = ".github/dependabot.yml"
SCRIPTS = {
    "check:architecture": "depcruise --config .dependency-cruiser.cjs src",
    "test:architecture": "node --test tests/*.node-test.ts",
}
PRIVATE_VARIANT = (BATON / "config/dependabot-npm-private.yml").read_text()


class PrivateVariantDriftTests(unittest.TestCase):
    @staticmethod
    def checkout(path, name):
        (path / ".github").mkdir(parents=True)
        (path / "tests").mkdir()
        (path / ".dependency-cruiser.cjs").write_text("module.exports = { forbidden: [] };\n")
        (path / "tests/architecture.node-test.ts").write_text('import "node:test";\n')
        (path / "package.json").write_text(json.dumps({"name": name, "scripts": SCRIPTS}))
        (path / "package-lock.json").write_text(json.dumps({"lockfileVersion": 3, "packages": {"": {}}}))

    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.template = self.root / "SceneryStackTemplate"
        self.checkout(self.template, "scenerystack-template")
        (self.template / DEPENDABOT).write_text("interval: weekly\n")
        self.catalog = self.root / "repos.json"
        self.catalog.write_text(json.dumps({"repos": [
            {"name": "Hidden", "private": True},
            {"name": "Open"},
        ]}))

    def sim(self, name, dependabot):
        sim = self.root / name
        self.checkout(sim, name.lower())
        (sim / DEPENDABOT).write_text(dependabot)
        return sim

    def dependabot_issues(self, sim, *flags):
        result = subprocess.run(
            ["node", str(BATON / "scripts/check-template-drift.mjs"), "--template", str(self.template),
             "--dir", str(sim), "--name", sim.name, "--json", *flags],
            capture_output=True, text=True, check=False,
            env={**os.environ, "FLEET_CATALOG": str(self.catalog)},
        )
        report = json.loads(result.stdout)[0]
        return [i["detail"] for i in report["issues"] if i["path"] == DEPENDABOT]

    def test_private_repo_must_match_the_baton_variant(self):
        self.assertEqual(self.dependabot_issues(self.sim("Hidden", PRIVATE_VARIANT)), [])
        sim = self.root / "Hidden"
        (sim / DEPENDABOT).write_text("interval: weekly\n")
        self.assertEqual(
            self.dependabot_issues(sim),
            ["differs from Baton config/dependabot-npm-private.yml (private repo)"],
        )

    def test_fix_writes_the_private_variant(self):
        sim = self.sim("Hidden", "interval: weekly\n")
        self.dependabot_issues(sim, "--fix")
        self.assertIn('interval: "monthly"', (sim / DEPENDABOT).read_text())
        self.assertEqual(self.dependabot_issues(sim), [])

    def test_public_repo_keeps_the_template_copy(self):
        self.assertEqual(self.dependabot_issues(self.sim("Open", "interval: weekly\n")), [])
        self.assertEqual(
            self.dependabot_issues(self.sim("Open2", PRIVATE_VARIANT)),
            ["differs from template"],
        )


if __name__ == "__main__":
    unittest.main()
