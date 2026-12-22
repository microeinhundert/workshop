import { assert, it } from '@effect/vitest';
import { Deferred, Duration, Effect, Fiber, Option } from 'effect';
import { TestClock } from 'effect/testing';

import { forkUntilSleeping, untilSleeping } from '#src/shared/lib/sleeping-fiber.ts';

/**
 * Work on the real clock, as real file-system or process work takes.
 *
 * Live clock: the cases are about work the test clock does not move on, which only a wait on real time stands in for.
 */
const realWork = Duration.millis(20).pipe(Effect.sleep, TestClock.withLive);

/**
 * The defect a wait fails the test with, as text; nothing where it returns.
 */
const defectOf = <Value, Requirements>(wait: Effect.Effect<Value, never, Requirements>) => {
  return wait.pipe(
    Effect.as(''),
    Effect.catchDefect((cause) => {
      return Effect.succeed(globalThis.String(cause));
    }),
  );
};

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

    const defect = yield* defectOf(forkUntilSleeping(Effect.never, Duration.seconds(5), Duration.millis(50)));

    assert.include(defect, 'no sleep of at most 5s was pending');
  });
});

it.effect('waits for the next timer of a fiber the clock woke, which work held up, and which an adjust before it moves past nothing', () => {
  return Effect.gen(function* () {
    const open = yield* Deferred.make<void>();
    const ended = yield* Deferred.make<void>();

    const fiber = yield* Effect.sleep(Duration.minutes(1)).pipe(Effect.andThen(Deferred.await(open)), Effect.andThen(Effect.sleep(Duration.minutes(1))), Effect.andThen(Deferred.succeed(ended, undefined)), forkUntilSleeping);

    yield* TestClock.adjust(Duration.minutes(1));
    // The fiber stands at the gate, so this adjust comes before its second timer.
    yield* TestClock.adjust(Duration.minutes(1));
    yield* realWork.pipe(Effect.andThen(Deferred.succeed(open, undefined)), Effect.forkChild);
    yield* untilSleeping(fiber, Duration.minutes(1));

    const endedBefore = yield* Deferred.isDone(ended);

    yield* TestClock.adjust(Duration.minutes(1));
    yield* Fiber.join(fiber);

    const endedAfter = yield* Deferred.isDone(ended);

    assert.deepStrictEqual([endedBefore, endedAfter], [false, true]);
  });
});

it.effect('leaves out a timer of the effect from before the clock woke it, though it is as short as the one waited for', () => {
  return Effect.gen(function* () {
    const open = yield* Deferred.make<void>();
    const polling = Effect.sleep(Duration.seconds(1)).pipe(Effect.andThen(Deferred.await(open)), Effect.andThen(Effect.sleep(Duration.seconds(1))));

    // The deadline has half a second left once the clock moved on, while the fiber stands at the gate.
    const fiber = yield* polling.pipe(Effect.timeoutOption(Duration.millis(1500)), (bounded) => {
      return forkUntilSleeping(bounded, Duration.seconds(1));
    });

    yield* TestClock.adjust(Duration.seconds(1));

    const defect = yield* defectOf(untilSleeping(fiber, Duration.seconds(1), Duration.millis(50)));

    yield* Deferred.succeed(open, undefined);
    yield* untilSleeping(fiber, Duration.seconds(1));

    assert.strictEqual(defect, 'untilSleeping: no new sleep of at most 1s was pending after 50ms of real time');
  });
});

it.effect('leaves out a timer the effect opened after the last wait, but before the clock woke it', () => {
  return Effect.gen(function* () {
    const open = yield* Deferred.make<void>();
    const late = Deferred.await(open).pipe(Effect.andThen(Effect.sleep(Duration.millis(1500))));
    const polling = Effect.sleep(Duration.seconds(1)).pipe(Effect.andThen(Effect.never));

    const fiber = yield* Effect.all([polling, late], {
      concurrency: 2,
    }).pipe(forkUntilSleeping);

    yield* Deferred.succeed(open, undefined);
    yield* realWork;
    yield* TestClock.adjust(Duration.seconds(1));

    const defect = yield* defectOf(untilSleeping(fiber, Duration.seconds(1), Duration.millis(50)));

    assert.strictEqual(defect, 'untilSleeping: no new sleep of at most 1s was pending after 50ms of real time');
  });
});

it.effect('counts a timer the effect opened while the clock was still moving on', () => {
  return Effect.gen(function* () {
    const fiber = yield* forkUntilSleeping(Effect.sleep(Duration.seconds(1)).pipe(Effect.andThen(Effect.sleep(Duration.seconds(1))), Effect.as('done')));

    // The second timer opens at one second, on the way to one and a half.
    yield* TestClock.adjust(Duration.millis(1500));
    yield* untilSleeping(fiber, Duration.seconds(1));
    yield* TestClock.adjust(Duration.millis(500));

    const done = yield* Fiber.join(fiber);

    assert.strictEqual(done, 'done');
  });
});

it.effect('returns once a fiber ended rather than sleep again, and not before', () => {
  return Effect.gen(function* () {
    const ended = yield* Deferred.make<void>();
    const fiber = yield* forkUntilSleeping(Effect.sleep(Duration.minutes(1)).pipe(Effect.andThen(realWork), Effect.andThen(Deferred.succeed(ended, undefined))));

    yield* TestClock.adjust(Duration.minutes(1));

    const endedBefore = yield* Deferred.isDone(ended);

    yield* untilSleeping(fiber);

    const endedAfter = yield* Deferred.isDone(ended);

    assert.deepStrictEqual([endedBefore, endedAfter], [false, true]);
  });
});

it.effect('fails within the time Vitest gives a test by default, so the defect is what a reader sees', () => {
  return Effect.gen(function* () {
    const defect = yield* defectOf(forkUntilSleeping(Effect.never, Duration.seconds(1)));

    assert.strictEqual(defect, 'forkUntilSleeping: no sleep of at most 1s was pending after 4s of real time');
  });
});

it.effect('fails the test for a fiber that forkUntilSleeping did not fork, whose timers it cannot see', () => {
  return Effect.gen(function* () {
    const fiber = yield* Effect.forkChild(Effect.sleep(Duration.minutes(1)));

    const defect = yield* defectOf(untilSleeping(fiber));

    assert.strictEqual(defect, 'untilSleeping: the fiber was not forked by forkUntilSleeping, so its timers cannot be told apart');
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
    const defect = yield* defectOf(forkUntilSleeping(Effect.never, Duration.seconds(5), Duration.millis(50)));

    assert.strictEqual(defect, 'forkUntilSleeping: no sleep of at most 5s was pending after 50ms of real time');
  });
});
