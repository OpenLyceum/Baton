import assert from "node:assert/strict";

/**
 * The file `build.license` writes, or null for a sim whose vite.config.ts does not use the
 * template's THIRD_PARTY_LICENSES (declared in scripts/pwa-config.ts).
 */
export function licenseFileName(viteConfig, pwaConfig) {
  if (!viteConfig.includes("THIRD_PARTY_LICENSES")) return null;
  const name = /export const THIRD_PARTY_LICENSES = "([^"/]+)"/.exec(pwaConfig)?.[1];
  assert.ok(name, "scripts/pwa-config.ts must export THIRD_PARTY_LICENSES as a plain file name");
  return name;
}

/** Vite writes the heading even when it found no dependency, so look for the one every sim bundles. */
export function assertLicenseList(text, source) {
  assert.match(text, /^# Licenses$/m, `${source} must hold the bundled dependencies' licenses`);
  assert.match(text, /^## scenerystack - \d/m, `${source} must list scenerystack`);
}

/** The license text a single-file build embeds in its HTML. */
export function embeddedLicenses(html) {
  return /<script type="text\/plain" id="third-party-licenses">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "";
}
