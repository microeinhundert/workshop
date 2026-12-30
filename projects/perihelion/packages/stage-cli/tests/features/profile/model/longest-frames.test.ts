import { assert, describe, it } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { Effect } from 'effect';

import { requireFrameTimes } from '#src/features/profile/model/csv-profile.ts';
import { longFrameText, requireLongestFrames } from '#src/features/profile/model/longest-frames.ts';
import { ProfileUnreadable } from '#src/features/profile/model/profile-failures.ts';
import { cutProfileText, frameOf, type ProfiledRow, profileText, switchTo } from '#tests/helpers/gpu-profiles.ts';

/**
 * The longest frames of a measurement of the given seconds in a profile of the rows.
 */
const longestOf = Effect.fnUntraced(function* (rows: readonly ProfiledRow[], seconds: number) {
  const times = yield* Effect.fromResult(requireFrameTimes('front.perf.csv', profileText(rows)));

  return requireLongestFrames('front.perf.csv', times, seconds);
});

// A frame of the helper takes 5 ms more than its GPU total.
describe('Longest frames', () => {
  it.effect('are the five longest after the mark, the longest first and the earlier first of two alike, each with when it began', () => {
    return Effect.gen(function* () {
      const longest = yield* longestOf([frameOf(900), frameOf(15, switchTo(0)), frameOf(15), frameOf(412.12), frameOf(15), frameOf(95), frameOf(25), frameOf(35)], 1);

      assertSuccess(longest, [
        {
          atSeconds: 0.02,
          frameMs: 417.1,
        },
        {
          atSeconds: 0.46,
          frameMs: 100,
        },
        {
          atSeconds: 0.59,
          frameMs: 40,
        },
        {
          atSeconds: 0.56,
          frameMs: 30,
        },
        {
          atSeconds: 0,
          frameMs: 20,
        },
      ]);
    });
  });

  it.effect('leave out what the run did once the seconds of the measurement were over', () => {
    return Effect.gen(function* () {
      const longest = yield* longestOf([frameOf(15, switchTo(0)), frameOf(995), frameOf(2995)], 1);

      assertSuccess(longest, [
        {
          atSeconds: 0,
          frameMs: 1000,
        },
      ]);
    });
  });

  it.effect('hold one that begins just before the seconds are over', () => {
    return Effect.gen(function* () {
      const longest = yield* longestOf([frameOf(15, switchTo(0)), frameOf(991), frameOf(1995)], 1);

      assertSuccess(longest, [
        {
          atSeconds: 1,
          frameMs: 2000,
        },
        {
          atSeconds: 0,
          frameMs: 996,
        },
      ]);
    });
  });

  it.effect('cannot be named where no frame has the mark, which the failure says with the file', () => {
    return Effect.gen(function* () {
      const longest = yield* longestOf([frameOf(15), frameOf(15)], 1);

      assertFailure(
        longest,
        ProfileUnreadable.make({
          message: 'front.perf.csv holds no frame after the mark the measurement begins at, so its longest frames cannot be named; capture again.',
        }),
      );
    });
  });

  it.effect('cannot be read from a profile the run left open', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(Effect.fromResult(requireFrameTimes('front.perf.csv', cutProfileText([frameOf(15, switchTo(0))]))));

      assert.include(failure.message, 'front.perf.csv');
    });
  });

  it('are told in milliseconds and the second of the measurement', () => {
    const told = longFrameText({
      atSeconds: 0.42,
      frameMs: 417.1,
    });

    assert.strictEqual(told, '417.1 ms at 0.42 s');
  });
});
