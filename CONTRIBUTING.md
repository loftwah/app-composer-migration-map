# Contributing

Use fictional examples. Keep the editor usable without credentials. Never add a remote lookup, upload, telemetry or installation step to an import.

## Check a change

Use the versions and frozen install in the README. Run the following from the repository root.

```sh
pnpm check
pnpm build
pnpm exec playwright install chromium webkit
pnpm browser
pnpm package:check
```

The browser installer is needed only when those browser builds are absent. The tests use a temporary loopback server and synthetic inputs. The package check builds with cf 1.1.0 and its Wrangler adapter, compares the entire output with the expected static files and runs a deployment dry run using a synthetic account and temporary home. No credentials are needed. Local builds mark the source commit as null when the checkout has edits.

## Update the shared editor

Changes to the shared engine, browser entry or their tests start in App Composer. Review the upstream diff, including scripts, before running anything. In a clean checkout run

```sh
pnpm run sync /path/to/app-composer FULL_REVIEWED_COMMIT
git diff
```

The argument is the full 40-character Git commit from the trusted local Composer clone. The importer reads only the named Git blobs, verifies the MIT notice, rejects changed local snapshot files and updates the hash record. It never runs the imported code. A local hash match checks consistency. To confirm provenance, run the sync against the recorded upstream commit and expect no diff. Repeat all checks before committing the snapshot. Keep independent branding and guide changes under `site/`.

## First release only

The release command is restricted to the maintainer’s clean, pushed `main` at `loftwah/app-composer-migration-map`. Use an authorised isolated process with these environment variables. Keep credentials out of files and command history.

- `MAP_COMMIT` is the full reviewed standalone commit on GitHub.
- `MAP_ORIGIN` is exactly `https://app-composer-migration-map.loftwah.workers.dev`.
- `MAP_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` come from the existing authorised deployment environment.

Run `pnpm preflight` first. It reads the remote main ref, checks every tracked file, repeats tests and packaging, checks the account’s subdomain and confirms the name is unused through both script search and the account inventory. It makes no remote changes.

Only for an authorised first publication, `pnpm run release` repeats these checks and deploys the verified prebuilt assets with provisioning disabled. The package contains no Worker code, bindings, custom routes or application data. The name check and publication are separate operations. Keep a single publisher active.

Run `pnpm verify` from the same clean checkout for public readback without credentials. It checks the served bytes including `/build.json`, the browser security headers, script MIME types and a real 404. Open the sample and exercise download and restore. The public build record binds the release to both source commits. Its digests cover the generated files except the record itself.

If publication is interrupted or readback fails, inspect the provider deployment and compare the public record before acting. Once the name exists the guard refuses another release. Updates, rollback and removal require separate review. This repository has no automated publication workflow.
