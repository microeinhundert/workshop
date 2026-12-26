import { assert, describe, it } from '@effect/vitest';
import { assertFailure } from '@effect/vitest/utils';
import { refusalAt, unexpectedAt } from '@microeinhundert/test-kit';
import { Array, Brand, Effect, Schema, String } from 'effect';

import type { LaserBeamCount, ScanOffset } from '#src/shared/model/laser-measures.ts';
import { type LaserEntry, LaserIndex, type LaserParameters, LasersCommand } from '#src/shared/model/lasers-command.ts';
import { RemoteCommandInvalid } from '#src/shared/model/remote-control-failures.ts';
import { bodiesOf } from '#tests/helpers/scripted-remote-control.ts';
import { readJson, stageCallOf } from '#tests/helpers/session-quotes.ts';
import { accepted, againstRemote } from '#tests/helpers/stage-remote-fixtures.ts';

/**
 * The refusal of an index beside a bank or a gap.
 */
const INDEX_ALONE = 'an index names one projector, so it comes without a bank or a gap';

/**
 * Laser entries that name their projectors in a way the stage would not read as written: no name, an index beside a
 * bank or a gap, and a gap column in a bank that holds none.
 */
const MISNAMED_LASERS: readonly (typeof LaserEntry.Encoded)[] = [
  {
    parameters: {},
  },
  {
    bank: 'wing',
    index: 2,
    parameters: {},
  },
  {
    gap: 3,
    index: 6,
    parameters: {},
  },
  {
    bank: 'upper',
    gap: 3,
    parameters: {},
  },
];

/**
 * A number of beams built past its checks, as a caller that skips the schema could send one.
 */
const uncheckedBeams = Brand.nominal<typeof LaserBeamCount.Type>();

/**
 * A place in the scan field built past its checks.
 */
const uncheckedOffset = Brand.nominal<typeof ScanOffset.Type>();

/**
 * Figures the stage cannot draw: a beam more than the most, a beam and a half, and one placed at no number.
 */
const WRONG_FIGURES: readonly LaserParameters[] = [
  {
    beams: uncheckedBeams(49),
  },
  {
    beams: uncheckedBeams(1.5),
  },
  {
    pan: uncheckedOffset(Number.NaN),
  },
];

describe('Stage remote laser commands', () => {
  it.effect('names laser projectors by index, by bank or by gap column, writing the index only where it names them', () => {
    return Effect.gen(function* () {
      const command = yield* Schema.decodeEffect(LasersCommand)({
        lasers: [
          {
            index: 25,
            parameters: {
              level: 1,
            },
          },
          {
            bank: 'low',
            parameters: {
              beams: 0,
              fill: 0.5,
              height: 5,
              pan: -25,
              pattern: 'line',
              roll: 90,
              tilt: 25,
              width: 50,
            },
          },
          {
            bank: 'gaps',
            gap: 9,
            parameters: {
              phase: 90,
            },
          },
          {
            gap: 0,
            parameters: {
              beams: 48,
              pattern: 'circle',
            },
          },
        ],
      });

      const { requests } = yield* againstRemote((stageRemote) => {
        return stageRemote.setLasers(command);
      }, accepted);

      const expected = yield* readJson(`{"Command": {"Lasers": [
        {"Index": 25, "Parameters": {"Level": {"Values": [1]}}},
        {"Bank": {"Bank": "Low"}, "Parameters": {
          "Beams": {"Values": [0]}, "Fill": {"Values": [0.5]}, "Height": {"Values": [5]}, "Pan": {"Values": [-25]}, "Pattern": {"Pattern": "Line"},
          "Roll": {"Values": [90]}, "Tilt": {"Values": [25]}, "Width": {"Values": [50]}
        }},
        {"Bank": {"Bank": "Gaps"}, "Gap": {"Gap": 9}, "Parameters": {"Phase": {"Values": [90]}}},
        {"Gap": {"Gap": 0}, "Parameters": {"Beams": {"Values": [48]}, "Pattern": {"Pattern": "Circle"}}}
      ]}}`);

      assert.deepStrictEqual(bodiesOf(requests), [stageCallOf('SetLasers', expected)]);
    });
  });

  it.effect('refuses a laser entry that names no projector, an index beside a bank or a gap, or a gap column in another bank', () => {
    return Effect.gen(function* () {
      const refusals = yield* Effect.forEach(
        MISNAMED_LASERS,
        (entry) => {
          return Effect.flip(
            Schema.decodeEffect(LasersCommand)({
              lasers: [entry],
            }),
          );
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(
        Array.map(refusals, (refusal) => {
          return refusal.message;
        }),
        [
          refusalAt(['lasers', 0, 'index'], 'name the projectors by an index, a bank or a gap column'),
          refusalAt(['lasers', 0, 'index'], INDEX_ALONE),
          refusalAt(['lasers', 0, 'index'], INDEX_ALONE),
          refusalAt(['lasers', 0, 'gap'], 'gap 3 names a gap column, whose projectors are in the bank gaps, not upper'),
        ],
      );
    });
  });

  it.effect('fails with RemoteCommandInvalid, naming the field and sending nothing, where a figure has too many beams, a part of one or is placed at no number', () => {
    return Effect.gen(function* () {
      const runs = yield* Effect.forEach(
        WRONG_FIGURES,
        (parameters) => {
          return againstRemote((stageRemote) => {
            return Effect.flip(
              stageRemote.setLasers({
                lasers: [
                  {
                    index: LaserIndex.make(0),
                    parameters,
                  },
                ],
              }),
            );
          }, accepted);
        },
        {
          concurrency: 1,
        },
      );

      const messages = Array.map(runs, ({ result }) => {
        return result.message;
      });

      const kinds = Array.map(runs, ({ result }) => {
        return Schema.is(RemoteCommandInvalid)(result);
      });

      const requests = Array.flatMap(runs, (run) => {
        return run.requests;
      });

      assert.deepStrictEqual(kinds, [true, true, true]);
      assert.deepStrictEqual(messages, [
        String.concat('The stage cannot take this SetLasers: ', unexpectedAt(['lasers', 0, 'parameters', 'beams'], '0 to 48')),
        String.concat('The stage cannot take this SetLasers: ', unexpectedAt(['lasers', 0, 'parameters', 'beams'], 'an integer')),
        String.concat('The stage cannot take this SetLasers: ', unexpectedAt(['lasers', 0, 'parameters', 'pan'], 'a finite number')),
      ]);
      assert.deepStrictEqual(requests, []);
    });
  });

  it.effect('fails with RemoteCommandInvalid, sending nothing, where a laser entry built past its check names its projectors two ways', () => {
    return Effect.gen(function* () {
      const { requests, result } = yield* againstRemote((stageRemote) => {
        return Effect.result(
          stageRemote.setLasers({
            lasers: [
              {
                bank: 'wing',
                index: LaserIndex.make(2),
                parameters: {},
              },
            ],
          }),
        );
      }, accepted);

      assertFailure(
        result,
        RemoteCommandInvalid.make({
          message: String.concat('The stage cannot take this SetLasers: ', refusalAt(['lasers', 0, 'index'], INDEX_ALONE)),
        }),
      );
      assert.deepStrictEqual(requests, []);
    });
  });
});
