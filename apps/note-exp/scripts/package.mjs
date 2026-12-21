/**
 * Build the extension and produce a versioned zip ready to upload to the
 * Chrome Web Store. The zip puts manifest.json at its root (required by the
 * store) and excludes macOS .DS_Store metadata.
 *
 * Usage: npm run package
 */
import { execSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync } from "node:fs";

// Version drives the output filename so each upload is easy to identify.
const { version } = JSON.parse(readFileSync("manifest.json", "utf8"));
const zipPath = `releases/rednote-exporter-v${version}.zip`;

// 1. Fresh production build into dist/
execSync("npm run build", { stdio: "inherit" });

// 2. Replace any stale archive of the same name. The folder is not in git
// (it holds only ignored zips), so a fresh clone does not have it yet.
mkdirSync("releases", { recursive: true });
rmSync(zipPath, { force: true });

// 3. Zip the contents of dist/ (cwd: dist => manifest.json lands at zip root)
execSync(`zip -r ../"${zipPath}" . -x "*.DS_Store"`, {
  cwd: "dist",
  stdio: "inherit",
});

console.log(`\n✓ Created ${zipPath} — upload this to the Chrome Web Store, and to Edge Add-ons with "npm run edge:upload".`);
