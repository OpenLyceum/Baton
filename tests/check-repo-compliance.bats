#!/usr/bin/env bats
#
# Behavioural tests for scripts/check-repo-compliance.sh.
#
# The failure mode this guards against is a compliance rule that quietly stops
# firing: the audit still exits 0, so the fleet reads as green while the rule is
# dead. Every test below starts from a fixture that passes cleanly, breaks
# exactly one rule, and asserts the audit fails with that rule's message.

setup() {
  bats_require_minimum_version 1.5.0
  load 'helpers/common'
  stub_gh
  SIM="$BATS_TEST_TMPDIR/sim"
  make_compliant_sim "$SIM"
}

# ── Baseline ──────────────────────────────────────────────────────────────────

@test "compliant fixture passes" {
  run_compliance "$SIM"
  assert_success
  refute_output --partial "FAIL:"
  assert_output --partial "Compliance check passed"
}

@test "compliant fixture warns only about the stubbed gh, not about content" {
  # Guards against fixture rot: a fixture that quietly starts warning would mask
  # the warn-level rules asserted further down.
  run_compliance "$SIM"
  assert_success
  local warnings
  warnings="$(printf '%s\n' "$output" | grep -c '^WARN:' || true)"
  [ "$warnings" -eq 1 ]
  assert_output --partial "WARN: gh not available"
}

# ── Legal / README ────────────────────────────────────────────────────────────

@test "root CONTRIBUTING.md fails" {
  touch "$SIM/CONTRIBUTING.md"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "FAIL: CONTRIBUTING.md must not exist"
}

@test "root LICENSE fails" {
  touch "$SIM/LICENSE"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "FAIL: LICENSE must not exist"
}

@test "missing README.md fails" {
  rm "$SIM/README.md"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "FAIL: README.md is missing"
}

@test "README missing a required section fails" {
  sed -i 's/^## Tech Stack$/## Stack/' "$SIM/README.md"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "FAIL: README.md missing '## Tech Stack' section"
}

@test "README with sections out of order fails" {
  # Swap Features and Quick Start.
  sed -i '0,/^## Features$/s//## PLACEHOLDER/' "$SIM/README.md"
  sed -i '0,/^## Quick Start$/s//## Features/' "$SIM/README.md"
  sed -i '0,/^## PLACEHOLDER$/s//## Quick Start/' "$SIM/README.md"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "FAIL: README.md section order wrong"
}

@test "README with an extra section fails" {
  printf '\n## Acknowledgements\n\nThanks.\n' >>"$SIM/README.md"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "unexpected section '## Acknowledgements'"
}

@test "README using '## Screens' instead of '## Features' fails with the targeted hint" {
  sed -i 's/^## Features$/## Screens/' "$SIM/README.md"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "must use '## Features' instead of '## Screens'"
}

# ── CI wiring ─────────────────────────────────────────────────────────────────

@test "missing ci.yml fails" {
  rm "$SIM/.github/workflows/ci.yml"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "FAIL: .github/workflows/ci.yml is missing"
}

@test "ci.yml not calling the shared reusable workflow fails" {
  sed -i "s|$(fleet_org)/Baton/.github/workflows/ci.yml@main|some/other/workflow.yml@main|" "$SIM/.github/workflows/ci.yml"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "ci.yml must call $(fleet_org)/Baton reusable workflow"
}

@test "ci.yml without the shared dependency-review workflow fails" {
  sed -i '/shared-dependency-review/d' "$SIM/.github/workflows/ci.yml"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "ci.yml must call shared dependency-review workflow"
}

@test "ci.yml without the shared CodeQL workflow fails" {
  sed -i '/shared-codeql/d' "$SIM/.github/workflows/ci.yml"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "ci.yml must call shared CodeQL workflow"
}

@test "missing dependabot.yml fails for an npm repo" {
  rm "$SIM/.github/dependabot.yml"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "dependabot.yml is missing for npm repository"
}

# ── Node pins ─────────────────────────────────────────────────────────────────

@test "missing engines.node fails" {
  local major
  major="$(fleet_node_major)"
  sed -i "/\"engines\"/d" "$SIM/package.json"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "engines.node is missing (expected >=${major})"
}

@test "engines.node below the fleet major fails" {
  sed -i 's/">=[0-9]*"/">=18"/' "$SIM/package.json"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "engines.node must be >="
}

@test "missing devEngines.runtime fails" {
  sed -i '/"devEngines"/d' "$SIM/package.json"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "devEngines.runtime must be"
}

@test "devEngines.runtime that blocks Dependabot (onFail: error) fails" {
  sed -i 's/"onFail": "warn"/"onFail": "error"/' "$SIM/package.json"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "devEngines.runtime must be"
}

@test "missing @types/node fails" {
  sed -i '/@types\/node/d' "$SIM/package.json"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "@types/node is missing"
}

@test "@types/node on the wrong major fails" {
  sed -i 's|"@types/node": "^[0-9]*|"@types/node": "^18|' "$SIM/package.json"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "@types/node major must be"
}

@test ".nvmrc disagreeing with the fleet major fails" {
  echo "18.20.0" >"$SIM/.nvmrc"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial ".nvmrc pins Node 18"
}

@test ".nvmrc agreeing with the fleet major passes" {
  fleet_node_major >"$SIM/.nvmrc"
  run_compliance "$SIM"
  assert_success
  assert_output --partial ".nvmrc matches fleet Node"
}

# ── SceneryStack bootstrap chain ──────────────────────────────────────────────

@test "missing bootstrap file fails" {
  rm "$SIM/src/splash.ts"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "src/splash.ts is missing"
}

@test "main.ts not importing ./brand first fails" {
  printf 'import "./init.js";\nimport "./brand.js";\n' >"$SIM/src/main.ts"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial 'first import must be "./brand.js"'
}

@test "missing root Namespace.ts fails" {
  rm "$SIM/src/FixtureSimNamespace.ts"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "no <Prefix>Namespace.ts at src/ root"
}

@test "nested Namespace.ts fails even when a root one exists" {
  echo "export default {};" >"$SIM/src/intro/IntroNamespace.ts"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "must be at src/ root, found nested"
}

@test "missing Colors.ts fails" {
  rm "$SIM/src/FixtureSimColors.ts"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "no <Prefix>Colors.ts at src/ root"
}

@test "no Constants.ts anywhere fails" {
  rm "$SIM/src/FixtureSimConstants.ts"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "no *Constants.ts anywhere under src/"
}

@test "nested Constants.ts warns without an AGENTS.md carve-out" {
  rm "$SIM/src/FixtureSimConstants.ts"
  echo "export default {};" >"$SIM/src/intro/IntroConstants.ts"
  run_compliance "$SIM"
  assert_success
  assert_output --partial "WARN: no root <Prefix>Constants.ts"
}

@test "nested Constants.ts passes with a documented carve-out" {
  rm "$SIM/src/FixtureSimConstants.ts"
  echo "export default {};" >"$SIM/src/intro/IntroConstants.ts"
  printf '# AGENTS\n\n## Compliance carve-outs\n\nUses nested constants per screen.\n' >"$SIM/AGENTS.md"
  run_compliance "$SIM"
  assert_success
  assert_output --partial "nested *Constants.ts layout documented"
}

# ── Plugin wiring ─────────────────────────────────────────────────────────────

@test "missing .claude/settings.json fails" {
  rm "$SIM/.claude/settings.json"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial ".claude/settings.json is missing"
}

@test ".claude/settings.json without the scenerystack plugin fails" {
  echo '{"enabledPlugins": {}}' >"$SIM/.claude/settings.json"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "does not enable the $(fleet_plugin_id) plugin"
}

# ── Colors ────────────────────────────────────────────────────────────────────

@test "hardcoded color outside Colors.ts warns" {
  echo 'const c = "#ff0000";' >"$SIM/src/intro/view/IntroNode.ts"
  run_compliance "$SIM"
  assert_success
  assert_output --partial "WARN: possible hardcoded colors"
}

@test "hardcoded color passes with a documented carve-out" {
  echo 'const c = "#ff0000";' >"$SIM/src/intro/view/IntroNode.ts"
  printf '# AGENTS\n\n## Compliance carve-outs\n\nHardcoded colors in the brand icon.\n' >"$SIM/AGENTS.md"
  run_compliance "$SIM"
  assert_success
  assert_output --partial "hardcoded color carve-outs documented"
}

@test "comment color examples do not warn, including multiline and inline comments" {
  cat >"$SIM/src/intro/view/IntroNode.ts" <<'EOF'
/** Black or white on a CSS rgb()/hex fill.
 * Examples: "#ffffff" and rgba(1, 2, 3, 1).
 */
const value = 1; // rgb(0, 0, 0)
EOF
  run_compliance "$SIM"
  assert_success
  assert_output --partial "no hardcoded colors outside"
}

@test "real color following a comment still warns" {
  echo '/* rgb() example */ const c = "rgb(1, 2, 3)";' >"$SIM/src/intro/view/IntroNode.ts"
  run_compliance "$SIM"
  assert_success
  assert_output --partial "WARN: possible hardcoded colors"
}

@test "British spelling of hardcoded colours recognizes a documented carve-out" {
  echo 'const c = "#ff0000";' >"$SIM/src/intro/view/IntroNode.ts"
  printf '# AGENTS\n\n## Compliance carve-outs\n\n- **Hardcoded colours:** data palette.\n' >"$SIM/AGENTS.md"
  run_compliance "$SIM"
  assert_success
  assert_output --partial "hardcoded color carve-outs documented"
}

@test "transparent rgba hit-area is not treated as a hardcoded color" {
  echo 'const hit = "rgba(0,0,0,0)";' >"$SIM/src/intro/view/IntroNode.ts"
  run_compliance "$SIM"
  assert_success
  assert_output --partial "no hardcoded colors outside"
}

@test "rgb() built entirely from interpolated channels is not a hardcoded color" {
  cat >"$SIM/src/intro/view/IntroNode.ts" <<'EOF'
const a = `rgb(${r}, ${g}, ${b})`;
const b2 = `rgba(${Math.round(r)},${g},${b},${alpha})`;
const c = `rgba(${r}, ${g}, ${b}, 0.5)`;
EOF
  run_compliance "$SIM"
  assert_success
  assert_output --partial "no hardcoded colors outside"
}

@test "functions whose names end in rgb are not hardcoded colors" {
  cat >"$SIM/src/intro/view/IntroNode.ts" <<'EOF'
export function encodeSrgb(linear: number): number { return linear; }
const red = encodeSrgb(0.5);
const lab = oklabToSrgb(0.7, 0.1, 0.1);
EOF
  run_compliance "$SIM"
  assert_success
  assert_output --partial "no hardcoded colors outside"
}

@test "rgba() with a literal channel is still a hardcoded color" {
  echo 'const c = `rgba(255, 255, 255, ${alpha})`;' >"$SIM/src/intro/view/IntroNode.ts"
  run_compliance "$SIM"
  assert_success
  assert_output --partial "WARN: possible hardcoded colors"
}

@test "hardcoded-colors carve-out with no hits warns as stale" {
  printf '# AGENTS\n\n## Compliance carve-outs\n\n- **Hardcoded colours:** data palette.\n' >"$SIM/AGENTS.md"
  run_compliance "$SIM"
  assert_success
  assert_output --partial "delete the stale hardcoded-colors carve-out"
}

@test "hardcoded colors mentioned outside the carve-outs section are not stale" {
  printf '# AGENTS\n\n## Notes\n\nNo hardcoded colors here.\n' >"$SIM/AGENTS.md"
  run_compliance "$SIM"
  assert_success
  assert_output --partial "no hardcoded colors outside"
}

# ── Accessibility ─────────────────────────────────────────────────────────────

@test "no screen summary content warns" {
  rm "$SIM/src/intro/view/IntroScreenSummaryContent.ts"
  run_compliance "$SIM"
  assert_success
  assert_output --partial "a11y screen summaries appear unwired"
}

@test "inline createScreenSummaryContent satisfies the screen summary rule" {
  rm "$SIM/src/intro/view/IntroScreenSummaryContent.ts"
  echo 'export function createScreenSummaryContent() {}' >"$SIM/src/intro/view/IntroScreenView.ts"
  run_compliance "$SIM"
  assert_success
  assert_output --partial "screen summary content present"
}

@test "a differently named summary subclass wired to a screen satisfies the summary rule" {
  rm "$SIM/src/intro/view/IntroScreenSummaryContent.ts"
  echo 'export class ConfigurationSummary extends ScreenSummaryContent {}' >"$SIM/src/intro/view/ConfigurationSummary.ts"
  echo 'super({ screenSummaryContent: new ConfigurationSummary(model) });' >"$SIM/src/intro/view/IntroScreenView.ts"
  run_compliance "$SIM"
  assert_success
  refute_output --partial "a11y screen summaries appear unwired"
  assert_output --partial "screen summary content present"
}

@test "an unwired summary subclass still warns" {
  rm "$SIM/src/intro/view/IntroScreenSummaryContent.ts"
  echo 'export class ConfigurationSummary extends ScreenSummaryContent {}' >"$SIM/src/intro/view/ConfigurationSummary.ts"
  run_compliance "$SIM"
  assert_success
  assert_output --partial "a11y screen summaries appear unwired"
}

@test "Screen that wires its KeyboardHelpContent passes" {
  cat >"$SIM/src/intro/IntroScreen.ts" <<'EOF'
export class IntroScreen extends Screen<IntroModel, IntroScreenView> {
  public constructor() {
    super(m, v, {
      createKeyboardHelpNode: () =>
        new IntroKeyboardHelpContent({ sliders: true }),
    });
  }
}
EOF
  run_compliance "$SIM"
  assert_success
  assert_output --partial "each Screen wires its *KeyboardHelpContent via createKeyboardHelpNode"
}

@test "Screen without createKeyboardHelpNode fails" {
  cat >"$SIM/src/intro/IntroScreen.ts" <<'EOF'
// createKeyboardHelpNode: () => new IntroKeyboardHelpContent() is only a comment here.
export class IntroScreen extends Screen<IntroModel, IntroScreenView> {
  public constructor() { super(...sharedScreenArgs()); }
}
EOF
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "keyboard help not wired in the Screen"
  assert_output --partial "src/intro/IntroScreen.ts"
}

@test "keyboard help wired in main.ts fails" {
  echo 'const s = new Sim(t, [screen], { createKeyboardHelpNode: () => new H() });' >>"$SIM/src/main.ts"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "src/main.ts"
}

@test "missing KeyboardHelpContent fails" {
  rm "$SIM/src/FixtureSimKeyboardHelpContent.ts"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "no *KeyboardHelpContent.ts under src/"
}

# ── Preferences / i18n ────────────────────────────────────────────────────────

@test "missing preferences directory fails" {
  rm -r "$SIM/src/preferences"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "src/preferences/ is missing"
}

@test "missing PreferencesModel fails" {
  rm "$SIM/src/preferences/FixtureSimPreferencesModel.ts"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "<Prefix>PreferencesModel.ts is missing"
}

@test "missing QueryParameters fails" {
  rm "$SIM/src/preferences/fixtureSimQueryParameters.ts"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "QueryParameters.ts is missing"
}

@test "missing StringManager fails" {
  rm "$SIM/src/i18n/StringManager.ts"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "src/i18n/StringManager.ts is missing"
}

@test "missing locale file fails" {
  rm "$SIM/src/i18n/strings_fr.json"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "missing locale file(s): strings_fr.json"
}

@test "flat a11y.screenSummary warns" {
  echo '{"title":"Fixture","screens":{"intro":"Intro"},"a11y":{"screenSummary":{}},"preferences":{}}' \
    >"$SIM/src/i18n/strings_en.json"
  run_compliance "$SIM"
  assert_success
  assert_output --partial "WARN: strings A11Y-SHAPE: flat a11y.screenSummary"
}

@test "String.replace on a {{placeholder}} warns" {
  echo 'export const a = (p: string) => p.replace("{{value}}", "1");' >"$SIM/src/intro/view/Fill.ts"
  run_compliance "$SIM"
  assert_success
  assert_output --partial "WARN: strings MANUAL-FILL: 1 site(s), e.g. src/intro/view/Fill.ts:1"
}

# ── Tests / hooks ─────────────────────────────────────────────────────────────

@test "test co-located under src/ fails" {
  echo "// test" >"$SIM/src/intro/model/IntroModel.test.ts"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "tests must live under tests/"
}

@test "__tests__ directory under src/ fails" {
  mkdir -p "$SIM/src/intro/__tests__"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "tests must live under tests/"
}

@test "missing memory-leak suite fails" {
  rm "$SIM/tests/memory-leak.test.ts"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "tests/memory-leak.test.ts is missing"
}

@test "vitest.config.ts without --expose-gc fails" {
  echo "export default {};" >"$SIM/vitest.config.ts"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial 'must set execArgv: ["--expose-gc"]'
}

@test "missing pre-push hook fails" {
  rm "$SIM/.githooks/pre-push"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial ".githooks/pre-push is missing"
}

@test "prepare script not setting core.hooksPath fails" {
  sed -i 's|"prepare": "git config core.hooksPath .githooks"|"prepare": "echo noop"|' "$SIM/package.json"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "prepare script must set core.hooksPath"
}

# ── Docs / tooling ────────────────────────────────────────────────────────────

@test "missing doc/model.md fails" {
  rm "$SIM/doc/model.md"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "doc/model.md is missing"
}

@test "stub doc warns" {
  printf '# Model\n\nTODO\n' >"$SIM/doc/model.md"
  run_compliance "$SIM"
  assert_success
  assert_output --partial "doc/model.md looks like a stub"
}

@test "complete documentation in unwrapped paragraphs does not warn" {
  cat >"$SIM/doc/model.md" <<'EOF'
# Model

The model owns atoms, photons, seeded random sampling, and configuration Properties. Screen wrappers select one atom or thirty atoms. The view reads particle records and Properties without advancing physics or changing particle state directly.

A fixed step accumulator advances lamp emission, moving atoms, spontaneous decay, photon absorption, stimulated emission, and mirror transport. Energies are measured relative to ground in electron volts. Wavelength is calculated from the energy difference between the initial and final states.

Reset restores every control, resets random sampling, clears emission and time accumulators, and recreates the initial particle state. Pause gates automatic stepping; manual stepping preserves pause. Disposal unlinks the mode listener and disposes all owned Properties.
EOF
  run_compliance "$SIM"
  assert_success
  refute_output --partial "doc/model.md looks like a stub"
  assert_output --partial "doc/model.md is filled"
}

@test "compliant docs follow the shared outline" {
  run_compliance "$SIM"
  assert_output --partial "doc/ follows the shared outline"
}

@test "doc missing an outline section warns" {
  sed -i '/^## References/,$d' "$SIM/doc/model.md"
  run_compliance "$SIM"
  assert_success
  assert_output --partial "WARN: doc/model.md: missing spine section '## References'"
}

@test "doc with a template-derived section warns" {
  printf '\n## PWA\n\nInstallable offline.\n' >>"$SIM/doc/implementation-notes.md"
  run_compliance "$SIM"
  assert_success
  assert_output --partial "WARN: doc/implementation-notes.md: template-derived section"
}

@test "doc naming a file that does not exist warns" {
  printf '\nSee `src/NoSuchFile.ts`.\n' >>"$SIM/doc/implementation-notes.md"
  run_compliance "$SIM"
  assert_success
  assert_output --partial 'WARN: doc/implementation-notes.md: `src/NoSuchFile.ts` does not exist'
}

@test "a long placeholder paragraph still warns" {
  { printf '# Model\n\nTODO: '; printf 'placeholder content %.0s' {1..100}; printf '\n'; } >"$SIM/doc/model.md"
  run_compliance "$SIM"
  assert_success
  assert_output --partial "doc/model.md looks like a stub"
}

@test "versioned biome.json \$schema URL fails" {
  echo '{"$schema": "https://biomejs.dev/schemas/2.3.14/schema.json"}' >"$SIM/biome.json"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial 'biome.json $schema must be "./node_modules/@biomejs/biome/configuration_schema.json"'
}

@test "local biome.json \$schema passes" {
  run_compliance "$SIM"
  assert_output --partial "biome.json \$schema uses the installed CLI's schema"
}

# Install the real Biome CLI and one GritQL rule, applied to src/** plus the given extra patterns.
install_biome_plugin() {
  mkdir -p "$SIM/node_modules/.bin" "$SIM/biome-plugins"
  ln -s "$BATON_ROOT/node_modules/.bin/biome" "$SIM/node_modules/.bin/biome"
  printf 'language js\n\n`eval($x)` as $call where { register_diagnostic(span = $call, message = "no eval") }\n' \
    >"$SIM/biome-plugins/no-eval.grit"
  jq --argjson includes "$1" \
    '.overrides = [{ includes: ["src/**"], plugins: [{ path: "./biome-plugins/no-eval.grit", includes: $includes }] }]' \
    "$SIM/biome.json" >"$SIM/biome.json.new"
  mv "$SIM/biome.json.new" "$SIM/biome.json"
}

@test "Biome plugin reaching every src/ folder passes" {
  install_biome_plugin '["**", "!**/*Colors.ts"]'
  run_compliance "$SIM"
  assert_success
  assert_output --partial "every Biome plugin applies in every src/ folder"
}

@test "Biome plugin excluded from one src/ folder warns and names it" {
  install_biome_plugin '["**", "!src/intro/model/**"]'
  run_compliance "$SIM"
  assert_success
  assert_output --partial "WARN: Biome plugins not applied: no-eval (src/intro/model/) (check"
}

@test "Knip suppressions file is allowed at the root but warns with its size" {
  echo '{"version":1,"suppressions":{"src/a.ts":{"exports":{"x":{},"y":{}}},"src/b.ts":{"files":{"src/b.ts":{}}}}}' \
    >"$SIM/.knip-suppressions.json"
  run_compliance "$SIM"
  assert_success
  assert_output --partial "WARN: .knip-suppressions.json hides 3 Knip finding(s)"
  refute_output --partial "root entries"
}

@test "src/model at the src root fails" {
  mkdir -p "$SIM/src/model"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "src/model exists at src/ root"
}

# ── Keywords ──────────────────────────────────────────────────────────────────

@test "package.json missing a shared keyword fails" {
  sed -i 's/"physics", //' "$SIM/package.json"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "package.json keywords: missing physics"
}

@test "package.json keyword with the wrong casing fails" {
  sed -i 's/"SceneryStack"/"scenerystack"/' "$SIM/package.json"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "wrong casing scenerystack (use SceneryStack)"
}

# ── Standardization rules (failures; COMPLIANCE_STRICT is accepted and ignored) ──

strict_compliance() {
  run env COMPLIANCE_STRICT=1 PATH="$STUB_BIN:$PATH" "$BATON_ROOT/scripts/check-repo-compliance.sh" "$1"
}

@test "compliant fixture passes the standardization rules in strict mode" {
  strict_compliance "$SIM"
  assert_success
  refute_output --partial "FAIL:"
}

@test "missing fuzz runner fails without COMPLIANCE_STRICT" {
  rm "$SIM/scripts/test-fuzz.ts"
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "FAIL: scripts/test-fuzz.ts is missing"
}

@test "missing fuzz runner fails in strict mode" {
  rm "$SIM/scripts/test-fuzz.ts"
  strict_compliance "$SIM"
  assert_failure
  assert_output --partial "scripts/test-fuzz.ts is missing"
}

@test "old-style test:fuzz script fails in strict mode" {
  sed -i 's|"node scripts/test-fuzz.ts"|"playwright test --project=chromium"|' "$SIM/package.json"
  strict_compliance "$SIM"
  assert_failure
  assert_output --partial "test:fuzz must run node scripts/test-fuzz.ts"
}

@test "dead .fuzz-playwright.config.ts fails in strict mode" {
  touch "$SIM/.fuzz-playwright.config.ts"
  strict_compliance "$SIM"
  assert_failure
  assert_output --partial ".fuzz-playwright.config.ts is dead"
}

@test "missing tests/setup.ts fails in strict mode" {
  rm "$SIM/tests/setup.ts"
  strict_compliance "$SIM"
  assert_failure
  assert_output --partial "tests/setup.ts is missing"
}

@test "missing tests/setup.ts passes with a documented carve-out" {
  rm "$SIM/tests/setup.ts"
  printf '## Compliance carve-outs\n\n- `tests/setup.ts`: node environment, no DOM\n' >"$SIM/AGENTS.md"
  strict_compliance "$SIM"
  assert_success
}

@test "missing es key-parity check fails in strict mode" {
  sed -i '/stringsEs/d' "$SIM/src/i18n/StringManager.ts"
  strict_compliance "$SIM"
  assert_failure
  assert_output --partial "key-parity check for: es"
}

@test "hardcoded init.ts version fails in strict mode" {
  echo 'export const v = { version: "1.0.0" };' >"$SIM/src/init.ts"
  strict_compliance "$SIM"
  assert_failure
  assert_output --partial "must take version from package.json"
}

@test "main.ts without interactive highlights fails the a11y flags rule" {
  sed -i 's/supportsInteractiveHighlights: true/supportsInteractiveHighlights: false/' "$SIM/src/main.ts"
  strict_compliance "$SIM"
  assert_failure
  assert_output --partial "main.ts lacks supportsInteractiveHighlights: true"
  assert_output --partial "required feature not literally true: supportsInteractiveHighlights"
}

@test "init.ts disabling interactive description fails the a11y flags rule" {
  echo 'const o = { supportsInteractiveDescription: false };' >>"$SIM/src/init.ts"
  strict_compliance "$SIM"
  assert_failure
  assert_output --partial "required feature not literally true: supportsInteractiveDescription"
}

@test "voicing in init.ts without the Preferences toggle fails the a11y flags rule" {
  echo 'const o = { supportsVoicing: true };' >>"$SIM/src/init.ts"
  strict_compliance "$SIM"
  assert_failure
  assert_output --partial "supportsVoicing must be true in both init.ts and main.ts audioOptions"
}

@test "sound enabled in both init.ts and main.ts passes the a11y flags rule" {
  echo 'const o = { supportsSound: true };' >>"$SIM/src/init.ts"
  echo 'const a = { audioOptions: { supportsSound: true } };' >>"$SIM/src/main.ts"
  strict_compliance "$SIM"
  assert_success
  assert_output --partial "accessibility feature flags follow ACCESSIBILITY.md"
}

@test "supportsCoreVoicing fails the a11y flags rule" {
  echo 'const a = { audioOptions: { supportsCoreVoicing: true } };' >>"$SIM/src/main.ts"
  strict_compliance "$SIM"
  assert_failure
  assert_output --partial "supportsCoreVoicing is PhET-internal"
}

@test "leftover exampleToggle fails in strict mode" {
  echo 'export const exampleToggle = true;' >>"$SIM/src/preferences/fixtureSimQueryParameters.ts"
  strict_compliance "$SIM"
  assert_failure
  assert_output --partial "left in src: src/preferences/fixtureSimQueryParameters.ts"
}

@test "leftover exampleControl a11y string fails in strict mode" {
  echo '{"a11y":{"controls":{"exampleControl":"Example control"}}}' >"$SIM/src/i18n/strings_en.json"
  strict_compliance "$SIM"
  assert_failure
  assert_output --partial "left in src: src/i18n/strings_en.json"
}

@test "memory-leak suite with a private forceGC fails in strict mode" {
  echo 'async function forceGC() {}' >"$SIM/tests/memory-leak.test.ts"
  strict_compliance "$SIM"
  assert_failure
  assert_output --partial "must use tests/helpers/memoryLeak.ts"
}

@test "memory-leak inventory ignores a class named only in an import path" {
  # StandingWaves: importing EquationReadoutNode from PhaseControlPanel.js does not cover PhaseControlPanel.
  printf 'export class OwnerPanel { public dispose(): void {} }\nexport class ReadoutNode { public dispose(): void {} }\n' \
    >"$SIM/src/intro/model/OwnerPanel.ts"
  printf 'import { ReadoutNode } from "../src/intro/model/OwnerPanel.js";\nnew ReadoutNode().dispose();\n' \
    >>"$SIM/tests/memory-leak.test.ts"
  run_compliance "$SIM"
  assert_success
  assert_output --partial "WARN: memory-leak inventory gap: OwnerPanel —"
}

@test "orphaned memory-leak carve-out warns" {
  printf '\n## Compliance carve-outs\n\n- `memory-leak:FixtureModel` — stale.\n' >>"$SIM/AGENTS.md"
  run_compliance "$SIM"
  assert_success
  assert_output --partial "OK: memory-leak inventory: all dispose() overrides listed"
  assert_output --partial "WARN: orphaned memory-leak carve-outs (no longer flagged by the inventory): FixtureModel"
}

@test "index.html description disagreeing with package.json fails in strict mode" {
  sed -i 's|content="Fixture sim."|content="Something else."|' "$SIM/index.html"
  strict_compliance "$SIM"
  assert_failure
  assert_output --partial "description: disagrees with package.json"
}

@test "rename-sim placeholder description fails in strict mode" {
  sed -i 's|"description": "Fixture sim."|"description": "A SceneryStack simulation: Fixture Sim."|' "$SIM/package.json"
  strict_compliance "$SIM"
  assert_failure
  assert_output --partial "rename-sim placeholder"
}

@test "%SIM_DESCRIPTION% placeholder satisfies the description rule" {
  sed -i 's|name="description" content="Fixture sim."|name="description" content="%SIM_DESCRIPTION%"|' "$SIM/index.html"
  strict_compliance "$SIM"
  assert_success
}

@test "unused template TimeModel fails in strict mode" {
  mkdir -p "$SIM/src/common"
  echo 'export class TimeModel {}' >"$SIM/src/common/TimeModel.ts"
  strict_compliance "$SIM"
  assert_failure
  assert_output --partial "src/common/TimeModel.ts is unused"
}

@test "profileColor helper in Colors.ts fails in strict mode" {
  cat >"$SIM/src/FixtureSimColors.ts" <<'EOF'
function profileColor(name: string, a: string, b: string) {
  return new ProfileColorProperty(FixtureSimNamespace, name, { default: a, projector: b });
}
EOF
  strict_compliance "$SIM"
  assert_failure
  assert_output --partial "wraps ProfileColorProperty in a helper"
}

@test "export default class fails in strict mode" {
  echo 'export default class Foo {}' >"$SIM/src/intro/model/Foo.ts"
  strict_compliance "$SIM"
  assert_failure
  assert_output --partial "export default class in src"
}

@test "extension-less relative import fails in strict mode" {
  echo 'import { FixtureSimNamespace } from "./FixtureSimNamespace";' >"$SIM/src/Bad.ts"
  strict_compliance "$SIM"
  assert_failure
  assert_output --partial "relative imports must end in .js"
}

@test "unregistered constants fail in strict mode" {
  echo 'export const FixtureSimConstants = {};' >"$SIM/src/FixtureSimConstants.ts"
  strict_compliance "$SIM"
  assert_failure
  assert_output --partial "must register with the namespace"
}

@test "theme-color disagreeing with the manifest fails in strict mode" {
  sed -i 's|theme_color: "#1a1a2e"|theme_color: "#ffffff"|' "$SIM/vite.config.ts"
  strict_compliance "$SIM"
  assert_failure
  assert_output --partial "must equal the manifest theme_color"
}

@test "theme-color is read from sim.config.json when the template vite.config.ts is used" {
  printf '{"themeColor": "#1a1a2e", "backgroundColor": "#000000"}\n' >"$SIM/sim.config.json"
  sed -i 's|theme_color: "#1a1a2e"|theme_color: simConfig.themeColor|; s|background_color: "[^"]*"|background_color: simConfig.backgroundColor|' "$SIM/vite.config.ts"
  strict_compliance "$SIM"
  assert_success
  assert_output --partial "theme-color matches manifest theme_color"
}

@test "sim.config.json themeColor disagreeing with index.html fails in strict mode" {
  printf '{"themeColor": "#ffffff", "backgroundColor": "#000000"}\n' >"$SIM/sim.config.json"
  sed -i 's|theme_color: "#1a1a2e"|theme_color: simConfig.themeColor|' "$SIM/vite.config.ts"
  strict_compliance "$SIM"
  assert_failure
  assert_output --partial "must equal the manifest theme_color (#ffffff)"
}

@test "stale README Tech Stack version fails in strict mode" {
  sed -i 's|^- SceneryStack$|- Biome 1|' "$SIM/README.md"
  strict_compliance "$SIM"
  assert_failure
  assert_output --partial "README Tech Stack versions are stale: Biome 1 (package.json 2)"
}

@test "stray root file fails unless carved out" {
  git -C "$SIM" init -q
  touch "$SIM/home.png"
  git -C "$SIM" add -A
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "Compliance carve-outs): home.png"
  printf '## Compliance carve-outs\n\n- `home.png`: store listing art\n' >"$SIM/AGENTS.md"
  run_compliance "$SIM"
  assert_success
  refute_output --partial "root entries outside the template layout"
}

@test "a root variant config that extends the template config is part of the layout" {
  git -C "$SIM" init -q
  printf 'import base from "./vitest.config.js";\nexport default base;\n' >"$SIM/vitest.coverage.config.ts"
  printf 'import template from "./playwright.config.ts";\nexport default template;\n' >"$SIM/playwright.browser.config.ts"
  git -C "$SIM" add -A
  run_compliance "$SIM"
  assert_success
  refute_output --partial "root entries outside the template layout"
}

@test "a root variant config that does not extend the template config fails" {
  git -C "$SIM" init -q
  printf 'export default { test: {} };\n' >"$SIM/vitest.coverage.config.ts"
  git -C "$SIM" add -A
  run_compliance "$SIM"
  assert_failure
  assert_output --partial "Compliance carve-outs): vitest.coverage.config.ts"
}

@test "a template-synced .nvmrc is part of the root layout" {
  git -C "$SIM" init -q
  printf '26\n' >"$SIM/.nvmrc"
  git -C "$SIM" add -A
  run_compliance "$SIM"
  assert_success
  refute_output --partial "root entries outside the template layout"
  assert_output --partial ".nvmrc matches fleet Node 26"
}

# ── Repo path resolution ──────────────────────────────────────────────────────

@test "REPO_DIR=. resolves to the fixture basename for GitHub queries" {
  # Guards against basename "." → GraphQL/API queries for org/. when the caller
  # passes the current directory as a relative path.
  export GH_ARGS_LOG="$BATS_TEST_TMPDIR/gh-args.log"
  : >"$GH_ARGS_LOG"
  cat >"$STUB_BIN/gh" <<'STUB'
#!/usr/bin/env bash
printf '%s\n' "$*" >>"${GH_ARGS_LOG:?}"
case "$1" in
  auth) exit 0 ;;
  api)
    if [[ "$2" == "graphql" ]]; then
      name=""
      for arg in "$@"; do
        case "$arg" in
          n=*) name="${arg#n=}" ;;
        esac
      done
      if [[ "$name" == "." || -z "$name" ]]; then
        echo "bad repo name: ${name:-empty}" >&2
        exit 1
      fi
      # Emulate --jq '.data.repository.hasVulnerabilityAlertsEnabled'
      echo "true"
      exit 0
    fi
    if [[ "$2" == repos/* ]]; then
      repo="${2#repos/*/}"
      if [[ "$repo" == "." ]]; then
        echo "bad repo path: $2" >&2
        exit 1
      fi
      jq_expr=""
      prev=""
      for arg in "$@"; do
        if [[ "$prev" == "--jq" ]]; then
          jq_expr="$arg"
        fi
        prev="$arg"
      done
      case "$jq_expr" in
        *private*) echo "false" ;;
        *security_and_analysis*)
          echo '{"dependabot_security_updates":{"status":"enabled"},"secret_scanning":{"status":"enabled"}}'
          ;;
        *) echo "{}" ;;
      esac
      exit 0
    fi
    exit 1
    ;;
  *) exit 1 ;;
esac
STUB
  chmod +x "$STUB_BIN/gh"
  cd "$SIM"
  run env PATH="$STUB_BIN:$PATH" GH_ARGS_LOG="$GH_ARGS_LOG" \
    "$BATON_ROOT/scripts/check-repo-compliance.sh" .
  assert_success
  assert_output --partial "Dependabot vulnerability alerts enabled"
  assert_output --partial "Dependabot security updates enabled"
  assert_output --partial "secret scanning enabled"
  refute_output --partial "Could not verify GitHub vulnerability alerts"
  ! grep -E '(^| )n=\.' "$GH_ARGS_LOG"
  ! grep -E 'repos/.*/\.' "$GH_ARGS_LOG"
}

@test "--local skips live GitHub security checks even when gh reports defaults off" {
  # Fresh GitHub template defaults leave alerts/scanning off until sync-github-settings.
  # create-sim's create-time gate must use --local so those remote defaults do not fail
  # the tree audit before onboard.
  cat >"$STUB_BIN/gh" <<'STUB'
#!/usr/bin/env bash
case "$1" in
  auth) exit 0 ;;
  api)
    if [[ "$2" == "graphql" ]]; then
      echo "false"
      exit 0
    fi
    if [[ "$2" == repos/* ]]; then
      jq_expr=""
      prev=""
      for arg in "$@"; do
        if [[ "$prev" == "--jq" ]]; then
          jq_expr="$arg"
        fi
        prev="$arg"
      done
      case "$jq_expr" in
        *private*) echo "false" ;;
        *security_and_analysis*)
          echo '{"dependabot_security_updates":{"status":"disabled"},"secret_scanning":{"status":"disabled"}}'
          ;;
        *) echo "{}" ;;
      esac
      exit 0
    fi
    exit 1
    ;;
  *) exit 1 ;;
esac
STUB
  chmod +x "$STUB_BIN/gh"

  run env PATH="$STUB_BIN:$PATH" "$BATON_ROOT/scripts/check-repo-compliance.sh" "$SIM"
  assert_failure
  assert_output --partial "Dependabot vulnerability alerts are not enabled"

  run env PATH="$STUB_BIN:$PATH" "$BATON_ROOT/scripts/check-repo-compliance.sh" --local "$SIM"
  assert_success
  assert_output --partial "skipping live GitHub security checks (tree-only / --local)"
  refute_output --partial "Dependabot vulnerability alerts are not enabled"
}

# ── Non-simulation repos & catalog-based identification ───────────────────────

@test "non-existent repository directory fails cleanly" {
  run_compliance "$BATS_TEST_TMPDIR/does-not-exist"
  assert_failure
  assert_output --partial "FAIL: repository directory does not exist"
}

@test "npm repo without src/main.ts skips the simulation structure rules when not a cataloged sim" {
  rm -r "$SIM/src" "$SIM/tests" "$SIM/.githooks" "$SIM/doc" "$SIM/.claude"
  run_compliance "$SIM"
  assert_success
  refute_output --partial "bootstrap chain"
  refute_output --partial "src/preferences/ is missing"
}

@test "cataloged SceneryStack simulation missing src/main.ts fails instead of skipping" {
  local cat_file="$BATS_TEST_TMPDIR/catalog.json"
  cat >"$cat_file" <<JSON
{
  "organization": "$(fleet_org)",
  "repos": [
    { "name": "BrokenSim", "type": "simulation", "isSimulation": true, "framework": "SceneryStack", "status": "active" }
  ]
}
JSON
  local broken="$BATS_TEST_TMPDIR/BrokenSim"
  make_compliant_sim "$broken"
  rm "$broken/src/main.ts"

  run env PATH="$STUB_BIN:$PATH" FLEET_CATALOG="$cat_file" "$BATON_ROOT/scripts/check-repo-compliance.sh" --local "$broken"
  assert_failure
  assert_output --partial "FAIL: src/main.ts is missing for cataloged SceneryStack simulation BrokenSim"
  assert_output --partial "FAIL: src/main.ts is missing (bootstrap chain)"
}

@test "cataloged SceneryStack simulation missing package.json and src/ fails loudly" {
  local cat_file="$BATS_TEST_TMPDIR/catalog.json"
  cat >"$cat_file" <<JSON
{
  "organization": "$(fleet_org)",
  "repos": [
    { "name": "EmptySim", "type": "simulation", "isSimulation": true, "framework": "SceneryStack", "status": "active" }
  ]
}
JSON
  local empty_sim="$BATS_TEST_TMPDIR/EmptySim"
  make_compliant_sim "$empty_sim"
  rm -rf "$empty_sim/package.json" "$empty_sim/src"

  run env PATH="$STUB_BIN:$PATH" FLEET_CATALOG="$cat_file" "$BATON_ROOT/scripts/check-repo-compliance.sh" --local "$empty_sim"
  assert_failure
  assert_output --partial "FAIL: package.json is missing for cataloged SceneryStack simulation EmptySim"
  assert_output --partial "FAIL: src/ directory is missing for cataloged SceneryStack simulation EmptySim"
}

@test "default focus highlights on custom shapes warn without failing compliance" {
  cat >"$SIM/src/Handles.ts" <<'TS'
const first = new Circle(5, { focusable: true });
const second = new (InteractiveHighlighting(Circle))(5, { focusable: true });
const third = new Path(shape, { focusable: true, focusHighlight: shape });
const cursor = new Line(0, 0, 10, 0, { focusable: true });
cursor.focusHighlight = outline;
const plot = new Rectangle(0, 0, 100, 100, { focusable: true });
// new Circle(5, { focusable: true });
function one() { const knob = new Circle(6, { focusable: true }); }
function two() { const knob = new Circle(6, { focusable: true }); knob.focusHighlight = outline; }
const point = new Circle(5, { tagName: "button" });
const inactive = new Circle(5, { tagName: "button", focusable: false });
TS
  run_compliance "$SIM"
  assert_success
  assert_output --partial "WARN: review default focus highlights"
  assert_output --partial "src/Handles.ts:1 (Circle)"
  assert_output --partial "src/Handles.ts:2 (Circle)"
  refute_output --partial "src/Handles.ts:3"
  refute_output --partial "src/Handles.ts:4"
  refute_output --partial "src/Handles.ts:6"
  refute_output --partial "src/Handles.ts:7"
  assert_output --partial "src/Handles.ts:8 (Circle)"
  refute_output --partial "src/Handles.ts:9"
  assert_output --partial "src/Handles.ts:10 (Circle)"
  refute_output --partial "src/Handles.ts:11"
}

# ── --json (doc/conformance.md) ───────────────────────────────────────────────

@test "--json on the compliant fixture prints one passing record and nothing else on stdout" {
  run --separate-stderr env PATH="$STUB_BIN:$PATH" "$BATON_ROOT/scripts/check-repo-compliance.sh" --json "$SIM"
  assert_success
  [ "$(jq -r '.source' <<<"$output")" = "compliance" ]
  [ "$(jq -r '.sim' <<<"$output")" = "sim" ]
  [ "$(jq -r '.result' <<<"$output")" = "warn" ]
  [ "$(jq -r '[.findings[] | select(.level == "fail")] | length' <<<"$output")" -eq 0 ]
  [[ "$stderr" == *"WARN: gh not available"* ]]
}

@test "--json names the failing probe with a stable finding ID" {
  touch "$SIM/LICENSE"
  run --separate-stderr env PATH="$STUB_BIN:$PATH" "$BATON_ROOT/scripts/check-repo-compliance.sh" --json "$SIM"
  assert_failure
  [ "$(jq -r '.result' <<<"$output")" = "fail" ]
  [ "$(jq -r '.findings[] | select(.level == "fail") | .id' <<<"$output")" = "compliance/org-defaults:sim:license-must-not-exist-at-repo-root-use-org-default-from-openlyceum-github" ]
  [ "$(jq -r '.findings[] | select(.level == "fail") | .probe' <<<"$output")" = "compliance/org-defaults" ]
}

@test "--json on a missing directory still prints a failing record" {
  run --separate-stderr env PATH="$STUB_BIN:$PATH" "$BATON_ROOT/scripts/check-repo-compliance.sh" --json "$BATS_TEST_TMPDIR/does-not-exist"
  assert_failure
  [ "$(jq -r '.result' <<<"$output")" = "fail" ]
  [ "$(jq -r '.findings | length' <<<"$output")" -eq 1 ]
}
