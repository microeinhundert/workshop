import { assert, describe, it } from '@effect/vitest';
import { limitReached, spend } from '@microeinhundert/harness-kit-shell-syntax';
import { Duration, Effect, Option } from 'effect';
import { TestClock } from 'effect/testing';

import { readingMeter } from '#src/features/worktree/lib/reading-meter.ts';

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

  it.effect('starts anew for each line', () => {
    return Effect.gen(function* () {
      const spent = yield* readingMeter;

      spend(spent, Number.MAX_SAFE_INTEGER, 'walking');

      const fresh = yield* readingMeter;

      assert.isTrue(spend(fresh, 20_000, 'walking'));
    });
  });
});
