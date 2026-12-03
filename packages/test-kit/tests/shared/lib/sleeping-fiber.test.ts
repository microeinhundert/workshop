import { assert, it } from '@effect/vitest';
import { Duration, Effect, Fiber, Option } from 'effect';
import { TestClock } from 'effect/testing';

import { forkUntilSleeping } from '#src/shared/lib/sleeping-fiber.ts';

/**
 * Work on the real clock, as real file-system or process work takes: the test clock does not move it on.
 */
const realWork = Duration.millis(20).pipe(Effect.sleep, TestClock.withLive);

it.effect('gives the fiber once its timer is pending, after real work that came before the timer', () => {
  return Effect.gen(function* () {
    const fiber = yield* forkUntilSleeping(realWork.pipe(Effect.andThen(Effect.sleep(Duration.minutes(1))), Effect.as('woke')));

    yield* TestClock.adjust(Duration.minutes(1));
    const woke = yield* Fiber.join(fiber);

    assert.strictEqual(woke, 'woke');
  });
});

it.effect('lets a deadline pass once the work it bounds has started', () => {
  return Effect.gen(function* () {
    const fiber = yield* forkUntilSleeping(realWork.pipe(Effect.andThen(Effect.never), Effect.timeoutOption(Duration.seconds(5))));

    yield* TestClock.adjust(Duration.seconds(5));
    const outcome = yield* Fiber.join(fiber);

    assert.isTrue(Option.isNone(outcome));
  });
});

it.effect('given a deadline, waits past longer timers the effect starts before the one of that deadline', () => {
  return Effect.gen(function* () {
    const fiber = yield* forkUntilSleeping(realWork.pipe(Effect.andThen(Effect.timeoutOption(Effect.never, Duration.seconds(5))), Effect.timeoutOption(Duration.minutes(1))), Duration.seconds(5));

    yield* TestClock.adjust(Duration.seconds(5));
    const outcome = yield* Fiber.join(fiber);

    assert.isTrue(Option.exists(outcome, Option.isNone));
  });
});

it.effect('leaves out a timer of other work on the clock, started before the effect or while it waits', () => {
  return Effect.gen(function* () {
    yield* Duration.seconds(1).pipe(Effect.sleep, Effect.forkChild);
    yield* realWork.pipe(Effect.andThen(Effect.sleep(Duration.seconds(2))), Effect.forkChild);
    yield* Effect.yieldNow;

    const defect = yield* forkUntilSleeping(Effect.never, Duration.seconds(5), Duration.millis(50)).pipe(
      Effect.as(''),
      Effect.catchDefect((cause) => {
        return Effect.succeed(globalThis.String(cause));
      }),
    );

    assert.include(defect, 'no sleep of at most 5s was pending');
  });
});

it.effect('gives the fiber of an effect that ends without sleeping', () => {
  return Effect.gen(function* () {
    const fiber = yield* forkUntilSleeping(realWork.pipe(Effect.as('done')));

    const done = yield* Fiber.join(fiber);

    assert.strictEqual(done, 'done');
  });
});

it.effect('fails the test, naming the timer it waited for, when no such timer is pending within the limit', () => {
  return Effect.gen(function* () {
    const defect = yield* forkUntilSleeping(Effect.never, Duration.seconds(5), Duration.millis(50)).pipe(
      Effect.as(''),
      Effect.catchDefect((cause) => {
        return Effect.succeed(globalThis.String(cause));
      }),
    );

    assert.strictEqual(defect, 'forkUntilSleeping: no sleep of at most 5s was pending after 50ms of real time');
  });
});
