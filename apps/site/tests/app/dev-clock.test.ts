import { assert, describe, it } from '@effect/vitest';
import { Clock, DateTime, Duration, Effect, Exit, Layer } from 'effect';
import { TestClock } from 'effect/testing';

import { devClockLayer } from '#src/app/dev-clock.ts';

/**
 * The instant the development clock starts at.
 */
const START = '2026-11-28T12:00:00.000Z';

/**
 * The time the clock under the development clock reads when the layer is built, a day after the start.
 */
const UNDERLYING_NOW = DateTime.make('2026-11-29T08:30:00.000Z');

/**
 * Reads the wall clock and the monotonic clock with the clock the layer of `start` provides, built at
 * {@link UNDERLYING_NOW}, once right away and once after a minute of the clock below it has passed.
 */
const readingsWith = (start: string) => {
  return Effect.gen(function* () {
    const underlyingNow = yield* Effect.fromOption(UNDERLYING_NOW);

    yield* underlyingNow.pipe(DateTime.toEpochMillis, TestClock.setTime);

    const context = yield* Layer.build(devClockLayer(start));

    const read = Effect.all(
      {
        monotonic: Clock.monotonicTimeNanos,
        now: Effect.map(DateTime.now, DateTime.formatIso),
      },
      {
        concurrency: 1,
      },
    ).pipe(Effect.provideContext(context));

    const first = yield* read;

    yield* TestClock.adjust(Duration.minutes(1));

    const later = yield* read;

    return {
      first,
      later,
    };
  }).pipe(Effect.scoped);
};

describe('The development clock', () => {
  it.effect('reads the start when built and advances from there with the clock below it', () => {
    return Effect.gen(function* () {
      const { first, later } = yield* readingsWith(START);

      assert.strictEqual(first.now, START);
      assert.strictEqual(later.now, '2026-11-28T12:01:00.000Z');
    });
  });

  it.effect('measures elapsed time with the monotonic clock below it', () => {
    return Effect.gen(function* () {
      const { first, later } = yield* readingsWith(START);

      assert.strictEqual(later.monotonic - first.monotonic, 60_000_000_000n);
    });
  });

  it.effect('keeps the clock below it for an empty start', () => {
    return Effect.gen(function* () {
      const { first } = yield* readingsWith('');

      assert.strictEqual(first.now, '2026-11-29T08:30:00.000Z');
    });
  });

  it.effect('dies on a start that is not an instant', () => {
    return Effect.gen(function* () {
      const exit = yield* Effect.exit(readingsWith('tomorrow'));

      assert.isTrue(Exit.hasDies(exit));
    });
  });
});
