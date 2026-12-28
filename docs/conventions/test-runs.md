# Running tests

## One suite, the coverage run and the model checks

- **One suite** runs from the package's folder with `npx vp test run <file>`, and from the repository root with `npx vp test run --root <package> <file>`, the file as the package names it.
- **`npm run test:coverage`** fails below 90% of a package's lines, branches or functions, in every package (`HOUSE_COVERAGE`), and runs the suites `npm run test` does.
- **The model checks** (`tests/**/*.model.test.ts`, which run `everystate` over the TLA+ models of `tooling/models/`, a few seconds per configuration) are in neither: `npm run test:models` runs them, one file with `npx vp test run --config model-checks.config.ts <file>`. They need no build, and CI runs them as a task of their own.

## A stale build

- **A package script builds first.** Where a gate reads a built `dist/` (a kit's bin and types, a docs site's pages), `npm run lint`, `typecheck`, `test` and `test:coverage` build what is missing or older than its sources, so none needs a separate `npm run build`.
- **`npx vp test` skips those scripts.** A kit's test run then builds its bundle in its global setup, unless the kit's `<KIT>_TEST_NO_BUILD=true` keeps it from it, which is how the suites that need no bundle run where the build fails. A docs site's test run builds nothing: run its `npm run build` after a change.
- **Two runs of one package share its build**, in `dist/` and beside it: end one before you start the next, since the second can replace what the first is reading.

## A test's output

- Seeing a test's output: an agent session sets `AI_AGENT`, which makes Vitest report with its `minimal` reporter, and that reporter hides the console output of a passing test, `console.log` of a passing test included (the config sets no `silent` or `onConsoleLog`). Run `npx vp test run --silent=false <file>` (or `--reporter=default`) to see it; `--silent=passed-only` shows only a failing test's output. That only helps for the global `console`: `it.effect` swaps in `TestConsole`, so both `Console.log` and `Effect.log` write to `TestConsole.logLines` and never to the terminal, with any flag. Read them from there in the test, or log with the global `console` while debugging and remove it before committing.
- A fixture built with `XSchema.make({ … })` that misses a required key makes Vitest print the whole schema AST: `make` throws an `Error` whose `cause` is the issue, and Vitest has no setting that shortens an error's own properties (`printBasicPrototype` shapes only the assertion diff, and `chaiConfig.truncateThreshold`, 0 in the house test settings so that a failed assertion's message shows the compared values whole, only that message). The one-line cause is the `path` of the issue, `path` of its `Pointer` issue, printed at the end of the output under `Serialized Error`; to read it as a message, decode the same value with `Schema.decodeUnknownSync(XSchema)(value)`, whose `SchemaError` prints `Missing key at ["setting"]`. A fixture builder in `tests/helpers/` that all tests share (`snapshotOf` for a `PluginSnapshot`) keeps a new required field to one edit.

## The module cache

- Vitest's module cache (`fsModuleCache`, on by default, in `node_modules/.vitest-cache`) keeps a transformed module between runs, keyed by the module's own text (a virtual module's by the text its `load` returns) and the configuration, never by the other files a transform reads.
  - It must be off (`fsModuleCache: false`, with the reason beside it) in a package where a plugin compiles a module from other files: a macro such as fumadocs-mdx's (a docs contribution's `vite.config.ts`, whose `docs-collection.ts` becomes the list of the content's files and whose MDX pages embed `examples/`), or a transform that inlines a file it reads.
  - A module with an `import.meta.glob` is skipped by Vitest itself, and a virtual module is safe, since its key is what it loads.
  - A stale cache shows as a test that sees an old file list or old text after a build or an edit; clearing it (`npx vp test --clearCache`, which runs no test) and running the suite again confirms it.
- Node keeps an imported module for the life of its process: a test that rewrites a configuration file in place and loads it again by the same path gets the first version, without a word. Write the changed one into a new folder or under a new name.

## Timeouts under load

- A test that passes alone and fails in a wide run has usually gone over its limit under CPU load. `npm run check:agent` says so where that is all that failed, with each test, its limit and how loaded the machine was, and it still fails. Run each named file alone, with the command it prints: a test that fails alone too hangs or does too much, and is a fault.
- To see it under load, run the file beside busy-loop spinners, one per core, each of which ends by itself after 40 s (`for i in $(seq $(getconf _NPROCESSORS_ONLN)); do node --input-type=module -e 'const end = Date.now() + 40_000; while (Date.now() < end);' & done; npx vp test run <file>`); a timeout error names the case.
- How a test chooses its limit:
  - Vitest's 5 s stay for every case that takes less than half a second alone. A limit is about ten times what the case takes alone, since a root check beside other sessions has loaded this repository's machines with five to eight times the work of their cores.
  - Cut a slower case's work first: read a fixture once for the suite, split a case that proves several things, and start no process a function call can stand for.
  - Give what stays heavy (a process, a browser, a compiler, a page that compiles) a limit of its own, for the case or the smallest suite that needs it, never for a whole package because of one case. It is a named constant whose comment says what takes the time (`RENDER_TIMEOUT` in `apps/docs/tests/helpers/route-response.ts`; the last argument of a case, or `describe(name, { timeout }, () => {})`).
  - A wait inside a test ends before the test's own limit, and its error says what it waited for and how long: the limit of Vitest only names the case.
  - Never raise a limit because a check failed at it before the case ran alone and was measured, and never retry.

## What holds for a whole run

- What holds for a whole test run, such as whether the machine has an old Node.js to test with, is a value a global setup finds once and hands to the tests with `project.provide` (`old-node-probe.ts` of `@microeinhundert/kit-foundation`), and a helper exports from `inject` (`oldNode` of `old-node.ts`); a test never reads such a value through `import.meta.env`, which holds the build-time defines of `src/app/import-meta-env.d.ts` only.
