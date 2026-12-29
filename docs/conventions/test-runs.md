# Running tests

## One suite, the coverage run and the model checks

- **One suite** runs from the package's folder with `npx vp test run <file>`, and from the repository root with `npx vp test run --root <package> <file>`.
- **`npm run test:coverage`** fails below 90% of a package's lines, branches or functions.
- **The model checks** (`tests/**/*.model.test.ts`) are in neither: `npm run test:models` runs them, one file with `npx vp test run --config model-checks.config.ts <file>`.

## A stale build

- **A package script builds first**: `npm run lint`, `typecheck`, `test` and `test:coverage` build a `dist/` they read that is missing or older than its sources.
- **`npx vp test` skips those scripts.** A kit's test run then builds its bundle in its global setup, unless `<KIT>_TEST_NO_BUILD=true` keeps it from it. A docs site's test run builds nothing: run its `npm run build` after a change.
- **Two runs of one package share its build**: end one before you start the next.

## A test's output

- In an agent session (`AI_AGENT`) Vitest hides the console output of a passing test: run `npx vp test run --silent=false <file>` to see it. `it.effect` swaps in `TestConsole`, so `Console.log` and `Effect.log` write to `TestConsole.logLines` and never to the terminal, with any flag.
- A fixture built with `XSchema.make({ … })` that misses a required key makes Vitest print the whole schema AST. The cause is the `path` at the end, under `Serialized Error`; to read it as a message, decode the same value with `Schema.decodeUnknownSync(XSchema)(value)`.

## The module cache

- Vitest's module cache (`fsModuleCache`, on by default) keys a transformed module by its own text and the configuration, never by the other files a transform reads. It must be off (`fsModuleCache: false`, with the reason beside it) in a package where a plugin compiles a module from other files, such as fumadocs-mdx's macro.
  - A stale cache shows as a test that sees an old file list or old text after an edit; `npx vp test --clearCache` and a second run confirm it.
- Node keeps an imported module for the life of its process: a test that rewrites a configuration file in place and loads it again gets the first version, without a word. Write the changed one under a new name.

## Timeouts under load

- A test that passes alone and fails in a wide run has usually gone over its limit under CPU load; `npm run check:agent` says so where that is all that failed. Run each named file alone: a test that fails alone too is a fault.
- To see it under load, run the file beside one busy loop per core: `for i in $(seq $(getconf _NPROCESSORS_ONLN)); do node --input-type=module -e 'const end = Date.now() + 40_000; while (Date.now() < end);' & done; npx vp test run <file>`.
- How a test chooses its limit:
  - Vitest's 5 s stay for every case that takes less than half a second alone. A limit is about ten times what the case takes alone, since a root check beside other sessions loads the machines five to eight times over.
  - Cut a slower case's work first: read a fixture once for the suite, split a case that proves several things, and start no process a function call can stand for.
  - What stays heavy gets a limit of its own, for the case or the smallest suite that needs it: a named constant whose comment says what takes the time.
  - A wait inside a test ends before the test's own limit, and its error says what it waited for and how long.
  - Never raise a limit because a check failed at it before the case ran alone and was measured, and never retry.

## What holds for a whole run

- What holds for a whole test run, such as whether the machine has an old Node.js to test with, is found once by a global setup and handed over with `project.provide`, and a helper exports it from `inject` (`old-node-probe.ts` of `@microeinhundert/kit-foundation`). A test never reads it through `import.meta.env`, which holds build-time defines only.
