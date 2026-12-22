import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Struct } from 'effect';

import { requireCsvProfile } from '#src/features/profile/model/csv-profile.ts';
import { gpuReport } from '#src/features/profile/model/gpu-report.ts';
import { type ProfiledRow, profileText } from '#tests/helpers/gpu-profiles.ts';

/**
 * The mark `Perihelion.Alternate` leaves in the profile as it switches to a variant, after the variant's own command.
 */
const switchTo = (variant: number) => {
  return `Cmd: r.MegaLights ${variant}##1.5;PerihelionBench/Variant ${variant}##1.5`;
};

/**
 * A frame of the GPU total given, its frame time 5 ms over it, with an event where one is given.
 */
const frameOf = (gpu: number, event = ''): ProfiledRow => {
  return {
    event,
    frame: gpu + 5,
    gpu,
    passes: [gpu - 10, 10],
  };
};

/**
 * The report of a profile of the rows, its passes left out.
 */
const reportOf = Effect.fnUntraced(function* (rows: readonly ProfiledRow[]) {
  const profile = yield* Effect.fromResult(requireCsvProfile('Profile.csv', profileText(rows)));
  const { frames, variants } = gpuReport(profile);

  return {
    frames,
    variants: Array.map(variants, Struct.omit(['passesMs'])),
  };
});

describe('GPU report', () => {
  it.effect('gives each variant of an alternated run its own medians, with the lowest and the highest median of its rounds, the frames before the first mark being those of variant 0, which begins before the profile', () => {
    return Effect.gen(function* () {
      const report = yield* reportOf([frameOf(20), frameOf(20), frameOf(30, switchTo(1)), frameOf(30), frameOf(24, switchTo(0)), frameOf(24), frameOf(24), frameOf(36, switchTo(1)), frameOf(36), frameOf(36)]);

      assert.deepStrictEqual(report, {
        frames: 10,
        variants: [
          {
            frameMs: 29,
            frames: 5,
            gpuMs: 24,
            rounds: {
              count: 2,
              frameMs: {
                highest: 29,
                lowest: 25,
              },
              gpuMs: {
                highest: 24,
                lowest: 20,
              },
            },
            variant: 0,
          },
          {
            frameMs: 41,
            frames: 5,
            gpuMs: 36,
            rounds: {
              count: 2,
              frameMs: {
                highest: 41,
                lowest: 35,
              },
              gpuMs: {
                highest: 36,
                lowest: 30,
              },
            },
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
