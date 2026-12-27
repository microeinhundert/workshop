# Running tests

## A test's output

- Seeing a test's output: an agent session sets `AI_AGENT`, which makes Vitest report with its `minimal` reporter, and that reporter hides the console output of a passing test, `console.log` of a passing test included (the config sets no `silent` or `onConsoleLog`). Run `npx vp test run --silent=false <file>` (or `--reporter=default`) to see it; `--silent=passed-only` shows only a failing test's output. That only helps for the global `console`: `it.effect` swaps in `TestConsole`, so both `Console.log` and `Effect.log` write to `TestConsole.logLines` and never to the terminal, with any flag. Read them from there in the test, or log with the global `console` while debugging and remove it before committing.
- A fixture built with `XSchema.make({ … })` that misses a required key makes Vitest print the whole schema AST: `make` throws an `Error` whose `cause` is the issue, and Vitest has no setting that shortens an error's own properties (`printBasicPrototype` shapes only the assertion diff, and `chaiConfig.truncateThreshold`, 0 in the house test settings so that a failed assertion's message shows the compared values whole, only that message). The one-line cause is the `path` of the issue, `path` of its `Pointer` issue, printed at the end of the output under `Serialized Error`; to read it as a message, decode the same value with `Schema.decodeUnknownSync(XSchema)(value)`, whose `SchemaError` prints `Missing key at ["setting"]`. A fixture builder in `tests/helpers/` that all tests share (`snapshotWith` for a `Snapshot`) keeps a new required field to one edit.

## The module cache

- Vitest's module cache (`fsModuleCache`, on by default, in `node_modules/.vitest-cache`) keeps a transformed module between runs, keyed by the module's own text (a virtual module's by the text its `load` returns) and the configuration, never by the other files a transform reads.
  - It must be off (`fsModuleCache: false`, with the reason beside it) in a package where a plugin compiles a module from other files: a macro such as fumadocs-mdx's (a docs contribution's `vite.config.ts`, whose `docs-collection.ts` becomes the list of the content's files and whose MDX pages embed `examples/`), or a transform that inlines a file it reads.
  - A module with an `import.meta.glob` is skipped by Vitest itself, and a virtual module is safe, since its key is what it loads (a Worker application's `vite.config.ts` with a virtual asset module).
  - A stale cache shows as a test that sees an old file list or old text after a build or an edit; clearing it (`npx vp test --clearCache`, which runs no test) and running the suite again confirms it.

## Timeouts under load

- A test that passes alone and fails in a wide run has usually gone over Vitest's 5 s default timeout under CPU load. Reproduce it by running the file beside busy-loop spinners, one per core (`for i in $(seq 8); do (timeout 40 sh -c 'while :; do :; done' &); done; npx vp test run <file>`); a timeout error names the case. Cut the case's work first, and give a CPU-bound image suite the named timeout `IMAGE_WORK_TIMEOUT` (`tests/helpers/image-work-timeout.ts`, four times as long under `npm run test:coverage`; a `describe` option; a `describe(name, { timeout }, () => {})`) only for what stays heavy; never retry.

## A switch of the run

- A switch of the test run, such as whether `npm run test:coverage` measures coverage, is a value `test.provide` of `vite.config.ts` hands to the tests (read there as a `Config` from its environment variable) and `tests/helpers/test-run.ts` exports from `inject`; a test never reads such a variable through `import.meta.env`, which holds the build-time defines of `src/app/import-meta-env.d.ts` only.
