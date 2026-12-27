# Running tests

## A test's output

- Seeing a test's output: an agent session sets `AI_AGENT`, which makes Vitest report with its `minimal` reporter, and that reporter hides the console output of a passing test, `console.log` of a passing test included (the config sets no `silent` or `onConsoleLog`). Run `npx vp test run --silent=false <file>` (or `--reporter=default`) to see it; `--silent=passed-only` shows only a failing test's output. That only helps for the global `console`: `it.effect` swaps in `TestConsole`, so both `Console.log` and `Effect.log` write to `TestConsole.logLines` and never to the terminal, with any flag. Read them from there in the test, or log with the global `console` while debugging and remove it before committing.
- A fixture built with `XSchema.make({ … })` that misses a required key makes Vitest print the whole schema AST: `make` throws an `Error` whose `cause` is the issue, and Vitest has no setting that shortens an error's own properties (`printBasicPrototype` shapes only the assertion diff, and `chaiConfig.truncateThreshold`, 0 in the house test settings so that a failed assertion's message shows the compared values whole, only that message). The one-line cause is the `path` of the issue, `path` of its `Pointer` issue, printed at the end of the output under `Serialized Error`; to read it as a message, decode the same value with `Schema.decodeUnknownSync(XSchema)(value)`, whose `SchemaError` prints `Missing key at ["setting"]`. A fixture builder in `tests/helpers/` that all tests share (`snapshotOf` for a `PluginSnapshot`) keeps a new required field to one edit.

## The module cache

- Vitest's module cache (`fsModuleCache`, on by default, in `node_modules/.vitest-cache`) keeps a transformed module between runs, keyed by the module's own text (a virtual module's by the text its `load` returns) and the configuration, never by the other files a transform reads.
  - It must be off (`fsModuleCache: false`, with the reason beside it) in a package where a plugin compiles a module from other files: a macro such as fumadocs-mdx's (a docs contribution's `vite.config.ts`, whose `docs-collection.ts` becomes the list of the content's files and whose MDX pages embed `examples/`), or a transform that inlines a file it reads.
  - A module with an `import.meta.glob` is skipped by Vitest itself, and a virtual module is safe, since its key is what it loads.
  - A stale cache shows as a test that sees an old file list or old text after a build or an edit; clearing it (`npx vp test --clearCache`, which runs no test) and running the suite again confirms it.

## Timeouts under load

- A test that passes alone and fails in a wide run has usually gone over Vitest's 5 s default timeout under CPU load. Reproduce it by running the file beside busy-loop spinners, one per core, each of which ends by itself after 40 s (`for i in $(seq $(getconf _NPROCESSORS_ONLN)); do node --input-type=module -e 'const end = Date.now() + 40_000; while (Date.now() < end);' & done; npx vp test run <file>`); a timeout error names the case. Cut the case's work first, and give a CPU-bound case or suite a named timeout (`RENDER_TIMEOUT` in `apps/docs/tests/helpers/route-response.ts`, for the routes that compile every page; the last argument of a case, or `describe(name, { timeout }, () => {})`) only for what stays heavy; never retry.

## What holds for a whole run

- What holds for a whole test run, such as whether the machine has an old Node.js to test with, is a value a global setup finds once and hands to the tests with `project.provide` (`old-node-probe.ts` of `@microeinhundert/kit-foundation`), and a helper exports from `inject` (`oldNode` of `old-node.ts`); a test never reads such a value through `import.meta.env`, which holds the build-time defines of `src/app/import-meta-env.d.ts` only.
