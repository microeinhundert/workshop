import { assert, describe, it } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { requireCsvProfile } from '#src/features/profile/model/csv-profile.ts';
import { gpuReport } from '#src/features/profile/model/gpu-report.ts';
import { frameOf, type ProfiledRow, profileText, switchTo, twoRoundsBetween } from '#tests/helpers/gpu-profiles.ts';

/**
 * The report of a profile of the rows.
 */
const reportOf = Effect.fnUntraced(function* (rows: readonly ProfiledRow[]) {
  const profile = yield* Effect.fromResult(requireCsvProfile('Profile.csv', profileText(rows)));

  return gpuReport(profile);
});

describe('GPU report', () => {
  it.effect('gives each variant of an alternated run its own medians, with the lowest and the highest median of its rounds, the frames before the first mark being those of variant 0, which begins before the profile', () => {
    return Effect.gen(function* () {
      const report = yield* reportOf([frameOf(20), frameOf(20), frameOf(30, switchTo(1)), frameOf(30), frameOf(24, switchTo(0)), frameOf(24), frameOf(24), frameOf(36, switchTo(1)), frameOf(36), frameOf(36)]);

      assert.deepStrictEqual(report, {
        frames: 10,
        variants: [
          {
            emptyPasses: ['ShadowDepths'],
            frameMs: 29,
            frames: 5,
            gpuMs: 24,
            passesMs: {
              MegaLights: 14,
              ShadowDepths: 0,
              Unaccounted: 10,
            },
            rounds: twoRoundsBetween(20, 24),
            variant: 0,
          },
          {
            emptyPasses: ['ShadowDepths'],
            frameMs: 41,
            frames: 5,
            gpuMs: 36,
            passesMs: {
              MegaLights: 26,
              ShadowDepths: 0,
              Unaccounted: 10,
            },
            rounds: twoRoundsBetween(30, 36),
            variant: 1,
          },
        ],
      });
    });
  });

  it.effect('leaves out the frames before a first mark of variant 0, which are the run’s start and no variant’s', () => {
    return Effect.gen(function* () {
      const { frames, variants } = yield* reportOf([frameOf(200), frameOf(20, switchTo(0)), frameOf(20), frameOf(30, switchTo(1))]);

      assert.strictEqual(frames, 3);
      assert.deepStrictEqual(
        Array.map(variants, ({ gpuMs }) => {
          return gpuMs;
        }),
        [20, 30],
      );
    });
  });
});
