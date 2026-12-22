import { assert, describe, it } from '@effect/vitest';
import { limitReached, spend } from '@microeinhundert/harness-kit-shell-syntax';
import { Clock, Duration, Effect, Function, MutableRef, Option } from 'effect';
import { TestClock } from 'effect/testing';

import { readingMeter } from '#src/features/worktree/lib/reading-meter.ts';
import { steppedClock } from '#tests/helpers/stepped-clock.ts';

/**
 * A time of day, in milliseconds.
 */
const NOON = Duration.toMillis(Duration.hours(12));

/**
 * An hour, by which a machine sets its time of day anew here, in milliseconds.
 */
const AN_HOUR = Duration.toMillis(Duration.hours(1));

describe('readingMeter', () => {
  it.effect('ends a reading at its deadline by the clock, however little work it did', () => {
    return Effect.gen(function* () {
      const meter = yield* readingMeter;

      assert.isTrue(spend(meter, 20_000, 'walking'));
      yield* TestClock.adjust(Duration.seconds(3));
      assert.isFalse(spend(meter, 20_000, 'walking'));
      assert.deepStrictEqual(
        limitReached(meter),
        Option.some({
          bound: 'deadline',
          during: 'walking',
        }),
      );
    });
  });

  it.effect('reads on where a machine sets its time of day forward meanwhile', () => {
    return Effect.gen(function* () {
      const timeOfDay = MutableRef.make(NOON);

      const clock = steppedClock({
        monotonic: Function.constant(0n),
        wall: () => {
          return MutableRef.get(timeOfDay);
        },
      });

      const meter = yield* readingMeter.pipe(Effect.provideService(Clock.Clock, clock));

      MutableRef.set(timeOfDay, NOON + AN_HOUR);
      assert.isTrue(spend(meter, 20_000, 'walking'));
    });
  });

  it.effect('ends a reading at its deadline though a machine sets its time of day back meanwhile', () => {
    return Effect.gen(function* () {
      yield* TestClock.setTime(NOON);

      const meter = yield* readingMeter;

      yield* TestClock.adjust(Duration.seconds(3));
      yield* TestClock.setTime(NOON - AN_HOUR);
      assert.isFalse(spend(meter, 20_000, 'walking'));
    });
  });

  it.effect('ends a reading at thirty million units of work, however little time it took', () => {
    return Effect.gen(function* () {
      const meter = yield* readingMeter;

      assert.isTrue(spend(meter, 30_000_000, 'parsing'));
      assert.isFalse(spend(meter, 1, 'judging'));
      assert.deepStrictEqual(
        limitReached(meter),
        Option.some({
          bound: 'work',
          during: 'judging',
        }),
      );
    });
  });

  it.effect('starts anew for each line', () => {
    return Effect.gen(function* () {
      const spent = yield* readingMeter;

      spend(spent, Number.MAX_SAFE_INTEGER, 'walking');

      const fresh = yield* readingMeter;

      assert.isTrue(spend(fresh, 20_000, 'walking'));
    });
  });
});
