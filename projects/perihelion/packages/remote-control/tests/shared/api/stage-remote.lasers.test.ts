import { assert, describe, it } from '@effect/vitest';
import { assertFailure } from '@effect/vitest/utils';
import { Array, Effect, Schema } from 'effect';

import { type LaserEntry, LaserIndex, LasersCommand } from '#src/shared/model/lasers-command.ts';
import { RemoteCommandInvalid } from '#src/shared/model/remote-control-failures.ts';
import { bodiesOf } from '#tests/helpers/scripted-remote-control.ts';
import { readJson, stageCallOf } from '#tests/helpers/session-quotes.ts';
import { accepted, againstRemote } from '#tests/helpers/stage-remote-fixtures.ts';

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
              pattern: 'sway',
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
              isCued: true,
            },
          },
        ],
      });

      const { requests } = yield* againstRemote((stageRemote) => {
        return stageRemote.setLasers(command);
      }, accepted);

      const expected = yield* readJson(`{"Command": {"Lasers": [
        {"Index": 25, "Parameters": {"Level": {"Level": 1}}},
        {"Bank": {"Bank": "Low"}, "Parameters": {"Pattern": {"Pattern": "Sway"}}},
        {"Bank": {"Bank": "Gaps"}, "Gap": {"Gap": 9}, "Parameters": {"Phase": {"Phase": 90}}},
        {"Gap": {"Gap": 0}, "Parameters": {"bIsCued": {"bIsCued": true}}}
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
          'name the projectors by an index, a bank or a gap column\n  at ["lasers"][0]["index"]',
          'an index names one projector, so it comes without a bank or a gap\n  at ["lasers"][0]["index"]',
          'an index names one projector, so it comes without a bank or a gap\n  at ["lasers"][0]["index"]',
          'gap 3 names a gap column, whose projectors are in the bank gaps, not upper\n  at ["lasers"][0]["gap"]',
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
          message: 'The stage cannot take this SetLasers: an index names one projector, so it comes without a bank or a gap\n  at ["lasers"][0]["index"]',
        }),
      );
      assert.deepStrictEqual(requests, []);
    });
  });
});
