# Testing Effect code

`node_modules/effect/ai-docs/src/09_testing/` shows the basic forms, [the test conventions](../../../../docs/conventions/tests.md) hold the rules of every test, and the JSDoc of `@microeinhundert/test-kit` says what each helper named here does. This file holds the traps.

## Clock and console

- **Every `it.effect` runs on the test clock**, which starts at 0 and never moves by itself. An `Effect.sleep`, a `Schedule` or an `Effect.timeout` the test does not drive hangs until Vitest's own timeout, whose message does not name the clock. Fork the effect, `TestClock.adjust` past the wait, then `Fiber.join`.
- **A `layer(…)` block has no `it.live`.** Its `it.effect` runs on the test clock too, and a wait for a real child process that polls or retries stalls there.
  - A suite on real time passes `excludeTestServices: true` to the top-level `layer(…)`; a nested `it.layer` does not take the option.
  - One exchange with a real server or process goes through `inRealTime('<what>')`, which bounds it and names it where it hangs. Another single call runs under `TestClock.withLive`, with the `// Live clock: <why>` comment lint asks for.
  - The `timeout` of a `layer(…)` bounds its build and release alone; slow work inside a case needs the case's own.
- **A block shares its test console and clock between its cases** unless it passes `buildPerTest: true`, on the outermost `layer(…)`: a nested block still reads the outer one's console. `printedBy` gives the lines of one run.
- **A deadline that starts after real I/O** starts at an unknown moment, and an `adjust` before it moves past nothing. `forkUntilSleeping(effect, deadline)` gives the fiber once the code sleeps for exactly that long, and `untilSleeping(fiber, interval)` waits for the next sleep of one that polls.
  - Pass the length the code gives the timer, not what is left of it. It cannot tell two sleeps of one length apart.
  - A pending deadline does not say how far the work under it is, so a test that something is stopped can pass though it never ran. Wait for a stand-in's `startSignal` as well, and prove the test by a run in which the step never starts.
- **`TestClock.setTime` to an earlier time** moves the time of day alone, which is how a test sets the clock back. A pending sleep then wakes late, which a real one does not, so test a wait with a clock whose `sleep` is the live one's.
- **A real file's modification time** lies in the future of a clock that starts in 1970: call `TestClock.setTime` first, or set the files' times relative to `DateTime.now`. A server a fixture starts runs on the real clock, so a test that compares its dates is an `it.live`.

## Fibers and interruption

- A test awaits its own `Effect.forkChild` children as it ends. One that may not end when interrupted hides the defect behind Vitest's bare timeout, so fork it with `forkUnawaited`.
- Assert an interruption on the exit: `Fiber.interrupt(fiber)`, then `Exit.hasInterrupts(yield* Fiber.await(fiber))`.
- `Fiber.interrupt` completes only once the fiber has ended. Where the pause may sit in an uninterruptible acquire, fork the interrupt, adjust the clock past the pause, then join it.
- `PubSub.takeAll` suspends on an empty subscription, so a test that nothing was published hangs on it; read with `PubSub.takeUpTo(subscription, n)`, with `n` above the most the flow can publish, so that a duplicate shows.

## Stand-ins

- Six methods of a `FileSystem` (`exists`, `glob`, `readFileString`, `stream`, `sink`, `writeFileString`) are derived from the core ones when it is made, so a spread that replaces `readFile` leaves `readFileString` on the original. `overridingFileSystem(fileSystem, { readFile })` rebuilds them.
- `git` of `@microeinhundert/git/testing` gives each run an empty temporary global configuration, never `/dev/null`, which a `git config --global` would replace with a regular file for the whole machine.
- `neverAnswering` is the `fetch` for a test of a deadline.
- A Vitest global setup is one scoped effect run by `runGlobalSetup(setup, layer)`: the teardown closes its scope, and a setup that fails releases at once.

## Property tests

- `Property exhausted after N run(s) and M discard(s)` means that an arbitrary rejects nearly every sample (a sparse `Schema.isPattern`, a rare predicate, an `Arbitrary.filter`); the message does not name the filter. Build valid values directly: `Schema.Literals`, a narrow base schema mapped with `Arbitrary.map`, or `Arbitrary.all({ … })`. Raise `maxDiscards` only for a filter that is merely slow.
- `size`, 10 by default, bounds how long an array or a string grows, up to the larger of it and the `isMinLength`: a schema of 30 to 60 elements makes only ones of 30 until `size` is above 30.
- `new TestSchema.Asserts(S)` compares failure messages exactly; copy them from a first failing run.

## In-memory clients

- `RpcTest.makeClient(group)` needs the group's handler layer and a `Scope`, and serializes nothing. `McpTest.makeClient` skips HTTP, so it sees no `HttpServerRequest` and no admission check: list contracts with it, and call tools over HTTP.
