import { assert, describe, it } from '@effect/vitest';
import { Array, Duration, Effect } from 'effect';
import { TestClock } from 'effect/testing';

import { deadlineAfter, timeLeft } from '#src/shared/lib/deadline.ts';

describe('Deadline', () => {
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
