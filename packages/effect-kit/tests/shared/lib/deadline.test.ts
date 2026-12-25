import { assert, describe, it } from '@effect/vitest';
import { Array, Duration, Effect, Fiber, Number, Ref, Schedule } from 'effect';
import { TestClock } from 'effect/testing';

import { deadlineAfter, forAtMost, timeLeft } from '#src/shared/lib/deadline.ts';

/**
 * An hour in milliseconds, by which the time of day jumps ahead here.
 */
const HOUR = Duration.toMillis(Duration.hours(1));

/**
 * How long the schedules here may go on.
 */
const LIMIT = Duration.seconds(10);

/**
 * A run of the schedule from its start: whether it goes on, asked at the given time of day.
 */
const startedRun = <Failure, Services>(schedule: Schedule.Schedule<unknown, unknown, Failure, Services>) => {
  return Effect.map(Schedule.toStep(schedule), (step) => {
    return (timeOfDay: number) => {
      return Effect.isSuccess(step(timeOfDay, undefined));
    };
  });
};

describe('Deadline', () => {
  it.effect('lets a schedule go on while time is left, however far the time of day jumps ahead', () => {
    return Effect.gen(function* () {
      const goesOn = yield* startedRun(Schedule.forever.pipe(forAtMost(LIMIT)));
      const first = yield* goesOn(0);

      yield* TestClock.adjust(Duration.seconds(9));
      const jumped = yield* goesOn(HOUR);

      assert.deepStrictEqual([first, jumped], [true, true]);
    });
  });

  it.effect('ends a schedule once the time is up, though the time of day was set back', () => {
    return Effect.gen(function* () {
      const goesOn = yield* startedRun(Schedule.forever.pipe(forAtMost(LIMIT)));
      yield* goesOn(HOUR);

      yield* TestClock.adjust(LIMIT);
      const ended = yield* goesOn(0);

      assert.isFalse(ended);
    });
  });

  it.effect('gives each run of a schedule the whole time, from the start of its effect', () => {
    return Effect.gen(function* () {
      const schedule = Schedule.forever.pipe(forAtMost(LIMIT));
      const runs = yield* Ref.make(0);

      const slowRun = Effect.andThen(Effect.sleep(Duration.seconds(6)), Ref.update(runs, Number.increment)).pipe(Effect.repeat(schedule));

      const fiber = yield* Effect.forkChild(Effect.andThen(slowRun, slowRun));
      yield* TestClock.adjust(Duration.minutes(1));
      yield* Fiber.join(fiber);

      const ran = yield* Ref.get(runs);

      // The second try of each run starts after 6 seconds and ends past the limit.
      assert.strictEqual(ran, 4);
    });
  });

  it.effect('leaves a schedule that ends earlier as it is', () => {
    return Effect.gen(function* () {
      const runs = yield* Ref.make(0);

      yield* Effect.repeat(Ref.update(runs, Number.increment), Schedule.recurs(2).pipe(forAtMost(LIMIT)));
      const ran = yield* Ref.get(runs);

      assert.strictEqual(ran, 3);
    });
  });

  it.effect('has less time left as time goes by, and none once it has passed', () => {
    return Effect.gen(function* () {
      const deadline = yield* deadlineAfter(Duration.seconds(10));
      const atStart = yield* timeLeft(deadline);

      yield* TestClock.adjust(Duration.seconds(4));
      const later = yield* timeLeft(deadline);

      yield* TestClock.adjust(Duration.seconds(6));
      const reached = yield* timeLeft(deadline);

      yield* TestClock.adjust(Duration.hours(1));
      const passed = yield* timeLeft(deadline);

      assert.deepStrictEqual(Array.map([atStart, later, reached, passed], Duration.toSeconds), [10, 6, 0, 0]);
    });
  });

  it.effect('has the same time left after the time of day was set back', () => {
    return Effect.gen(function* () {
      yield* TestClock.adjust(Duration.hours(2));
      const deadline = yield* deadlineAfter(Duration.minutes(5));

      yield* TestClock.setTime(0);
      const left = yield* timeLeft(deadline);

      assert.strictEqual(Duration.toMinutes(left), 5);
    });
  });

  it.effect('never passes where its limit is infinite', () => {
    return Effect.gen(function* () {
      const deadline = yield* deadlineAfter(Duration.infinity);

      yield* TestClock.adjust(Duration.days(400));
      const left = yield* timeLeft(deadline);

      assert.isFalse(Duration.isFinite(left));
    });
  });
});
