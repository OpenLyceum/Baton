import assert from "node:assert/strict";
import { test } from "node:test";
import { assertLicenseList, embeddedLicenses, licenseFileName } from "../scripts/lib/pwa-licenses.mjs";

const PWA_CONFIG = 'export const THIRD_PARTY_LICENSES = "third-party-licenses.txt";';
const LIST = "# Licenses\n\nThe app bundles…\n\n## scenerystack - 3.0.0 (MIT)\n\nMIT\n";

test("reads the license file name only for a config that uses it", () => {
  assert.equal(licenseFileName("license: { fileName: THIRD_PARTY_LICENSES }", PWA_CONFIG), "third-party-licenses.txt");
  assert.equal(licenseFileName("export default {}", PWA_CONFIG), null);
  assert.throws(() => licenseFileName("THIRD_PARTY_LICENSES", ""), /must export THIRD_PARTY_LICENSES/);
});

test("rejects a missing, empty or partial license list", () => {
  assertLicenseList(LIST, "list");
  assert.throws(() => assertLicenseList("", "list"), /must hold/);
  assert.throws(
    () => assertLicenseList("# Licenses\n\nThe app does not bundle any…\n", "list"),
    /must list scenerystack/,
  );
  assert.throws(() => assertLicenseList("# Licenses\n\n## lodash - 4.18.1 (MIT)\n", "list"), /must list scenerystack/);
});

test("reads the list embedded in a single-file build", () => {
  const html = `<body><script type="text/plain" id="third-party-licenses">\n${LIST}</script></body>`;
  assertLicenseList(embeddedLicenses(html), "single");
  assert.equal(embeddedLicenses("<body></body>"), "");
});
