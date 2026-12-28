# @microeinhundert/test-kit

Test support that knows nothing of any project, for a package's tests: Playwright browsers and axe checks, scripted child processes, fixture repositories, git isolated from the machine's configuration and recipes for asserting in Effect 4. The package is private.

## Usage

Import from one of the package's entries, never from a file path:

```ts
import { scriptedSpawner } from '@microeinhundert/test-kit';
import { renderedView } from '@microeinhundert/test-kit/views';
```

A test's `console` output shows in an agent session only with `npx vp test run --silent=false`: see [A test's output](../../docs/conventions/test-runs.md#a-tests-output).

## Reference

### Modules

Each row names the entry that exports the modules.

| Entry                | Path under `src/`                                                            | Gives                                                                                                                                                                                                                                                                                                                                          |
| -------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.`                  | `shared/lib/scripted-operation.ts`                                           | Scripted port operations that record their calls: `scriptedOperation` for a Promise or plain port, `scriptedEffect` for an Effect port                                                                                                                                                                                                         |
| `.`                  | `shared/lib/stand-in-spawners.ts`, `scripted-spawner.ts`, `process-exits.ts` | `ChildProcessSpawner` doubles: one per process outcome, one that answers by command line, and the exits they stand in with                                                                                                                                                                                                                     |
| `.`                  | `shared/lib/fixture-repository.ts`                                           | A temporary repository of workspace manifests and files, or the same files as a tree                                                                                                                                                                                                                                                           |
| `.`                  | `shared/lib/temporary-files.ts`                                              | Temporary folders that hold a file tree and are removed with the test's scope, and reads of JSON files in them                                                                                                                                                                                                                                 |
| `.`                  | `shared/lib/failing-file-system.ts`                                          | File systems whose one method fails, dies or never finishes                                                                                                                                                                                                                                                                                    |
| `.`                  | `shared/lib/overriding-file-system.ts`                                       | `overridingFileSystem`: a file system with core methods replaced and only the derived methods that read them built again, so a spread's stale `readFileString` or `glob` cannot bypass the override                                                                                                                                            |
| `.`                  | `shared/lib/listing-unknown.ts`                                              | `listingUnknown`: a file system whose listing types every entry `Unknown`, built with `overridingFileSystem` (so `glob` follows the new listing and the other methods are kept)                                                                                                                                                                |
| `.`                  | `shared/lib/sleeping-fiber.ts`                                               | `forkUntilSleeping`: a fork that waits until the effect under test sleeps for a given length, so the test clock moves past an existing timer; `untilSleeping` waits for the next sleep of a fiber it forked (below)                                                                                                                            |
| `.`                  | `shared/lib/real-time.ts`                                                    | `inRealTime(exchange, limit)`: runs an exchange with a real server or process on the real clock, with a test clock or without, and fails with a defect that names it after the limit, four seconds by default, before Vitest's own five                                                                                                        |
| `.`                  | `shared/lib/start-signal.ts`                                                 | `startSignal(step)`: the signal a stand-in gives once a step of the code under test has started, and the test's wait for it, which fails with a defect that names the step; `untilWritten(file)`: the same wait for a file a real process writes as it starts                                                                                  |
| `.`                  | `shared/lib/hanging-module.ts`                                               | `HANGING_MODULE`: the text of a module, such as a configuration, whose import never ends, and `moduleStarted(folder)`, which waits until it runs                                                                                                                                                                                               |
| `.`                  | `shared/lib/stepped-clock.ts`                                                | Clocks whose time of day jumps while the monotonic clock goes on, which `TestClock` moves together: `withRunawayWall(effect)` runs an effect on its own clock with the time of day an hour ahead each time it is read, so what measures time by it finds hours gone by; `steppedClock({ monotonic, wall })` reads what the given functions say |
| `.`                  | `shared/lib/unawaited-fiber.ts`                                              | `forkUnawaited(effect)`: a fork the test does not wait for as it ends, so the defect of a bounded join or interruption shows where the fiber cannot be interrupted; the end of the scope interrupts it                                                                                                                                         |
| `.`                  | `shared/lib/first-of.ts`                                                     | The first item of a list as an effect that fails when the list is empty                                                                                                                                                                                                                                                                        |
| `.`                  | `shared/lib/unused-crypto.ts`                                                | Web Crypto services for a test that never reaches encryption                                                                                                                                                                                                                                                                                   |
| `.`                  | `features/cli/lib/command-runs.ts`                                           | `commandRuns`: runs of an `effect/cli` command on arguments under a colourless formatter, a failure of the command or of its arguments given as a whole instance (without the `Runtime.errorReported` mark `Command.runWith` leaves on it)                                                                                                     |
| `.`                  | `shared/lib/schema-issues.ts`                                                | `refusalAt`, `unexpectedAt`, `missingAt`, `mistypedAt`: the message Effect gives a `SchemaError` for an issue of that kind at a path, so a test words its expectation without Effect's text                                                                                                                                                    |
| `.`                  | `shared/lib/json-text.ts`                                                    | Test values encoded to JSON text, and captured request bodies decoded                                                                                                                                                                                                                                                                          |
| `.`                  | `shared/lib/global-setup.ts`                                                 | `runGlobalSetup`: a Vitest global setup written as one scoped effect, with the teardown Vitest awaits closing its scope                                                                                                                                                                                                                        |
| `./other-user`       | `shared/lib/other-user.ts`                                                   | `probeAsNobody` and `canBecomeNobody`: a test that needs another user skips when the run cannot become `nobody`                                                                                                                                                                                                                                |
| `./other-user-probe` | `app/other-user-probe.ts`                                                    | The `globalSetup` file that hands `canBecomeNobody` the answer of `probeAsNobody`                                                                                                                                                                                                                                                              |
| `.`                  | `features/http/lib/fetch-stub.ts`, `http-client-stub.ts`                     | A scripted `fetch` (or one that never answers) with the requests it saw, and an HTTP client that sends through it                                                                                                                                                                                                                              |
| `.`                  | `features/logs/lib/*.ts`                                                     | The lines a run printed to the test console (`printedBy`, as the console keeps them and as text: one line per argument, so `Console.log('a', 'b')` gives two; `printedText` for the text of any such lines), and structured logs                                                                                                               |
| `.`                  | `features/metrics/lib/*.ts`                                                  | A fresh metric registry for a test case, and reads of a counter                                                                                                                                                                                                                                                                                |
| `./images`           | `features/images/lib/*.ts`                                                   | Real image bytes: PNG with controlled size, colour and profile, GIF, animated GIF, HEIC, ICO, JPEG 2000, JPEG segments and ICC profiles, and the `src` of an image that loads or errors in happy-dom                                                                                                                                           |
| `./views`            | `features/views/lib/*.ts`                                                    | Effect UI view hosts, server rendering and hydration, `settled` and `quiet` waits for a view's outcome, dialog scenes and axe checks of an element                                                                                                                                                                                             |
| `./browsers`         | `features/browsers/lib/*.ts`, `features/accessibility/lib/*.ts`              | Playwright browsers, contexts and pages scoped to a test, and axe checks of a page (details below)                                                                                                                                                                                                                                             |

### Browsers and accessibility

`features/browsers` starts Playwright's Chromium for a test's scope (`scopedBrowser`, with the build `installedChromium` finds where the pinned one is missing), a context (`scopedContext`), a page that has loaded (`scopedPage`) and a blank one whose content the case sets (`scopedBlankPage`), and caps Playwright's waits with a timeout that names the page (`waitedInTime`, `withinTime`, `settledInTime`); `BROWSER_CASE_TIMEOUT` is the case timeout of a test that starts its own browser. `features/accessibility` holds the one definition of the axe check: `axeTags` (WCAG 2.2 AA, plus axe's best practices with `bestPractices: true`), `analyzedPage` (axe on a Playwright page, with the rules to skip) and `axeProblems` (the report of the violations, led by where they were found when given). A suite names its own tags and skipped rules; the helpers know no React and no docs site.

### Scripted processes and fixture repositories

The `ChildProcessSpawner` doubles are of two kinds. `shared/lib/stand-in-spawners.ts` holds the constant spawners (`printingSpawner`, `hangingSpawner`, `hangingSpawnerAfter`, which first runs an effect such as a `startSignal`'s, `signalledSpawner`, `pausingSpawner`, `unspawnableSpawner`, `lostSpawner`, `standInSpawner` with an exit from `process-exits.ts`, such as `signalledExit`), `recordingSpawner` and `recordingStandIn`, and `withoutShell`. `shared/lib/scripted-spawner.ts` holds `scriptedSpawner`, which answers each command line with a `ProcessAnswer` (`printing`, `failing`, `signalled`, `HANGING`, `LOST` for a process whose exit is never observed, `UNSTARTABLE` for one whose spawn fails) and records what it started (its line, folder, environment, start time, `forceKillAfter` and whether it shares the terminal). They cover each outcome of `runBoundedProcess` of `effect-kit` (exit, timeout, signal, not started, lost).

`fixtureRepository({ workspaces, files, git })` writes a temporary folder of workspace manifests (and the root manifest that lists them) and files, as a git repository on `main` with `git: 'init'` or with one commit with `git: 'commit'`; `fixtureTree` gives the same files without a folder.

### Moving the test clock past more than one sleep

`TestClock.adjust` moves past the timers that exist when it runs. `forkUntilSleeping(effect, length)` gives the fiber once the effect waits on a timer of exactly that length, the one it had when it was opened, and waits past every other one, such as the shorter deadline of a step before; a fiber the clock woke may then do real file-system or process work before it sleeps again, so a second `adjust` waits for that sleep with `untilSleeping(fiber, length)`, and without it moves past nothing and hangs the test now and then:

```ts
const waited = Effect.fn(function* (poll: Effect.Effect<string>) {
  const fiber = yield* forkUntilSleeping(poll, INTERVAL);

  yield* TestClock.adjust(INTERVAL);
  yield* untilSleeping(fiber, INTERVAL);
  yield* TestClock.adjust(INTERVAL);

  return yield* Fiber.join(fiber);
});
```

It returns at once where the effect has ended, and takes only a fiber `forkUntilSleeping` forked. What it counts as the next sleep:

- One the effect opened since the last wait and, once the clock woke it, after that first waking. An older one that is still pending does not count, though it is as long.
- One of exactly `length`. The fork waits for the same. Where the code opens two timers of one length in turn, the first counts: have a stand-in signal the work under the second.

A pending deadline does not tell how far the work under it is. It is there as soon as that work first waits, which may be for a file it reads, long before the step the test means, so a test of what happens to that step also waits for a stand-in to say that it runs (`startSignal`, `untilWritten`, `moduleStarted`).

Both waits fail the test with a defect that names the sleep they missed and those they saw instead (`forkUntilSleeping: no sleep of 5m was pending after 4s of real time; it saw 30s (ended), 10m (pending)`) after four seconds of real time, before Vitest's own five are over; a test with a longer timeout can pass a longer limit as the last argument.

### Asserting that a fiber was interrupted

In Effect 4, `Fiber.interrupt(fiber)` returns `Effect<void>`, not the fiber's exit, so a test that asserts an interruption awaits the fiber afterwards and asks the exit:

```ts
const interrupted = Effect.fn(function* (fiber: Fiber.Fiber<void>) {
  yield* Fiber.interrupt(fiber);

  const exit = yield* Fiber.await(fiber);

  assert.isTrue(Exit.hasInterrupts(exit));
});
```

### Asserting what a test printed

A `layer(…)` block builds its test console once for all its cases unless it passes `buildPerTest: true` (`house/no-shared-console-reads`), and the lines are `unknown`, so `printedText` gives them as one text, a line that is no text as its JSON:

```ts
// A test console per case, so each reads only what its own run printed.
layer(Services, {
  buildPerTest: true,
})('Greeting', (it) => {
  it.effect('prints a greeting to standard error', () => {
    return Effect.gen(function* () {
      yield* Console.error('hello');

      const lines = yield* TestConsole.errorLines;

      assert.strictEqual(printedText(lines), 'hello');
    });
  });
});
```

### Running an effect under another environment variable

Effect reads configuration through the `ConfigProvider` service, so `withEnvironment` replaces the provider for the effect under test with one of the given variables only, with no process state to set or restore:

```ts
const program = readSettings.pipe(withEnvironment({ TMPDIR: '/private/tmp' }));
```

The real environment is left out, so a variable in the shell that runs the suite cannot change the result. To add keys beside the real environment instead, provide `ConfigProvider.layerAdd` yourself.

Code that reads `process.env` itself, such as `os.tmpdir()` (which reads `TMPDIR`), is out of its reach. The tests do not set the variable either, since `house/no-vitest-spies` and `no-restricted-properties` refuse the ways to do it. Put the lookup behind a service the code already takes (`FileSystem`, `Path`, a `Config` read) and give the test a fake of it: a fake `FileSystem` that reports a symlinked temporary folder simulates macOS without setting `TMPDIR`.

### Entries

The entries split by the environment a test runs in, so a test loads only what its environment can run: a single barrel would make every test load Playwright, axe, the Effect UI view hosts and `node:zlib`.

| Entry                                           | Barrel                           | Reason                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ----------------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@microeinhundert/test-kit`                     | `src/app/test-kit.ts`            | The helpers any Node test uses: free of a DOM, Playwright, `@effect/ui` and `node:zlib`, so a browser-mode suite may load it as well                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `@microeinhundert/test-kit/views`               | `src/app/views.ts`               | Bundle size and environment: the Effect UI view hosts need `@effect/ui` and a DOM                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `@microeinhundert/test-kit/browsers`            | `src/app/browsers.ts`            | Bundle size: loads Playwright and axe, which a test that never starts a browser must not load                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `@microeinhundert/test-kit/images`              | `src/app/images.ts`              | Server versus client: the PNG encoder reads `node:zlib`, which a suite that runs in a real browser cannot import                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `@microeinhundert/test-kit/other-user`          | `src/app/other-user.ts`          | Environment: declares the `canBecomeNobody` key of Vitest's `ProvidedContext`, which only a run with `./other-user-probe` as its global setup provides; in `.` the declaration reaches every program that loads the kit, and breaks the type of a Vite configuration that does not run the probe                                                                                                                                                                                                                                                        |
| `@microeinhundert/test-kit/other-user-probe`    | `src/app/other-user-probe.ts`    | A module Vitest loads by its own path: list it as a `globalSetup` file (`globalSetup: ['@microeinhundert/test-kit/other-user-probe']`); it keeps the `setup` export Vitest calls                                                                                                                                                                                                                                                                                                                                                                        |
| `@microeinhundert/test-kit/compile-cache-setup` | `src/app/compile-cache-setup.ts` | Environment: declares the `compileCache` key of Vitest's `ProvidedContext`, which only a run with a global setup made by `compileCacheSetup(<the kit's prefix>)` provides (`export const setup = compileCacheSetup('<kit>-')` in a setup file); in `.` the declaration reaches every program that loads the kit, and breaks the type of a Vite configuration that does not run the setup. The setup makes a folder of the run's own for Node's compile cache, so runs of a kit's bundled bin share no state through the package's `node_modules/.cache` |

A program that runs in a real browser may import `.` and no other entry of the kit; `./views` needs a DOM but no browser. `tests/app/test-kit.test.ts` walks every module `.` reaches and fails on an import of `node:zlib`, Playwright, axe or `@effect/ui`, and on a `declare module` or `declare global`.

## Limits

- `fixtureRepository` only writes files. It knows no workspace discovery, so installing or linking the workspaces is left to the caller.
- A helper that knows one project does not belong here.

## Development

Contributor notes are in [`AGENTS.md`](AGENTS.md).
