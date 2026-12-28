# Migration Map

A reader saved the old address of your editorial policy. Where will that bookmark take them after the move?

Open [Migration Map](https://app-composer-migration-map.loftwah.workers.dev/) or run it locally. The fictional Macedon Weekender has five entries. Select entry 3 and give `/policy/` the destination `/about/editorial-policy/`. Entry 4 still needs attention. Its WordPress query `/?p=123` cannot be a Bulk Redirect source. Record who will handle that link separately. The [walkthrough](site/guide.html) ships alongside the editor.

## Start locally

Use Node 22.24.0 and pnpm 11.23.0. From a fresh clone run

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm build
pnpm dev
```

Open the loopback URL printed by the last command. Both `/` and `/migration-map/` serve the same editor. Stop the local preview with Ctrl+C. After setup the editor needs no account, database or provider connection. The built app is plain HTML, CSS and browser JavaScript. The development server stays on your machine.

## Keep a copy

Start with the sample, paste a CSV, or open a WordPress 1.2 XML export. Confirm the published links against your site. A content export can miss changes made by plugins, earlier redirects and media files.

Download the private JSON plan before leaving. Reopen it through the import control. Edits stay in the tab until you save a file. Keep the plan and report private. [Security and privacy](SECURITY.md) covers testing and file handling.

A Bulk CSV contains only eligible moves. The account owner still needs to check source proxying, rule order and available capacity, install the list, enable the rule and test the final page. Retired content and query-based routes need separate handling. See the [Cloudflare import instructions](https://developers.cloudflare.com/rules/url-forwarding/bulk-redirects/create-dashboard/) and [CSV format](https://developers.cloudflare.com/rules/url-forwarding/bulk-redirects/reference/csv-file-format/). This editor never installs a rule or visits an imported address.

The [handoff guide](docs/migration-map.md) includes a destination inventory you can try and a command to check the downloaded files together. Run it from this checkout with your local file paths. A matching file set confirms what you exported. Check the live routes separately.

## Inspect the build

[Composer](https://github.com/loftwah/app-composer) also serves the editor. [The snapshot](composer-source.json) names the source commit and records each imported file by SHA-256. The independent build adds the route mark, a local guide, headers and a second entry at the root. It preserves the compiled editor and rule engine byte for byte. The [app manifest](app.manifest.json) requests no capabilities. It describes the static app and grants no installation or account access.

See [contributing and releases](CONTRIBUTING.md) for browser tests, source updates, package checks and release verification. [Accessibility](ACCESSIBILITY.md) describes the test coverage and its limits.

The code and original route mark are available under the [MIT licence](LICENSE).

## Test two old links

The fictional [Weekender exercise](https://app-composer-migration-map.loftwah.workers.dev/weekender-demo/) uses only the dedicated `/weekender-demo/` prefix. Run `pnpm tutorial:check` locally to check the exact status, Location and final content, an unknown translation, the effect of an existing asset, duplicate handling and what happens when Worker code answers first. The extra duplicate and Worker code exist only in throwaway local tests. See the [Workers static asset rules](https://developers.cloudflare.com/workers/static-assets/redirects/) for scope and precedence.
