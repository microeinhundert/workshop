import { noLiveClockInEffectTests } from '#src/app/lint/no-live-clock-in-effect-tests.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The imports of a test file that runs Effect tests on the test clock.
 */
const IMPORTS = "import { it, layer } from '@effect/vitest'; import { Effect } from 'effect'; import { TestClock } from 'effect/testing';";

/**
 * A test file that waits on the live clock inside an `it.effect` body, reported once.
 */
const live = (code: string) => {
  return {
    code: `${IMPORTS} ${code}`,
    errors: [
      {
        messageId: 'liveClock',
      },
    ],
  };
};

ruleTester.run('house/no-live-clock-in-effect-tests', noLiveClockInEffectTests, {
  invalid: [
    live('it.effect("waits", () => { return Effect.gen(function* () { yield* Effect.sleep("1 second"); }).pipe(TestClock.withLive); });'),
    live('it.effect("waits", () => { return Effect.gen(function* () { const outcome = yield* run.pipe(TestClock.withLive); }); });'),
    live('it.effect("waits", () => { return TestClock.withLive(Effect.sleep("1 second")); });'),
    live('it.effect.skip("waits", () => { return run.pipe(TestClock.withLive); });'),
    live('it.effect.each([1, 2])("waits %s", (n) => { return run.pipe(TestClock.withLive); });'),
    live('layer(Services)("suite", (it) => { it.effect("waits", () => { return run.pipe(TestClock.withLive); }); });'),
    live('it.effect("waits", () => { return Effect.gen(function* () { // The process is real.\n yield* run.pipe(TestClock.withLive); }); });'),
    live('const settle = Duration.millis(50); it.effect("waits", () => { return Effect.gen(function* () { yield* Effect.sleep(settle).pipe(TestClock.withLive); }); });'),
    live('const settle = TestClock.withLive(Effect.sleep(Duration.millis(100))); it.effect("waits", () => { return Effect.gen(function* () { yield* settle; yield* TestClock.adjust("1 second"); yield* settle; }); });'),
    live('const realTurn = Effect.sleep("1 millis").pipe(TestClock.withLive, Effect.andThen(TestClock.adjust("1 second"))); it.effect("waits", () => { return Effect.repeat(realTurn, { times: 30 }); });'),
    live('const realWork = Duration.millis(20).pipe(Effect.sleep, TestClock.withLive); layer(Services)("suite", (it) => { it.effect("waits", () => { return realWork; }); });'),
    {
      code: `import * as Testing from 'effect/testing'; ${IMPORTS} it.effect("waits", () => { return run.pipe(Testing.TestClock.withLive); });`,
      errors: [
        {
          messageId: 'liveClock',
        },
      ],
    },
    {
      code: `${IMPORTS} it.effect("waits", () => { return run.pipe(TestClock.withLive); });`,
      errors: [
        {
          message:
            '`TestClock.withLive` in an `it.effect` body, or in a constant one names, waits on real time, which is slow and fails on a loaded machine. Fork the effect that sleeps, move the test clock past its wait with `TestClock.adjust`, then join it. A test that must wait on a real child process, whose deadline never comes on the test clock, states why in a `// Live clock: <why>` comment on the line above the statement that holds the call (or above the call itself); a suite of such tests passes `excludeTestServices: true` to its top-level `layer(…)` instead.',
        },
      ],
    },
  ],
  valid: [
    `${IMPORTS} it.effect("advances", () => { return Effect.gen(function* () { const fiber = yield* Effect.forkChild(Effect.sleep("1 second")); yield* TestClock.adjust("1 second"); yield* Fiber.join(fiber); }); });`,
    `${IMPORTS} it.live("waits", () => { return run.pipe(TestClock.withLive); });`,
    `${IMPORTS} const realTurn = Effect.sleep("1 millis").pipe(TestClock.withLive);`,
    `${IMPORTS}\n/**\n * Work on the real clock.\n *\n * Live clock: the case is about work the test clock does not move on.\n */\nconst realWork = Effect.sleep("20 millis").pipe(TestClock.withLive); it.effect("waits", () => { return realWork; });`,
    `${IMPORTS}\n// Live clock: the case is about work the test clock does not move on.\nconst realWork = Effect.sleep("20 millis").pipe(TestClock.withLive); it.effect("waits", () => { return realWork; });`,
    `${IMPORTS} const realTurn = Effect.sleep("1 millis").pipe(TestClock.withLive); it.live("waits", () => { return realTurn; });`,
    `${IMPORTS} const hostNow = TestClock.withLive(DateTime.now); it.effect("reads the host's time", () => { return hostNow; });`,
    `${IMPORTS} const settled = (work) => { return Effect.andThen(TestClock.withLive(Effect.sleep("1 millis")), work); }; it.effect("waits", () => { return settled(run); });`,
    `${IMPORTS} const concurrently =(requests) => { return TestClock.withLive(Effect.all(requests)); };`,
    `${IMPORTS} it.effect("waits on a process", () => { return Effect.gen(function* () {\n // Live clock: the formatter is a real child process, whose deadline never comes on the test clock.\n const outcome = yield* run.pipe(TestClock.withLive); }); });`,
    `${IMPORTS} it.effect("waits on a process", () => {\n // Live clock: the adapter is a real child process.\n return Effect.gen(function* () { yield* run; }).pipe(TestClock.withLive); });`,
    `${IMPORTS} it.effect("runs", () => { return run.pipe(Effect.withLive); });`,
    "import { it } from '@effect/vitest'; const TestClock = { withLive: (effect) => effect }; it.effect('runs', () => { return run.pipe(TestClock.withLive); });",
  ],
});
