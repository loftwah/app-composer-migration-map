import { moves, controls, prefix } from "./weekender.mjs";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { extname } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { webkit } from "playwright";
import { build, render } from "./build.mjs";
import { regular } from "./files.mjs";

build();
const files = render();
const headers = Object.fromEntries(
  files._headers
    .toString()
    .trim()
    .split("\n")
    .slice(1)
    .map((line) => line.trim().split(": ")),
);
const mime = {
  ".json": "application/json",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".html": "text/html",
};
const server = createServer((req, res) => {
  const path = new URL(req.url, "http://localhost").pathname.slice(1);
  for (const [from, to, status] of [...moves, ...controls]) {
    if ("/" + path === prefix + from)
      return res.writeHead(status, { Location: to }).end();
  }
  const name =
    path === "migration-example"
      ? path + ".html"
      : !path || path.endsWith("/")
        ? path + "index.html"
        : path;
  if (
    name === "_redirects" ||
    name === "_headers" ||
    !Object.hasOwn(files, name)
  )
    return res.writeHead(404).end();
  res.writeHead(200, {
    ...headers,
    "Content-Type": mime[extname(name)] + "; charset=utf-8",
  });
  res.end(regular("dist/" + name));
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = "http://127.0.0.1:" + server.address().port;
console.log(origin);
if (process.argv[2] !== "--serve") {
  try {
    const browser = await webkit.launch();
    try {
      const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
        reducedMotion: "reduce",
      });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.name));
      await page.goto(origin);
      await page.locator("#sample").waitFor();
      if (process.env.REVIEW)
        await page.screenshot({ path: process.env.REVIEW + "390.png" });
      const guide = page.getByRole("link", { name: /migration guide/i });
      await guide.focus();
      const [tab] = await Promise.all([
        page.waitForEvent("popup"),
        guide.press("Enter"),
      ]);
      await tab.getByRole("heading", { name: /Keep a reader/ }).waitFor();
      assert.equal(tab.url(), origin + "/migration-example");
      assert.equal(
        await tab.evaluate(() => document.documentElement.scrollWidth),
        390,
      );
      await tab.getByRole("link", { name: "Try the sample" }).click();
      await tab.locator("#sample").waitFor();
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
    for (const test of ["migration-wxr", "migration-map"]) {
      const args = ["tests/" + test + ".browser.mjs"];
      if (test === "migration-map") args.push(origin);
      console.log(
        (await promisify(execFile)(process.execPath, args)).stdout.trim(),
      );
    }
  } finally {
    server.close();
  }
}
