# @microeinhundert/test-kit

Test support that knows nothing of any project, for every package's tests. Its one runtime `@microeinhundert/*` dependency is the `config` package `@microeinhundert/effect-kit` (its process runner), so any `app`, `library` or `tooling` package can use it in its tests; Turborepo's boundaries keep `config` packages from depending on it.

A helper that knows one project stays in that project's own test helpers.

A test's `console` output shows in an agent session only with `npx vp test run --silent=false`: see "Seeing a test's output" in [`docs/conventions.md`](../../docs/conventions.md).

## Browsers and accessibility

`features/browsers` starts Playwright's Chromium for a test's scope (`scopedBrowser`, with the build `installedChromium` finds where the pinned one is missing), a context (`scopedContext`) and a page that has loaded (`scopedPage`), and caps Playwright's waits with a timeout that names the page (`waitedInTime`, `withinTime`, `settledInTime`); `BROWSER_CASE_TIMEOUT` is the case timeout of a test that starts its own browser. `features/accessibility` holds the one definition of the axe check: `axeTags` (WCAG 2.2 AA, plus axe's best practices with `bestPractices: true`), `analyzedPage` (axe on a Playwright page, with the rules to skip) and `axeProblems` (the report of the violations, led by where they were found when given). A suite names its own tags and skipped rules; the helpers know no React and no docs site.

## Scripted processes and fixture repositories

`shared/lib/scripted-processes.ts` holds the `ChildProcessSpawner` doubles: constant spawners (`printingSpawner`, `hangingSpawner`, `signalledSpawner`, `pausingSpawner`, `unspawnableSpawner`, `standInSpawner` with an exit from `process-exits.ts`, such as `unobservedExit` for a lost process), `recordingSpawner` and `recordingStandIn`, `withoutShell`, and `scriptedSpawner`, which answers each command line with a `ProcessAnswer` (`printing`, `failing`, `signalled`, `HANGING`) and records what it started. They cover each outcome of `runBoundedProcess` of `effect-kit` (exit, timeout, signal, not started, lost).

`fixtureRepository({ workspaces, files, git })` writes a temporary folder of workspace manifests (and the root manifest that lists them) and files, as a git repository on `main` with `git: 'init'` or with one commit with `git: 'commit'`; `fixtureTree` gives the same files without a folder. It only writes files and knows no workspace discovery (`@microeinhundert/workspaces` would make a cycle), so installing or linking the workspaces stays in a project's own helper.

## Hermetic git

`git` (`shared/lib/hermetic-git.ts`) runs the git calls a test makes itself with no configuration of the machine's, a fixed identity and `main` as the first branch. `hermeticGit(effect)` gives the code under test the same environment: every git it starts runs with an empty global configuration of its own, no system configuration and none of the variables that point git elsewhere. Wrap the effect with it where a test reads what git reports through the code under test (a remote's URL, a configured value): a developer's global `url.<base>.insteadOf` would otherwise make the test pass on one machine and fail on another. The wrapped effect shares the caller's scope, so the empty config file lives until that scope closes and a resource the effect leaves in scope stays open. A piped command (`PipedCommand`) passes through unchanged, and a service that captured the spawner when its layer was built does not see the replacement: build such a service inside the wrapped effect.

## Asserting that a fiber was interrupted

In Effect 4, `Fiber.interrupt(fiber)` returns `Effect<void>`, not the fiber's exit, so a test that asserts an interruption awaits the fiber afterwards and asks the exit:

```ts
const interrupted = Effect.fn(function* (fiber: Fiber.Fiber<void>) {
  yield* Fiber.interrupt(fiber);

  const exit = yield* Fiber.await(fiber);

  assert.isTrue(Exit.hasInterrupts(exit));
});
```

(`tests/shared/lib/scripted-processes.test.ts` does so for a process that pauses before it hangs.)

## Asserting what a test printed

A `layer(…)` block builds its test console once for all its cases unless it passes `buildPerTest: true` (`house/no-shared-console-reads`), and the lines are `unknown`, so they go through `String` before `Array.join` (`restrict-template-expressions` refuses them in a template, `prefer-pipe` a `.join` call):

```ts
// A test console per case, so each reads only what its own run printed.
layer(Services, {
  buildPerTest: true,
})('Greeting', (it) => {
  it.effect('prints a greeting to standard error', () => {
    return Effect.gen(function* () {
      yield* Console.error('hello');

      const lines = yield* TestConsole.errorLines;

      assert.strictEqual(Array.join(Array.map(lines, String), '\n'), 'hello');
    });
  });
});
```

## Running an effect under another environment variable

The kit has no helper for it: Effect reads configuration through the `ConfigProvider` service, so a test replaces the provider for the effect under test, with no process state to set or restore:

```ts
const program = Effect.provide(readSettings, ConfigProvider.layer(ConfigProvider.fromUnknown({ TMPDIR: '/private/tmp' })));
```

(`ConfigProvider.layerAdd` adds keys beside the real environment.) That is the whole helper, so a wrapper would only rename it.

Code that reads `process.env` itself, such as `os.tmpdir()` (which reads `TMPDIR`), is out of its reach. The tests do not set the variable either, since `house/no-vitest-spies` and `no-restricted-properties` refuse the ways to do it. Put the lookup behind a service the code already takes (`FileSystem`, `Path`, a `Config` read) and give the test a fake of it: a fake `FileSystem` that reports a symlinked temporary folder simulates macOS without setting `TMPDIR`.
