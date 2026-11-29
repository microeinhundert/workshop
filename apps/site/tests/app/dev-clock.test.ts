import { assert, describe, it } from '@effect/vitest';
import { Clock, DateTime, Duration, Effect, Exit, Fiber, Layer } from 'effect';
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
 * {@link UNDERLYING_NOW}, once right away and once after a minute of the clock below it has passed, and the monotonic
 * clock below it at the first reading.
 */
const readingsWith = Effect.fnUntraced(function* (start: string) {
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
  const underlyingMonotonic = yield* Clock.monotonicTimeNanos;

  yield* TestClock.adjust(Duration.minutes(1));

  const later = yield* read;

  return {
    first,
    later,
    underlyingMonotonic,
  };
});

describe('The development clock', () => {
  it.effect('reads the start when built and advances from there with the clock below it', () => {
    return Effect.gen(function* () {
      const { first, later } = yield* readingsWith(START);

      assert.strictEqual(first.now, START);
      assert.strictEqual(later.now, '2026-11-28T12:01:00.000Z');
    });
  });

  it.effect('reads the monotonic clock below it unshifted', () => {
    return Effect.gen(function* () {
      const { first, later, underlyingMonotonic } = yield* readingsWith(START);

      assert.strictEqual(first.monotonic, underlyingMonotonic);
      assert.strictEqual(later.monotonic - first.monotonic, 60_000_000_000n);
    });
  });

  it.effect('sleeps on the clock below it', () => {
    return Effect.gen(function* () {
      const underlyingNow = yield* Effect.fromOption(UNDERLYING_NOW);

      yield* underlyingNow.pipe(DateTime.toEpochMillis, TestClock.setTime);

      const context = yield* Layer.build(devClockLayer(START));
      const sleeping = yield* Effect.sleep(Duration.seconds(5)).pipe(Effect.provideContext(context), Effect.forkScoped);

      yield* TestClock.adjust(Duration.seconds(4));
      assert.isUndefined(sleeping.pollUnsafe());
      yield* TestClock.adjust(Duration.seconds(1));
      yield* Fiber.join(sleeping);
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
