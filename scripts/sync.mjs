// Explicit Git objects only. No arbitrary path, checkout, network or execution.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import assert from "node:assert/strict";
import { digest, json, parity, sourcePaths } from "./files.mjs";

const [repo, commit, ...extras] = process.argv.slice(2);
assert(
  repo && /^[a-f0-9]{40}$/.test(commit) && !extras.length,
  "pnpm sync /path/to/app-composer FULL_REVIEWED_COMMIT",
);
const git = (...args) => execFileSync("git", ["-C", repo, ...args]);
assert.equal(
  git("rev-parse", "--verify", commit + "^{commit}")
    .toString()
    .trim(),
  commit,
);
if (existsSync("composer-source.json")) parity();
const objects = sourcePaths.map((path) => {
  const line = git("ls-tree", commit, "--", path).toString();
  assert.match(
    line,
    /^100644 blob [a-f0-9]{40}\t/,
    "Missing or unsafe source " + path,
  );
  return [path, git("cat-file", "blob", commit + ":" + path)];
});
assert.match(
  objects[0][1].toString(),
  /^MIT License\s+Copyright \(c\) 2026 Dean Lofts/,
);
const record = {
  repo: "loftwah/app-composer",
  commit,
  files: Object.fromEntries(
    objects.map(([path, bytes]) => [path, digest(bytes)]),
  ),
};
for (const [path, bytes] of [
  ...objects,
  ["composer-source.json", json(record)],
]) {
  mkdirSync(dirname(path), { recursive: true });
  assert.equal(realpathSync(dirname(path)), resolve(dirname(path)));
  if (existsSync(path)) assert.equal(realpathSync(path), resolve(path));
  writeFileSync(path, bytes);
}
parity();
console.log(
  "Copied",
  objects.length,
  "files from",
  commit,
  "Review the diff before running them.",
);
