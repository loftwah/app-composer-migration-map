import { createHash } from "node:crypto";
import { lstatSync, readFileSync, realpathSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";

export const assets = [
  "index.html",
  "map.css",
  "editor.js",
  "plan.js",
  "wxr.mjs",
];
export const sourcePaths = [
  "LICENSE",
  ...assets.map((name) => "public/migration-map/" + name),
  ...["editor.ts", "plan.ts", "wxr.d.mts"].map(
    (name) => "src/miniapps/migration-map/" + name,
  ),
  "scripts/migration-map.mjs",
  "scripts/check-migration-export.mjs",
  "docs/migration-map.md",
  "tests/migration-map.test.mjs",
  "tests/migration-map.browser.mjs",
  "tests/migration-wxr.browser.mjs",
];
export const digest = (value) =>
  createHash("sha256").update(value).digest("hex");
export const json = (obj) => JSON.stringify(obj, null, 2) + "\n";
export function regular(path) {
  assert(
    lstatSync(path).isFile() && realpathSync(path) === resolve(path),
    "Expected ordinary file: " + path,
  );
  return readFileSync(path);
}
export function parity() {
  const source = JSON.parse(regular("composer-source.json"));
  assert.match(source.commit, /^[0-9a-f]{40}$/);
  assert.equal(source.repo, "loftwah/app-composer");
  assert.deepEqual(
    source.files,
    Object.fromEntries(
      sourcePaths.map((name) => [name, digest(regular(name))]),
    ),
    "The editor differs from the reviewed snapshot. Inspect the diff before syncing.",
  );
  return source;
}
