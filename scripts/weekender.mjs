import assert from "node:assert/strict";
import { regular, digest } from "./files.mjs";
export const tutorialOrigin =
  "https://app-composer-migration-map.loftwah.workers.dev";
export const prefix = "/weekender-demo/";
const guide = prefix + "weekend-guide/?via=archive";
const policy = prefix + "about/editorial-policy/?via=archive";
export const moves = [
  ["guide/", guide, 301],
  ["policy/", policy, 308],
];
export const controls = [
  ["temporary/", guide, 302],
  ["see-other/", guide, 303],
  ["retry/", guide, 307],
  ["default/", guide, 302],
  ["first/", guide, 301],
];
export const shadow = "weekender-demo/first/index.html";
const pathOf = (path) => path.split("?")[0].slice(1) + "index.html";
const page = (title, body, canonical) =>
  Buffer.from(`<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><meta name="referrer" content="no-referrer">
<link rel="canonical" href="${canonical}"><link rel="stylesheet" href="/migration-map/map.css">
<title>${title} · Macedon Weekender</title></head>
<body><header><strong>Macedon Weekender</strong><a href="/">Migration Map</a></header>
<main><p>Fictional publisher · Static assets exercise</p><h1>${title}</h1>${body}
<p><a href="/weekender-demo/">Check an old address</a> · <a href="/build.json">Inspect this release</a></p></main></body></html> `);
export function tutorial() {
  const rules = regular("site/_redirects");
  const expected =
    [...moves, ...controls]
      .map(
        ([from, to, status]) =>
          prefix +
          from +
          " " +
          tutorialOrigin +
          to +
          (from === "default/" ? "" : " " + status),
      )
      .join("\n") + "\n";
  assert.equal(
    rules.toString(),
    expected,
    "Review exact tutorial routes, order and codes",
  );
  const html = `<p>A reader saved the weekend guide before it moved. Try the old link. The new address should appear in your browser after one permanent redirect, even without a WordPress server.</p>
 <ol><li><a href="${prefix}guide/">Open the old guide</a> and check for <code>${guide}</code>. Expect 301, then 200.</li>
 <li><a href="${prefix}policy/">Open the old editorial policy</a> and check for <code>${policy}</code>. Expect 308, then 200.</li>
 <li><a href="${prefix}fr/missing/">Try an unknown language page</a>. It should return 404.</li></ol>
 <h2>See the file</h2><p>These first two lines describe the moves. The other five are isolated checks for status and precedence. The default line omits a status and should return 302. The last rule takes priority over a file at the same path.</p>
 <ol>${expected
   .trim()
   .split("\n")
   .map((line) => `<li><code>${line}</code></li>`)
   .join("")}</ol>
 <h2>Check the evidence</h2><p>Open the Network panel before following a link. Check the first status and Location, then the final page. Check the release record for the exact rule file digest <code>${digest(rules)}</code>. A matching file alone cannot tell you what your browser received.</p>
 <p>This exercise applies to static assets on this host only. Worker code can answer first. Account rules and other hosts need separate checks. Each move points to HTTPS, even when a reader starts on HTTP. Keep the trailing slash. The slashless guide returns 404 and encoded paths can take another hop. Each move replaces the incoming query with <code>?via=archive</code>. A bare destination can carry private parameters forward. Never test a private link.</p>`;
  return {
    _redirects: rules,
    "weekender-demo/404.html": page(
      "We could not find that page",
      "<p>Check the address or return to the exercise. We do not redirect a missing translation to the home page.</p>",
      prefix + "404",
    ),
    [pathOf(prefix)]: page("Where did the old links go?", html, prefix),
    [pathOf(guide)]: page(
      "The weekend guide",
      "<p>Start at the station at nine. Take the creek path to the market and meet the other walkers under the old clock.</p>",
      guide.split("?")[0],
    ),
    [pathOf(policy)]: page(
      "Editorial policy",
      "<p>We check dates and locations with organisers. If a listing changes, we put the correction beside the original date.</p>",
      policy.split("?")[0],
    ),
    [shadow]: page(
      "Older guide",
      "<p>This file should lose to the exact redirect.</p>",
      prefix + "first/",
    ),
  };
}

export async function verifyTutorial(origin, files, request = fetch) {
  const get = (path, base = origin) =>
    request(base + path, {
      credentials: "omit",
      redirect: "manual",
      signal: AbortSignal.timeout(10000),
    });
  const receipts = [];
  for (const [from, to, status] of [
    ...moves,
    ...controls,
    ["guide/?preview=synthetic", guide, 301],
  ]) {
    const path = prefix + from;
    const hop = await get(path);
    assert.equal(hop.status, status, path);
    const location = hop.headers.get("location");
    assert.ok(
      location && new URL(location, origin + path).href === tutorialOrigin + to,
      "Unexpected location at " + path,
    );
    const http =
      origin === tutorialOrigin && from !== "guide/?preview=synthetic";
    if (http) {
      const first = await get(path, tutorialOrigin.replace("https:", "http:"));
      assert.equal(first.status, status, "HTTP " + path);
      assert.equal(
        first.headers.get("location"),
        tutorialOrigin + to,
        "HTTP must move directly to HTTPS " + path,
      );
    }
    // Compare only the known destination bytes. A local replay never follows a public URL.
    const final = await get(to);
    assert.equal(final.status, 200, to);
    const bytes = Buffer.from(await final.arrayBuffer());
    assert.ok(
      files[pathOf(to.split("?")[0])].equals(bytes),
      "Unexpected destination content at " + to,
    );
    receipts.push({
      path,
      status,
      to: tutorialOrigin + to,
      httpChecked: http,
      final: final.status,
      sha256: digest(bytes),
    });
  }
  for (const path of [
    "/_redirects",
    prefix + "fr/missing/",
    prefix + "GuIde/",
    prefix + "guide",
  ]) {
    const response = await get(path);
    assert.equal(response.status, 404, path);
    if (path.startsWith(prefix))
      assert(
        Buffer.from(await response.arrayBuffer()).equals(
          files["weekender-demo/404.html"],
        ),
        "Unexpected missing-page body",
      );
    receipts.push({ path, status: 404 });
  }
  return receipts;
}
