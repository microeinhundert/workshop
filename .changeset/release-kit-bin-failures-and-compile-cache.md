---
'@microeinhundert/release-kit': patch
---

The command line keeps V8's compile cache in `node_modules/.cache/release-kit/compile-cache` beside the package, as the other kits do, so a start after the first one loads the bundle faster. The committed stand-in `bin/release-kit.mjs` now ends with exit code 1 and a `Fix:` line (`npm run build -w @microeinhundert/release-kit`) where the bundle is not built or cannot be loaded, a half-written one included, instead of Node's stack trace (and, for an unbuilt bundle, exit code 2). A command of git, npm or the Site that did not finish now says so in one wording across the kits: "had not finished after <time>", or "was stopped by <signal> before it finished". The supported platforms and Node version are read from one table (`src/app/supported-environment.ts`) that a test holds equal to the manifest's `os` and `engines.node`.
