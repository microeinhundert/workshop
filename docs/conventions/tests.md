# Tests

## What a test states

- A test states current behaviour, never history: no issue number as its label, no "no longer", "old" or "fixed" in its name, no case that checks a removed behaviour is absent. When behaviour changes, the affected tests are rewritten, and the reason goes in the commit and the issue. A mutant that switches off one part of the design to show that part is needed is current behaviour, named by what the part prevents.
  - A known bug is asserted as it behaves today, with a comment that says what is wrong and names its issue, never expected to fail (`house/no-expected-failure`).

## The shape of a case

- The file's top-level `describe` (or `layer(…)` block) is titled after the module or aspect under test in plain words (`'Deletion copy'`); nested ones only group cases that share a setup. A test's name states the observable behaviour in the third-person present tense (`'reuses the stored result'`), so the suite reads as the module's documentation. Each case reads arrange, act, assert, with one blank line between the phases.
- `it.effect` for every case that runs an Effect; `it.live` only where real time must pass; plain `it` only for pure synchronous functions. Tables use `it.each` or `it.effect.each`, properties `it.prop` or `it.effect.prop` with `Schema` arbitraries.
- Values are built through their schemas and constructors, and responses and stored records are decoded through their `Schema` before assertions. Recurring fixtures live in one `tests/helpers/` module each.

## Assertions

- Chai's `assert`, and `@effect/vitest/utils` for Effect data. Assert on whole values with `deepStrictEqual` where the value is the behaviour, and on the relevant part where the rest is incidental.
- A case that checks a type asserts it with `expectTypeOf(value).toEqualTypeOf<Expected>()`, or `.not.toExtend<Rejected>()` for a type that must be refused. A `@ts-expect-error` line alone is no assertion.

## Failures

- A typed failure is read with `Effect.flip` and asserted as a value, by its `_tag` or with `deepStrictEqual` of `@effect/vitest/utils` against a constructed error. Chai's deep equality compares an `Error` by its `name`, `message` and `code` only, and passes one whose other fields differ. `house/no-chai-failure-comparison` cannot see a failure class of another package, nor one the file imports or holds in a `let`.
  - A test runs a command with `commandRuns(command)` of `@microeinhundert/test-kit`, whose text does not change with the terminal's colours.
  - A case that runs a program as a process and expects it to refuse asserts the reason it prints beside the exit code, since a program that fails can end with the same one.
  - Where a case already holds the `Exit`, it asserts `Option.map(Exit.findErrorOption(exit), Struct.get('_tag'))`, which is `Option.none()` for a defect or an interruption.
  - An outcome that may succeed or fail is read with `Effect.result` and `assertSuccess`/`assertFailure`; defects and interruptions with `Effect.exit` and `assertExitFailure`, or `Cause.hasDies`/`Cause.hasInterruptsOnly` of its cause.
  - "It failed" is no assertion (`Exit.isFailure`, `Result.isFailure`, the tag `ShowHelp`), since any refusal passes it: assert what the refusal says (`house/no-exit-failure-assertion`).

## Test files and helpers

### The suites of a module

- A further suite for the same module, by aspect or to stay within `max-lines`, is `<module>.<aspect>.test.ts` next to it. It splits by concern, never by count: every case of one behaviour the module has (a flag, an input kind, a failure mode) moves out together, named by that concern. The cases that stay are the module's main path. A test helper splits the same way, by the kind of fixture it builds.

### Tests of what is no module

- A test of a TLA+ model's exit codes is `<module>.model-checks.test.ts`, beside the module the model describes.
- A test of a file that is no module (a stylesheet, a document) is `tests/files/<name>.test.ts`, named after what it checks. Do not hang either on an unrelated module's name.

### Configuration has no test

- No unit tests of the repository's own manifests, `turbo.json`, configuration files or release workflows: a test that asserts their fields restates the file. Test the code that reads such a file instead, over fixtures.
- Where the line falls: a test may run the program that loads such a file, and assert what the program does (a packed tarball installed into another project, the agent hooks deciding under the repository's `harness.config.ts`, the workflow checks of `@microeinhundert/repository-checks`).

### Wording has no test

- A test of a document or a docs page checks what the code decides: that a command, a key or a path it names exists, that its example runs, that a message it quotes is the one the program writes. No test pins the page's own text, a heading, the order of its sections or its style. The one exception is what the docs of all projects share: the shell's `sharedGuidesSuite` holds the titles, addresses and order of the shared pages, since one project alone cannot show that it left the shape.

### Helpers

- A script that a test spawns as a process of its own is a plain Node file in `tests/fixtures/spawned/<name>.mjs`, never a string in a helper.
- A helper that knows nothing of the application lives in [`@microeinhundert/test-kit`](../../packages/test-kit/README.md); a double that knows a port of its package stays in that package's `tests/helpers/`, imported through `#tests/helpers/<name>.ts`. A helper exports operations named for the intent they serve and holds no assertions unless its name says it asserts.
- A shell script of a test runs on macOS and on Linux, whose `sh` is dash and whose tools are GNU's or a rewrite of them. One that uses `set -m` runs in `bash`: without a terminal, dash leaves the job in the script's own process group, so a test about a daemon has none and may pass all the same. Ask a tool for its form by a flag instead of relying on its default (`grep -Hrn`).
- A test-support module in a package's `src/` fails a test with `assert` from `vite-plus/test`, the one form lint allows there. How it registers tests is a parameter with the Vitest registration as its default, so its own test records the registration (`packages/oxlint-config/src/shared/lib/rule-tester.ts`).

## Services and doubles

### Dependencies as layers

- A test provides its dependencies as layers, never by calling `Effect.run*`, and anything it acquires is released with its scope.
  - Suites sharing one stateless setup use `layer(…)` from `@effect/vitest`; a case that needs fresh state builds it inside the case.
  - An application-level test runs the application through a helper that ends it with the test's scope (`runningLauncher`), and swaps services by passing replacement layers, which the composition merges after its defaults so that they win; the composition takes no service objects or override flags.
  - A defect is injected by replacing an adapter with one whose call dies (`Effect.die`), not by breaking a platform service the defect report itself needs.
  - Test doubles of the project's ports are layers over Effect state (`Ref`, `MutableRef`, `Deferred`, `Queue`) in `tests/helpers/`; they record calls in that state, and the case reads it back.
  - A port whose answers a case scripts is a `scriptedEffect` of `@microeinhundert/test-kit`, or a `scriptedOperation` for a Promise or plain port. When the service a suite provides differs per case, the suite provides one layer over a module-scope `scriptedEffect`, rather than one test file per script.
  - Foreign APIs are doubled at the seam the code exposes: `fetch` is a `scriptedFetch` provided as `FetchHttpClient.Fetch`.

### Browser globals

- Code that reads a browser global (`navigator.clipboard`, `window.matchMedia`) takes it through a seam that a test can fill, since lint bars stubbing globals: a layer built on a thunk that reads the global each time it runs, `Clipboard.layerFrom(() => navigator.clipboard)`; a plain function takes the global as a parameter with a default. The browser is only asked when the code runs, so a server render can hold the layer.

### Promise-based callbacks

- A stand-in for a Promise-based callback API (Playwright's `test.step`) is a plain function: bookkeeping in a `MutableRef`, cleanup with `.finally`, no `async`, no `try` and no runtime of its own. A case that observes it while the body is blocked forks the call with `startImmediately: true`, reads, then succeeds a `Deferred` the body awaits and joins the fiber.
- Code under test takes what runs its Effects as a parameter, so the test passes `Effect.runPromiseWith` over its own context (`yield* Effect.context()`), keeping its services, clock and interruption.

### State between test files

- Vitest runs with `isolate: false`, so the test files of one worker share a module graph. State a test changes lives in its own scope or is reset when the test starts, and process-wide registrations happen once per module: a case that reads a counter runs under `withFreshMetrics` (`@microeinhundert/test-kit`), since `Metric.MetricRegistry` is one per process. Check a change to this area with `vp test --sequence.shuffle.files` and with `vp test --maxWorkers=1`.

## Time and waiting

- Virtual time with `TestClock.adjust` inside `it.effect`; coordination with `Deferred`, `Latch` or `Fiber.join`, never sleeps. `Effect.runPromise`/`runSync` appear only where a Promise or a synchronous callback is handed to a foreign API.
- Real I/O that must progress before a clock step is let through with `Duration.millis(20).pipe(Effect.sleep, TestClock.withLive)`, with the comment `house/no-live-clock-in-effect-tests` asks for (`realWork` of `sleeping-fiber.test.ts` in `@microeinhundert/test-kit`).
- A wait is on the state the test asserts. It keeps a bound when the claim is about promptness, below any timeout of the code under test that would end the wait by another route.
- Component tests wait for the page's observable outcome with `settled` (`@microeinhundert/test-kit/views`). An assertion that something did not happen first waits with `quiet`, and a state that lasts only a transition is recorded with `heldAtAnyMoment` from before it starts, since it can pass between two looks of `settled`. A browser suite uses `it.live`, since its page moves on real time.

## Running tests

### One suite, the coverage run and what runs apart

- **One suite** runs from the package's folder with `npx vp test run <file>`, and from the repository root with `npx vp test run --root <package> <file>`.
- **`npm run test:coverage`** fails below 90% of a package's lines, branches or functions.
- **Suites that take minutes or reach a live service run apart**, in neither. A kind has one name, listed in `SUITES_APART` of `@microeinhundert/oxlint-config`: its files are `*.<name>.test.ts`, its script `npm run test:<name>` and its configuration `<name>.config.ts`, so one file runs with `npx vp test run --config <name>.config.ts <file>`.
  - **`model-checks`**: the checks of the TLA+ models.
  - **`every-page`**: the checks of every page of a docs site. CI runs them on `main` and not on a pull request.
  - **`live`**: the contracts against the live services. Neither CI nor the root check runs them, and an agent does not start them.
- **No environment variable chooses which suites run**: one only sets a parameter of a run, such as `DOCS_PAGES`. A suite that needs other settings within the usual run is a Vitest project, chosen by folder or file name (such as `*.timing.test.ts`), and one that needs what a machine may lack skips itself.
- **Kept outputs** (`toMatchFileSnapshot`) are written anew with `--update`, last on the line: before a file's name it takes the name as its value, and every suite runs.

### A stale build

- **A package script builds first**: `npm run lint`, `typecheck`, `test`, `test:coverage` and `test:every-page` build a `dist/` they read that is missing or older than its sources.
- **`npx vp test` skips those scripts.** A kit's test run then builds its bundle in its global setup, unless `<KIT>_TEST_NO_BUILD=true` keeps it from it. A docs site's test run builds nothing: run its `npm run build` after a change.
- **Two runs of one package share its build**: end one before you start the next.

### A test's output

- In an agent session (`AI_AGENT`) Vitest hides the console output of a passing test: run `npx vp test run --silent=false <file>` to see it. `it.effect` swaps in `TestConsole`, so `Console.log` and `Effect.log` write to `TestConsole.logLines` and never to the terminal, with any flag.
- A fixture built with `XSchema.make({ … })` that misses a required key makes Vitest print the whole schema AST. The cause is the `path` at the end, under `Serialized Error`; to read it as a message, decode the same value with `Schema.decodeUnknownSync(XSchema)(value)`.

### The module cache

- Vitest's module cache (`fsModuleCache`, on by default) keys a transformed module by its own text and the configuration, never by the other files a transform reads. It must be off (`fsModuleCache: false`, with the reason beside it) in a package where a plugin compiles a module from other files, such as fumadocs-mdx's macro.
  - A stale cache shows as a test that sees an old file list or old text after an edit; `npx vp test --clearCache` and a second run confirm it.
- Node keeps an imported module for the life of its process: a test that rewrites a configuration file in place and loads it again gets the first version, without a word. Write the changed one under a new name.

### Timeouts under load

- A test that passes alone and fails in a wide run has usually gone over its limit under CPU load; `npm run check:agent` says so where that is all that failed. Run each named file alone: a test that fails alone too is a fault.
- To see it under load, run the file beside one busy loop per core: `for i in $(seq $(getconf _NPROCESSORS_ONLN)); do node --input-type=module -e 'const end = Date.now() + 40_000; while (Date.now() < end);' & done; npx vp test run <file>`.
- How a test chooses its limit:
  - Vitest's 5 s stay for every case that takes less than half a second alone. A limit is about ten times what the case takes alone, since a root check beside other sessions loads the machines five to eight times over.
  - Cut a slower case's work first: read a fixture once for the suite, split a case that proves several things, and start no process a function call can stand for.
  - What stays heavy gets a limit of its own, for the case or the smallest suite that needs it: a named constant whose comment says what takes the time.
  - A wait inside a test ends before the test's own limit, and its error says what it waited for and how long.
  - Never raise a limit because a check failed at it before the case ran alone and was measured, and never retry.

### What holds for a whole run

- What holds for a whole test run, such as whether the machine has an old Node.js to test with, is found once by a global setup and handed over with `project.provide`, and a helper exports it from `inject` (`old-node-probe.ts` of `@microeinhundert/kit-foundation`). A test never reads it through `import.meta.env`, which holds build-time defines only.
