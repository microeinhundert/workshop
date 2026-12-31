import { assert, describe, it } from '@effect/vitest';
import { Array, DateTime, Duration, Effect, Fiber, Stream } from 'effect';
import { TestClock } from 'effect/testing';

import { moments } from '#src/app/lib/moments.ts';

describe('The time of the page', () => {
  it.effect('is told at once and again after each minute, where the reader is', () => {
    return Effect.gen(function* () {
      const telling = yield* moments.pipe(Stream.take(3), Stream.runCollect, Effect.forkScoped);
      yield* TestClock.adjust(Duration.minutes(2));
      const told = yield* Fiber.join(telling);

      assert.deepStrictEqual(Array.map(told, DateTime.formatIsoZoned), ['1970-01-01T01:00:00.000+01:00[Europe/Berlin]', '1970-01-01T01:01:00.000+01:00[Europe/Berlin]', '1970-01-01T01:02:00.000+01:00[Europe/Berlin]']);
    }).pipe(DateTime.withCurrentZoneNamed('Europe/Berlin'));
  });
});
