import { assert, describe, it } from '@effect/vitest';
import { Array, Clock, Duration, Effect, Fiber, Function } from 'effect';
import { TestClock } from 'effect/testing';

import { steppedClock, withRunawayWall } from '#src/shared/lib/stepped-clock.ts';

describe('steppedClock', () => {
  it.effect('puts the time of day an hour ahead each time it is read, while the time that goes by stays as it is', () => {
    return Effect.gen(function* () {
      const { monotonic, walls } = yield* withRunawayWall(
        Effect.gen(function* () {
          const startedAt = yield* Clock.monotonicTimeNanos;
          const first = yield* Clock.currentTimeMillis;
          const second = yield* Clock.currentTimeMillis;
          const third = yield* Clock.currentTimeMillis;
          const now = yield* Clock.monotonicTimeNanos;

          return {
            monotonic: now - startedAt,
            walls: [first, second, third],
          };
        }),
      );

      assert.strictEqual(monotonic, 0n);
      // The test clock starts at zero.
      assert.deepStrictEqual(Array.map(walls, Duration.millis), [Duration.zero, Duration.hours(1), Duration.hours(2)]);
    });
  });

  it.effect('wakes a sleep when the clock it runs on does', () => {
    return Effect.gen(function* () {
      const fiber = yield* Effect.forkChild(withRunawayWall(Effect.as(Effect.sleep(Duration.seconds(2)), 'awake')));

      yield* TestClock.adjust(Duration.seconds(2));
      const outcome = yield* Fiber.join(fiber);

      assert.strictEqual(outcome, 'awake');
    });
  });

  it.effect('reads what the given functions say, the time of day in either unit', () => {
    return Effect.gen(function* () {
      const clock = steppedClock({
        monotonic: Function.constant(7n),
        wall: Function.constant(3),
      });

      const readings = yield* Effect.all([clock.currentTimeMillis, clock.currentTimeNanos, clock.monotonicTimeNanos], {
        concurrency: 1,
      });

      assert.deepStrictEqual(readings, [3, 3_000_000n, 7n]);
    });
  });
});
