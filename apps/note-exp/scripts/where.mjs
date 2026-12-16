/**
 * Turns the position in an `error` event (see "Error log" in background.ts) back
 * into source lines. The store's files are minified and ship without source
 * maps, so this rebuilds them in memory from the checked-out source: check out
 * the commit of the version the event names first.
 *
 * Usage: node scripts/where.mjs "injected.js:1:2345<injected.js:1:300"
 */
import { SourceMap } from "node:module";
import { build } from "vite";

const positions = (process.argv[2] ?? "").split("<").filter(Boolean);
const { output } = await build({ logLevel: "error", build: { write: false, sourcemap: "hidden" } });

for (const position of positions) {
  const [, file, line, column] = position.match(/^(.+):(\d+):(\d+)$/) ?? [];
  const chunk = output.find((item) => item.type === "chunk" && item.fileName === file);
  if (!chunk) {
    console.log(`${position}  no such file in this build (is this the right version?)`);
    continue;
  }
  // Stack traces count from 1, source maps from 0.
  const entry = new SourceMap(chunk.map).findEntry(Number(line) - 1, Number(column) - 1);
  console.log(`${position}  ${entry.originalSource}:${entry.originalLine + 1}  ${entry.name ?? ""}`);
}
