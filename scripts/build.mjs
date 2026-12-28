import { tutorial } from "./weekender.mjs";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import { assets, digest, json, parity, regular } from "./files.mjs";

export function sourceCommit() {
  if (!existsSync(".git")) return null;
  try {
    const git = (...args) =>
      execFileSync("git", args, {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      }).trim();
    return git("status", "--porcelain")
      ? null
      : git("rev-parse", "--verify", "HEAD");
  } catch {
    return null;
  }
}
export function render(source = sourceCommit()) {
  const snapshot = parity();
  const files = tutorial();
  for (const file of assets)
    files["migration-map/" + file] = regular("public/migration-map/" + file);
  const mark = regular("site/mark.svg").toString().trim();
  function branded(html) {
    const heading = "<strong>Migration Map</strong";
    assert(
      html.includes(heading),
      "Review the standalone header against the source",
    );
    return Buffer.from(
      html
        .replace(
          'href="/migration-example"',
          'target="_blank" rel="noreferrer" href="/migration-example"',
        )
        .replace(
          heading,
          '<strong class="map-name">' + mark + "Migration Map</strong",
        ),
    );
  }
  files["index.html"] = files["migration-map/index.html"] = branded(
    files["migration-map/index.html"].toString(),
  );
  files["migration-example.html"] = branded(
    regular("site/guide.html").toString(),
  );
  files["migration-map/map.css"] = Buffer.from(
    files["migration-map/map.css"].toString() +
      "\n.map-name { display: inline-flex; gap: .55rem; align-items: center; }\n",
  );
  files["app.manifest.json"] = regular("app.manifest.json");
  files["_headers"] = regular("site/_headers");
  files["build.json"] = Buffer.from(
    json({
      schema: "migration-map.release/1",
      source,
      composer: snapshot.commit,
      sha256: Object.fromEntries(
        Object.entries(files).map(([name, bytes]) => [name, digest(bytes)]),
      ),
    }),
  );
  return files;
}
export function build() {
  execFileSync(process.execPath, ["scripts/migration-map.mjs"], {
    stdio: "inherit",
  });
  const files = render();
  rmSync("dist", { recursive: true, force: true });
  for (const [name, bytes] of Object.entries(files)) {
    const path = resolve("dist", name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, bytes);
  }
  console.log("Built", Object.keys(files).length, "reviewed static files.");
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) build();
