import { assert, describe, it } from '@effect/vitest';
import { limitReached, spend } from '@microeinhundert/harness-kit-shell-syntax';
import { Clock, Duration, Effect, MutableRef, Option } from 'effect';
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

/**
 * The time a reading may take, in nanoseconds.
 */
const THREE_SECONDS = 3_000_000_000n;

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

  it.effect('measures the time that went by, not the time of day, which a machine may set anew meanwhile', () => {
    return Effect.gen(function* () {
      const gone = MutableRef.make(0n);
      const timeOfDay = MutableRef.make(NOON);

      const clock = steppedClock({
        monotonic: () => {
          return MutableRef.get(gone);
        },
        wall: () => {
          return MutableRef.get(timeOfDay);
        },
      });

      const meter = yield* readingMeter.pipe(Effect.provideService(Clock.Clock, clock));

      MutableRef.set(timeOfDay, NOON + AN_HOUR);
      assert.isTrue(spend(meter, 20_000, 'walking'));

      MutableRef.set(timeOfDay, NOON - AN_HOUR);
      MutableRef.set(gone, THREE_SECONDS);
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
