import { assert, describe, it } from '@effect/vitest';
import { assertFailure } from '@effect/vitest/utils';
import { refusalAt } from '@microeinhundert/test-kit';
import { Array, Effect, Schema, String } from 'effect';

import { type LaserEntry, LaserIndex, LasersCommand } from '#src/shared/model/lasers-command.ts';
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
        {"Index": 25, "Parameters": {"Level": {"Level": 1}}},
        {"Bank": {"Bank": "Low"}, "Parameters": {
          "Beams": {"Beams": 0}, "Fill": {"Fill": 0.5}, "Height": {"Height": 5}, "Pan": {"Pan": -25}, "Pattern": {"Pattern": "Line"},
          "Roll": {"Roll": 90}, "Tilt": {"Tilt": 25}, "Width": {"Width": 50}
        }},
        {"Bank": {"Bank": "Gaps"}, "Gap": {"Gap": 9}, "Parameters": {"Phase": {"Phase": 90}}},
        {"Gap": {"Gap": 0}, "Parameters": {"Beams": {"Beams": 48}, "Pattern": {"Pattern": "Circle"}}}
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
