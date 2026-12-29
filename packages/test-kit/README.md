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

Every helper is documented where it is declared. The entries split by the environment a test runs in, so a test loads only what its environment can run:

- **`.`** holds what any Node test uses. It is free of a DOM, Playwright, `@effect/ui` and `node:zlib`, so a program that runs in a real browser may import it, and no other entry.
- **`./views`** needs `@effect/ui` and a DOM.
- **`./browsers`** loads Playwright and axe.
- **`./images`** reads `node:zlib`.
- **`./other-user`** and **`./compile-cache-setup`** each declare a key of Vitest's `ProvidedContext`, which only a run with their global setup provides. In `.` the declaration would reach every program that loads the kit, and break the type of a Vite configuration that does not run the setup. `./other-user-probe` is the `globalSetup` file of the first.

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

Only a sleep of exactly `length` that the effect opened since the last wait counts, and once the clock woke it, only one opened after that first waking. Where the code opens two timers of one length in turn, the first counts: have a stand-in signal the work under the second.

A pending deadline does not tell how far the work under it is. It is there as soon as that work first waits, which may be for a file it reads, long before the step the test means, so a test of what happens to that step also waits for a stand-in to say that it runs (`startSignal`, `untilWritten`, `moduleStarted`).

Both waits fail the test after four seconds of real time, before Vitest's own five are over, with a defect that names the sleeps they saw; a test with a longer timeout can pass a longer limit.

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

## Limits

- `fixtureRepository` only writes files. It knows no workspace discovery, so installing or linking the workspaces is left to the caller.
- A helper that knows one project does not belong here.

## Development

Contributor notes are in [`AGENTS.md`](AGENTS.md).
