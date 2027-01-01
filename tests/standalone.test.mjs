import { realpathSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";
import ts from "typescript";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { render } from "../scripts/build.mjs";
import { digest, parity } from "../scripts/files.mjs";
import {
  account,
  fresh,
  name,
  origin,
  repository,
  verifyPackage,
} from "../scripts/guard.mjs";

test("strict checks reach the editor, plan and distributed WordPress reader", () => {
  const project = ts.getParsedCommandLineOfConfigFile(
    resolve("tsconfig.json"),
    {},
    {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic: (d) =>
        assert.fail(String(d.messageText)),
    },
  );
  assert.deepEqual(project.errors, []);
  assert(
    project.options.strict &&
      project.options.checkJs &&
      !project.options.noCheck,
  );
  for (const file of [
    "src/miniapps/migration-map/editor.ts",
    "src/miniapps/migration-map/plan.ts",
    "public/migration-map/wxr.mjs",
  ])
    assert(project.fileNames.includes(resolve(file)), file);
  const host = ts.createCompilerHost(project.options);
  const program = ts.createProgram(project.fileNames, project.options, host);
  const diagnostics = ts.getPreEmitDiagnostics(program);
  assert.equal(diagnostics.length, 0, ts.formatDiagnostics(diagnostics, host));
});

const commit = "a".repeat(40);
test("source hashes, manifest, privacy headers and two equivalent entry points", () => {
  const files = render(commit);
  const manifest = JSON.parse(files["app.manifest.json"]);
  assert.deepEqual(manifest.capabilities, []);
  assert.deepEqual(manifest.configuration, {});
  assert.equal(manifest.runtime, "static-assets");
  assert.equal(manifest.repository, "https://github.com/loftwah/" + name);
  assert.deepEqual(files["index.html"], files["migration-map/index.html"]);
  assert.match(files._headers.toString(), /connect-src 'none'/);
  const receipt = JSON.parse(files["build.json"]);
  assert.equal(receipt.composer, parity().commit);
  assert.equal(receipt.source, commit);
  for (const [file, bytes] of Object.entries(files))
    if (file !== "build.json")
      assert.equal(receipt.sha256[file], digest(bytes));
});
test("reject unrelated repository, account and host", () => {
  repository("git@github.com:loftwah/" + name + ".git");
  assert.throws(() =>
    repository("https://github.com/loftwah/" + name + "-other"),
  );
  assert.throws(
    () => account({ MAP_ORIGIN: origin, MAP_ACCOUNT_ID: "a".repeat(32) }),
    /ACCOUNT/,
  );
  assert.throws(() => account({ MAP_ORIGIN: origin + "/" }), /ORIGIN/);
});
test("accept only a fresh workers.dev target, using GET requests", async () => {
  const check = (subdomain, result, success = true) =>
    fresh("example", "placeholder", async (url, init) => {
      assert.equal(init.method, "GET");
      assert.equal(init.redirect, "error");
      const root =
        "https://api.cloudflare.com/client/v4/accounts/example/workers/";
      assert(
        [
          root + "scripts",
          root + "subdomain",
          root + "scripts-search?name=" + name,
        ].includes(url),
      );
      return Response.json({
        success,
        result: url.endsWith("/scripts")
          ? [{ id: "other" }]
          : url.endsWith("/subdomain")
            ? { subdomain }
            : result,
      });
    });
  await check("loftwah", []);
  await assert.rejects(check("other", []));
  await assert.rejects(check("loftwah", [{ name }]));
  await assert.rejects(check("loftwah", null));
  await assert.rejects(check("loftwah", [], false));
});
test("reject code, routes, wrong account, missing or modified assets", () => {
  const dir = mkdtempSync(resolve(realpathSync(tmpdir()), "migration-guard-"));
  const write = (path, value) => {
    const dest = join(dir, path);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, value);
  };
  const worker = {
    name,
    compatibilityDate: "2026-10-24",
    assets: { notFoundHandling: "404-page" },
    workersDev: true,
    previewUrls: false,
  };
  const check = () => verifyPackage(dir, "test", commit);
  try {
    write(
      "config.json",
      JSON.stringify({
        producer: { name: "cf", version: "1.4.0" },
        settings: { accountId: "test" },
        buildContext: { isPreview: false, mode: "production" },
      }),
    );
    const config = "workers/default/worker.config.json",
      prefix = "workers/default/assets/";
    write(config, JSON.stringify(worker));
    assert.throws(check);
    for (const [path, bytes] of Object.entries(render(commit)))
      write(prefix + path, bytes);
    check();
    assert.throws(() => verifyPackage(dir, "other", commit));
    write(config, JSON.stringify({ ...worker, routes: ["example.com/*"] }));
    assert.throws(check);
    write(config, JSON.stringify(worker));
    write("workers/default/worker.js", "code");
    assert.throws(check);
    rmSync(join(dir, "workers/default/worker.js"));
    write(prefix + "index.html", "changed");
    assert.throws(check);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("an update checks an exact public digest plus the prior single version", async () => {
  const { existing } = await import("../scripts/guard.mjs");
  const version = crypto.randomUUID(),
    bytes = render(commit)["build.json"];
  const env = {
    MAP_PREVIOUS_COMMIT: commit,
    MAP_PREVIOUS_VERSION: version,
    MAP_PREVIOUS_BUILD_SHA256: digest(bytes),
    MAP_COMMIT: "f".repeat(40),
  };
  const responses = {
    subdomain: { enabled: true, previews_enabled: false },
    settings: {
      compatibility_date: "2026-10-24",
      logpush: false,
      compatibility_flags: [],
      bindings: [],
    },
    deployments: {
      deployments: [{ versions: [{ version_id: version, percentage: 100 }] }],
    },
    ["versions/" + version]: { id: version, resources: { bindings: [] } },
  };
  const stub =
    (patch = {}) =>
    async (url, init) => {
      assert.equal(init.method, "GET");
      assert.equal(init.redirect, "error");
      if (url === origin + "/build.json") {
        assert.equal(init.headers, undefined);
        return new Response(bytes);
      }
      const root =
        "https://api.cloudflare.com/client/v4/accounts/fixture/workers/";
      const data =
        url === root + "subdomain"
          ? { subdomain: "loftwah" }
          : { ...responses, ...patch }[
              url.slice((root + "scripts/" + name + "/").length)
            ];
      assert(data);
      return Response.json({ success: true, result: data });
    };
  const run = (changes = {}, patch) =>
    existing("fixture", "placeholder", { ...env, ...changes }, stub(patch));
  await run();
  for (const change of [
    { MAP_PREVIOUS_COMMIT: "b".repeat(40) },
    { MAP_PREVIOUS_BUILD_SHA256: "0".repeat(64) },
    { MAP_PREVIOUS_VERSION: "unexpected" },
    { MAP_COMMIT: commit },
  ])
    await assert.rejects(run(change));
  for (const patch of [
    { subdomain: { enabled: false, previews_enabled: false } },
    { settings: { ...responses.settings, bindings: [{ type: "d1" }] } },
    {
      deployments: {
        deployments: [{ versions: [{ version_id: version, percentage: 75 }] }],
      },
    },
  ])
    await assert.rejects(run({}, patch));
});

import { staticExample, staticRules } from "../public/migration-map/plan.js";
import { tutorialOrigin, verifyTutorial } from "../scripts/weekender.mjs";

test("exact exported pair and controls reject a relative HTTP hop even when HTTPS works", async () => {
  const files = render(commit);
  assert.equal(origin, tutorialOrigin);
  assert.ok(
    files._redirects.toString().startsWith(staticRules(staticExample())),
  );
  const simulate = (relative) => async (url, options) => {
    const address = new URL(url);
    assert.equal(address.host, new URL(origin).host);
    assert.equal(options.redirect, "manual");
    assert.equal(options.credentials, "omit");
    const route = files._redirects
      .toString()
      .split("\n")
      .find((line) => line.startsWith(address.pathname + " "));
    if (route) {
      const [, target, status = "302"] = route.split(" ");
      return new Response(null, {
        status: Number(status),
        headers: {
          location:
            relative && address.protocol === "http:"
              ? target.slice(origin.length)
              : target,
        },
      });
    }
    const page = files[address.pathname.slice(1) + "index.html"];
    return page
      ? new Response(page)
      : new Response(files["weekender-demo/404.html"], { status: 404 });
  };
  const checks = await verifyTutorial(origin, files, simulate(false));
  assert.equal(checks.filter((r) => r.httpChecked).length, 7);
  await assert.rejects(
    verifyTutorial(origin, files, simulate(true)),
    /HTTP must move/,
  );
});
