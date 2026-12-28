// Two loopback-only Workers. No provider tokens, live URLs or submitted files.
import { spawn } from "node:child_process";
import {
  mkdtempSync,
  writeFileSync,
  cpSync,
  appendFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { once } from "node:events";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";
import { build, render } from "./build.mjs";
import { verifyTutorial, prefix, tutorialOrigin } from "./weekender.mjs";
build();
const files = render();
const home = mkdtempSync(join(tmpdir(), "weekender-"));
async function local(mode, check) {
  const dir = join(home, mode);
  cpSync("dist", join(dir, "assets"), { recursive: true });
  const config = {
    name: "weekender-" + mode,
    compatibility_date: "2026-10-24",
    assets: { directory: "assets", not_found_handling: "404-page" },
  };
  if (mode === "code") {
    config.main = "index.mjs";
    config.assets.run_worker_first = true;
    writeFileSync(
      join(dir, "index.mjs"),
      'export default {fetch(){return new Response("Handled by local code",{status:409})}}',
    );
  } else if (mode === "duplicate") {
    // This rejected duplicate belongs only to this disposable local control.
    appendFileSync(
      join(dir, "assets/_redirects"),
      "/weekender-demo/guide/ /weekender-demo/about/editorial-policy/ 302\n",
    );
  }
  writeFileSync(join(dir, "wrangler.json"), JSON.stringify(config));
  const child = spawn(
    process.execPath,
    [
      resolve("node_modules/wrangler/bin/wrangler.js"),
      "dev",
      "--config",
      "wrangler.json",
      "--ip",
      "127.0.0.1",
      "--port",
      "0",
      "--local",
      "--show-interactive-dev-session=false",
    ],
    {
      cwd: dir,
      env: {
        PATH: process.env.PATH,
        HOME: home,
        WRANGLER_SEND_METRICS: "false",
        CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV: "false",
        CI: "1",
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  const done = once(child, "exit");
  try {
    let log = "";
    const ready = await new Promise((yes, no) => {
      const timeout = setTimeout(
        () => no(Error("Local Worker did not start")),
        30000,
      );
      const receive = (data) => {
        log = (log + data).slice(-12000);
        const url = log.match(/Ready on (http:\/\/127\.0\.0\.1:[1-9][0-9]*)/);
        if (url) {
          clearTimeout(timeout);
          yes(url[1]);
        }
      };
      child.stdout.on("data", receive);
      child.stderr.on("data", receive);
      done.then(() => {
        clearTimeout(timeout);
        no(Error("Local Worker stopped before check"));
      });
    });
    await check(ready, log);
  } finally {
    child.kill("SIGTERM");
    await done;
  }
}
try {
  await local("static", async (origin) =>
    console.log(JSON.stringify(await verifyTutorial(origin, files))),
  );
  await local("duplicate", async (origin, log) => {
    assert.match(log, /Ignoring duplicate rule/);
    const first = await fetch(origin + prefix + "guide/", {
      redirect: "manual",
    });
    assert.equal(first.status, 301);
    assert.equal(
      first.headers.get("location"),
      tutorialOrigin + prefix + "weekend-guide/?via=archive",
    );
  });
  await local("code", async (origin) => {
    const response = await fetch(origin + prefix + "guide/", {
      redirect: "manual",
    });
    assert.equal(response.status, 409);
    assert.equal(await response.text(), "Handled by local code");
  });
  console.log(
    "Static moves, first rule, file precedence, query replacement and Worker-first exception passed.",
  );
} finally {
  rmSync(home, { recursive: true, force: true });
}
