import { assert, describe, it } from '@effect/vitest';
import { assertFailure } from '@effect/vitest/utils';
import { refusalAt, unexpectedAt } from '@microeinhundert/test-kit';
import { Array, Brand, Effect, Schema, String } from 'effect';

import { RemoteCommandInvalid } from '#src/shared/model/remote-control-failures.ts';
import { type FlashRate, StrobeIndex, type StrobeParameters, StrobeRow, StrobesCommand, type StrobeSegments } from '#src/shared/model/strobes-command.ts';
import { bodiesOf } from '#tests/helpers/scripted-remote-control.ts';
import { readJson, stageCallOf } from '#tests/helpers/session-quotes.ts';
import { againstRemote, programmed } from '#tests/helpers/stage-remote-fixtures.ts';

/**
 * The refusal of an index beside a row or a column.
 */
const INDEX_ALONE = 'an index names one strobe, so it comes without a row or a column';

/**
 * A flash rate built past its checks, as a caller that skips the schema could send one.
 */
const uncheckedRate = Brand.nominal<typeof FlashRate.Type>();

/**
 * Lit segments built past their checks.
 */
const uncheckedSegments = Brand.nominal<typeof StrobeSegments.Type>();

/**
 * Looks the stage cannot play: more flashes a second than its limit on flicker allows, a thirteenth segment and a part
 * of one.
 */
const WRONG_LOOKS: readonly StrobeParameters[] = [
  {
    rate: uncheckedRate(4),
  },
  {
    segments: uncheckedSegments(4096),
  },
  {
    segments: uncheckedSegments(1.5),
  },
];

describe('Stage remote strobe commands', () => {
  it.effect('names strobes by index, by row, by column, by both, or the whole field, writing every channel under its name', () => {
    return Effect.gen(function* () {
      const command = yield* Schema.decodeEffect(StrobesCommand)({
        strobes: [
          {
            parameters: {
              color: {
                blue: 1,
                green: 0,
                red: 0.25,
              },
              density: 0.05,
              flashSeconds: 0.04,
              intensity: 1,
              mode: 'sparkle',
              plates: 0.5,
              rate: 3,
              segments: 4095,
              spreadAcross: -4,
              spreadAlong: 4,
              tailSeconds: 0.25,
            },
          },
          {
            index: 55,
            parameters: {
              mode: 'steady',
            },
          },
          {
            parameters: {
              mode: 'flash',
            },
            row: 7,
          },
          {
            column: 6,
            parameters: {},
          },
          {
            column: 0,
            parameters: {},
            row: 0,
          },
        ],
      });

      const { requests, result } = yield* againstRemote((stageRemote) => {
        return stageRemote.setStrobes(command);
      }, programmed('SomeHeldBack'));

      const expected = yield* readJson(`{"Command": {"Strobes": [
        {"Parameters": {
          "Intensity": {"Intensity": 1}, "Plates": {"Plates": 0.5}, "Color": {"Color": {"R": 0.25, "G": 0, "B": 1}}, "Segments": {"Segments": 4095},
          "Mode": {"Mode": "Sparkle"}, "Rate": {"Rate": 3}, "FlashSeconds": {"FlashSeconds": 0.04}, "TailSeconds": {"TailSeconds": 0.25},
          "SpreadAlong": {"SpreadAlong": 4}, "SpreadAcross": {"SpreadAcross": -4}, "Density": {"Density": 0.05}
        }},
        {"Index": {"Index": 55}, "Parameters": {"Mode": {"Mode": "Steady"}}},
        {"Row": {"Row": 7}, "Parameters": {"Mode": {"Mode": "Flash"}}},
        {"Column": {"Column": 6}, "Parameters": {}},
        {"Row": {"Row": 0}, "Column": {"Column": 0}, "Parameters": {}}
      ]}}`);

      assert.deepStrictEqual(bodiesOf(requests), [stageCallOf('SetStrobes', expected)]);
      assert.deepStrictEqual(result, {
        flashForecast: 'some-held-back',
      });
    });
  });

  it.effect('refuses an index beside a row or a column, sending nothing', () => {
    return Effect.gen(function* () {
      const beside = yield* Effect.flip(
        Schema.decodeEffect(StrobesCommand)({
          strobes: [
            {
              column: 2,
              index: 3,
              parameters: {},
            },
          ],
        }),
      );

      const { requests, result } = yield* againstRemote((stageRemote) => {
        return Effect.result(
          stageRemote.setStrobes({
            strobes: [
              {
                index: StrobeIndex.make(3),
                parameters: {},
                row: StrobeRow.make(2),
              },
            ],
          }),
        );
      }, programmed('NoneHeldBack'));

      assert.strictEqual(beside.message, refusalAt(['strobes', 0, 'index'], INDEX_ALONE));
      assertFailure(
        result,
        RemoteCommandInvalid.make({
          message: String.concat('The stage cannot take this SetStrobes: ', refusalAt(['strobes', 0, 'index'], INDEX_ALONE)),
        }),
      );
      assert.deepStrictEqual(requests, []);
    });
  });

  it.effect('fails with RemoteCommandInvalid, naming the field and sending nothing, where a strobe is asked for a fourth flash a second, a thirteenth segment or a part of one', () => {
    return Effect.gen(function* () {
      const runs = yield* Effect.forEach(
        WRONG_LOOKS,
        (parameters) => {
          return againstRemote((stageRemote) => {
            return Effect.flip(
              stageRemote.setStrobes({
                strobes: [
                  {
                    parameters,
                  },
                ],
              }),
            );
          }, programmed('NoneHeldBack'));
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(
        Array.map(runs, ({ result }) => {
          return result.message;
        }),
        [
          String.concat('The stage cannot take this SetStrobes: ', unexpectedAt(['strobes', 0, 'parameters', 'rate'], '0 to 3')),
          String.concat('The stage cannot take this SetStrobes: ', unexpectedAt(['strobes', 0, 'parameters', 'segments'], '0 to 4095')),
          String.concat('The stage cannot take this SetStrobes: ', unexpectedAt(['strobes', 0, 'parameters', 'segments'], 'an integer')),
        ],
      );
      assert.deepStrictEqual(
        Array.flatMap(runs, ({ requests }) => {
          return requests;
        }),
        [],
      );
    });
  });
});
