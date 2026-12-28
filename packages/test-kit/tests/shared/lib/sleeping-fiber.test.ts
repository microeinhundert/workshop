import { assert, it } from '@effect/vitest';
import { thrownText } from '@microeinhundert/effect-kit';
import { Deferred, Duration, Effect, Fiber, Latch, Option } from 'effect';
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
      return Effect.succeed(thrownText(cause));
    }),
  );
};

it.effect('gives the fiber once its timer is pending, after real work that came before the timer', () => {
  return Effect.gen(function* () {
    const fiber = yield* forkUntilSleeping(realWork.pipe(Effect.andThen(Effect.sleep(Duration.minutes(1))), Effect.as('woke')), Duration.minutes(1));

    yield* TestClock.adjust(Duration.minutes(1));
    const woke = yield* Fiber.join(fiber);

    assert.strictEqual(woke, 'woke');
  });
});

it.effect('lets a deadline pass once the work it bounds has started', () => {
  return Effect.gen(function* () {
    const fiber = yield* forkUntilSleeping(realWork.pipe(Effect.andThen(Effect.never), Effect.timeoutOption(Duration.seconds(5))), Duration.seconds(5));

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

it.effect('waits past a shorter timer of a step before, whose real work goes on, to the one it is given', () => {
  return Effect.gen(function* () {
    const step = realWork.pipe(Effect.timeout(Duration.seconds(30)));
    const bounded = Effect.timeoutOption(Effect.never, Duration.minutes(5));
    const fiber = yield* forkUntilSleeping(Effect.andThen(step, bounded), Duration.minutes(5));

    yield* TestClock.adjust(Duration.minutes(5));
    const outcome = yield* Fiber.join(fiber);

    assert.isTrue(Option.isNone(outcome));
  });
});

it.effect('leaves out a timer of other work on the clock, started before the effect or while it waits', () => {
  return Effect.gen(function* () {
    yield* Duration.seconds(1).pipe(Effect.sleep, Effect.forkChild);
    yield* realWork.pipe(Effect.andThen(Effect.sleep(Duration.seconds(2))), Effect.forkChild);
    yield* Effect.yieldNow;

    const defect = yield* defectOf(forkUntilSleeping(Effect.never, Duration.seconds(2), Duration.millis(50)));

    assert.strictEqual(defect, 'forkUntilSleeping: no sleep of 2s was pending after 50ms of real time; it saw none');
  });
});

it.effect('waits for the next timer of a fiber the clock woke, which work held up, and which an adjust before it moves past nothing', () => {
  return Effect.gen(function* () {
    const open = yield* Deferred.make<void>();
    const ended = yield* Deferred.make<void>();

    const fiber = yield* Effect.sleep(Duration.minutes(1)).pipe(Effect.andThen(Deferred.await(open)), Effect.andThen(Effect.sleep(Duration.minutes(1))), Effect.andThen(Deferred.succeed(ended, undefined)), (twice) => {
      return forkUntilSleeping(twice, Duration.minutes(1));
    });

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

it.effect('leaves out a timer of the effect from before the clock woke it, whose rest is as short as the one waited for', () => {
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

    assert.strictEqual(defect, 'untilSleeping: no new sleep of 1s was pending after 50ms of real time; it saw 1s (ended), 1s 500ms (opened before)');
  });
});

it.effect('leaves out a timer the effect opened after the last wait, but before the clock woke it, though it is as long as the one waited for', () => {
  return Effect.gen(function* () {
    const open = yield* Deferred.make<void>();
    const late = Deferred.await(open).pipe(Effect.andThen(Effect.sleep(Duration.seconds(1))));
    const polling = Effect.sleep(Duration.seconds(1)).pipe(Effect.andThen(Effect.never));

    const fiber = yield* Effect.all([polling, late], {
      concurrency: 2,
    }).pipe((both) => {
      return forkUntilSleeping(both, Duration.seconds(1));
    });

    yield* TestClock.adjust(Duration.millis(500));
    yield* Deferred.succeed(open, undefined);
    yield* realWork;
    yield* TestClock.adjust(Duration.millis(500));

    const defect = yield* defectOf(untilSleeping(fiber, Duration.seconds(1), Duration.millis(50)));

    assert.strictEqual(defect, 'untilSleeping: no new sleep of 1s was pending after 50ms of real time; it saw 1s (ended), 1s (opened before)');
  });
});

it.effect('counts a timer the effect opened while the clock was still moving on', () => {
  return Effect.gen(function* () {
    const fiber = yield* forkUntilSleeping(Effect.sleep(Duration.seconds(1)).pipe(Effect.andThen(Effect.sleep(Duration.seconds(1))), Effect.as('done')), Duration.seconds(1));

    // The second timer opens at one second, on the way to one and a half.
    yield* TestClock.adjust(Duration.millis(1500));
    yield* untilSleeping(fiber, Duration.seconds(1));
    yield* TestClock.adjust(Duration.millis(500));

    const done = yield* Fiber.join(fiber);

    assert.strictEqual(done, 'done');
  });
});

it.effect('counts a new timer though the clock went on to wake another fiber of the effect after it was opened', () => {
  return Effect.gen(function* () {
    const twice = Effect.sleep(Duration.seconds(1)).pipe(Effect.andThen(Effect.sleep(Duration.seconds(5))));

    const fiber = yield* Effect.all([twice, Effect.sleep(Duration.seconds(2))], {
      concurrency: 2,
    }).pipe(Effect.as('done'), (both) => {
      return forkUntilSleeping(both, Duration.seconds(1));
    });

    yield* TestClock.adjust(Duration.seconds(2));
    yield* untilSleeping(fiber, Duration.seconds(5));
    yield* TestClock.adjust(Duration.seconds(4));

    const done = yield* Fiber.join(fiber);

    assert.strictEqual(done, 'done');
  });
});

it.effect('counts a new timer though the effect then gave up another one, whose work was in time', () => {
  return Effect.gen(function* () {
    const open = yield* Deferred.make<void>();
    const inTime = yield* Deferred.make<void>();
    const late = Deferred.await(open).pipe(Effect.andThen(Effect.sleep(Duration.seconds(1))));
    const bounded = Effect.timeout(Deferred.await(inTime), Duration.seconds(30));

    const fiber = yield* Effect.all([bounded, late], {
      concurrency: 2,
    }).pipe(Effect.as('done'), (both) => {
      return forkUntilSleeping(both, Duration.seconds(30));
    });

    yield* Deferred.succeed(open, undefined);
    yield* realWork;
    yield* Deferred.succeed(inTime, undefined);
    yield* realWork;
    yield* untilSleeping(fiber, Duration.seconds(1));
    yield* TestClock.adjust(Duration.seconds(1));

    const done = yield* Fiber.join(fiber);

    assert.strictEqual(done, 'done');
  });
});

it.effect('counts a timer of a part of a millisecond', () => {
  return Effect.gen(function* () {
    yield* TestClock.adjust(Duration.seconds(1));

    const fiber = yield* forkUntilSleeping(Effect.sleep(Duration.micros(100n)).pipe(Effect.as('woke')), Duration.micros(100n));

    yield* TestClock.adjust(Duration.millis(1));
    const woke = yield* Fiber.join(fiber);

    assert.strictEqual(woke, 'woke');
  });
});

it.effect('returns for a fiber that has ended already', () => {
  return Effect.gen(function* () {
    const fiber = yield* forkUntilSleeping(Effect.sleep(Duration.minutes(1)), Duration.minutes(1));

    yield* TestClock.adjust(Duration.minutes(1));
    yield* Fiber.join(fiber);

    const defect = yield* defectOf(untilSleeping(fiber, Duration.minutes(1)));

    assert.strictEqual(defect, '');
  });
});

it.effect('takes no other wait of the effect for a sleep', () => {
  return Effect.gen(function* () {
    const latch = yield* Latch.make();
    const defect = yield* defectOf(forkUntilSleeping(latch.await, Duration.seconds(5), Duration.millis(50)));

    assert.strictEqual(defect, 'forkUntilSleeping: no sleep of 5s was pending after 50ms of real time; it saw none');
  });
});

it.effect('returns once a fiber ended rather than sleep again, and not before', () => {
  return Effect.gen(function* () {
    const ended = yield* Deferred.make<void>();
    const fiber = yield* forkUntilSleeping(Effect.sleep(Duration.minutes(1)).pipe(Effect.andThen(realWork), Effect.andThen(Deferred.succeed(ended, undefined))), Duration.minutes(1));

    yield* TestClock.adjust(Duration.minutes(1));

    const endedBefore = yield* Deferred.isDone(ended);

    yield* untilSleeping(fiber, Duration.minutes(1));

    const endedAfter = yield* Deferred.isDone(ended);

    assert.deepStrictEqual([endedBefore, endedAfter], [false, true]);
  });
});

it.effect('fails the test for a fiber that forkUntilSleeping did not fork, whose timers it cannot see', () => {
  return Effect.gen(function* () {
    const fiber = yield* Effect.forkChild(Effect.sleep(Duration.minutes(1)));

    const defect = yield* defectOf(untilSleeping(fiber, Duration.minutes(1)));

    assert.strictEqual(defect, 'untilSleeping: the fiber was not forked by forkUntilSleeping, so its timers cannot be told apart');
  });
});

it.effect('gives the fiber of an effect that ends without sleeping', () => {
  return Effect.gen(function* () {
    const fiber = yield* forkUntilSleeping(realWork.pipe(Effect.as('done')), Duration.minutes(1));

    const done = yield* Fiber.join(fiber);

    assert.strictEqual(done, 'done');
  });
});

it.effect('fails the test, naming the timer it waited for and those it saw, when no such timer is pending within the limit', () => {
  return Effect.gen(function* () {
    const step = Effect.timeout(realWork, Duration.seconds(30));
    const bounded = Effect.timeoutOption(Effect.never, Duration.minutes(10));
    const defect = yield* defectOf(forkUntilSleeping(step.pipe(Effect.andThen(step), Effect.andThen(bounded)), Duration.minutes(5), Duration.millis(500)));

    assert.strictEqual(defect, 'forkUntilSleeping: no sleep of 5m was pending after 500ms of real time; it saw 30s (ended), 10m (pending)');
  });
});
