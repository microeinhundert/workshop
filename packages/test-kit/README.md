# @microeinhundert/test-kit

This package contains helpers for the tests of any package: Playwright browsers and axe checks, scripted child processes, fixture repositories, git without the configuration of the machine, and assertions for Effect 4. The package is private.

## Usage

Import from an entry of the package, never from a file path:

```ts
import { scriptedSpawner } from '@microeinhundert/test-kit';
import { settled } from '@microeinhundert/test-kit/views';
```

In an agent session, the `console` output of a test shows only with `npx vp test run --silent=false` ([A test's output](../../docs/conventions/tests.md#a-tests-output)).

## Reference

Each helper is documented where it is declared. Each entry is for one test environment, so a test loads only what it can run:

- **`.`** contains what any Node.js test uses. It needs no DOM, Playwright or `node:zlib`. It is the only entry that a program in a real browser can import.
- **`./views`** waits for what a rendered page shows.
- **`./browsers`** loads Playwright and axe.
- **`./images`** reads `node:zlib`.
- **`./model-checks`** runs the TLA+ model of a package. The task cache keeps a result until a file that the run read changes. Thus a model check that loads only this entry does not run again because of another helper.
- **`./other-user`** and **`./compile-cache-setup`** each declare a key of Vitest's `ProvidedContext`. Only a run with their global setup provides that key. In `.`, the declaration would break the type of each Vite configuration that does not run the setup.
- **`./other-user-probe`** is the `globalSetup` file of `./other-user`.

### Moving the test clock past more than one sleep

`TestClock.adjust` moves past only the timers that exist when it runs. After a sleep, a fiber can do real file or process work before it sleeps again. A second `adjust` then finds no timer, and the test hangs sometimes. Wait for each sleep:

- `forkUntilSleeping(effect, length)` returns the fiber when the effect waits on a timer of exactly that length.
- `untilSleeping(fiber, length)` waits for the next sleep of that length.

```ts
const waited = Effect.fn(function* (poll: Effect.Effect<string>) {
  const fiber = yield* forkUntilSleeping(poll, INTERVAL);

  yield* TestClock.adjust(INTERVAL);
  yield* untilSleeping(fiber, INTERVAL);
  yield* TestClock.adjust(INTERVAL);

  return yield* Fiber.join(fiber);
});
```

- **Which sleep counts.** Only a sleep that the effect opened after the last wait counts, with the exact `length` that it had at the start. Timers of another length do not count, such as a shorter deadline of an earlier step.
- **Two timers of one length.** If the code opens them in sequence, the first one counts. Let a stand-in signal the work under the second one.
- **A deadline says nothing about the work under it.** The deadline exists as soon as that work waits for the first time, for example for a file. If the test is about a later step, also wait for a stand-in that says that the step runs (`startSignal`, `untilWritten`, `moduleStarted`).
- **Time limit.** Both waits fail the test after four seconds of real time, before the five seconds of Vitest end. The defect names the sleeps that they saw. For a test with a longer timeout, pass a longer limit.

### Asserting that a fiber was interrupted

In Effect 4, `Fiber.interrupt(fiber)` returns `Effect<void>`, not the exit of the fiber. To assert an interruption, await the fiber and check the exit:

```ts
const interrupted = Effect.fn(function* (fiber: Fiber.Fiber<void>) {
  yield* Fiber.interrupt(fiber);

  const exit = yield* Fiber.await(fiber);

  assert.isTrue(Exit.hasInterrupts(exit));
});
```

### Asserting what a test printed

A `layer(…)` block builds one test console for all its cases. To get one for each case, pass `buildPerTest: true` (`house/no-shared-console-reads`). The lines are `unknown`. `printedText` joins them into one text, and writes a line that is not text as JSON:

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

Effect reads configuration through the `ConfigProvider` service. `withEnvironment` replaces that provider for the effect under test, so there is no process state to set or restore:

```ts
const program = readSettings.pipe(withEnvironment({ TMPDIR: '/private/tmp' }));
```

The effect sees only the variables that you give. A variable in your shell cannot change the result. To add keys to the real environment instead, provide `ConfigProvider.layerAdd` yourself.

`withEnvironment` does not affect code that reads `process.env` itself, such as `os.tmpdir()` (which reads `TMPDIR`). Do not set the variable in the test: `house/no-vitest-spies` and `no-restricted-properties` refuse that. Put the lookup behind a service that the code already uses (`FileSystem`, `Path`, a `Config` read), and give the test a fake of it. For example, a fake `FileSystem` that reports a symlinked temporary folder simulates macOS.

## Limits

- `fixtureRepository` only writes files. It does not find workspaces, so install or link them yourself.
- The package contains no helper that knows one project.

## Development

Contributors read [`AGENTS.md`](AGENTS.md).
