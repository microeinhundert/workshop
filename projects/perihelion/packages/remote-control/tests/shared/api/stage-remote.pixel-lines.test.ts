import { assert, describe, it } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { refusalAt, unexpectedAt } from '@microeinhundert/test-kit';
import { Array, Brand, Effect, Schema, String } from 'effect';

import { LineMetres, type PixelLineEntry, PixelLineIndex, PixelLinesCommand, type RunnerSpeed } from '#src/shared/model/pixel-lines-command.ts';
import { RemoteCommandInvalid } from '#src/shared/model/remote-control-failures.ts';
import { bodiesOf } from '#tests/helpers/scripted-remote-control.ts';
import { readJson, stageCallOf } from '#tests/helpers/session-quotes.ts';
import { againstRemote, programmed } from '#tests/helpers/stage-remote-fixtures.ts';

/**
 * The refusal of a stretch between the middles of two tubes.
 */
const NO_TUBE = 'the stretch holds the middle of no tube: the tubes are a metre long, their middles at 0.5, 1.5 and on to 86.5';

/**
 * A speed built past its checks, as a caller that skips the schema could send one.
 */
const uncheckedSpeed = Brand.nominal<typeof RunnerSpeed.Type>();

/**
 * Stretches the stage programs no tube of: one that ends where it begins, one between two middles, and one turned
 * round.
 */
const EMPTY_STRETCHES: readonly PixelLineEntry[] = [
  {
    from: LineMetres.make(87),
    parameters: {},
  },
  {
    from: LineMetres.make(10.6),
    parameters: {},
    to: LineMetres.make(11.4),
  },
  {
    from: LineMetres.make(30),
    line: PixelLineIndex.make(2),
    parameters: {},
    to: LineMetres.make(20),
  },
];

describe('Stage remote pixel line commands', () => {
  it.effect('names a stretch by its line and its ends, or every line whole, writing every channel under its name', () => {
    return Effect.gen(function* () {
      const command = yield* Schema.decodeEffect(PixelLinesCommand)({
        lines: [
          {
            parameters: {
              color: {
                blue: 1,
                green: 0,
                red: 0.25,
              },
              length: 8,
              level: 0.03,
              secondColor: {
                blue: 0,
                green: 0,
                red: 0,
              },
              source: 'runner',
              spacing: 24,
              speed: -50,
              tail: 0.5,
            },
          },
          {
            from: 0,
            line: 6,
            parameters: {
              source: 'screens',
            },
            to: 0.5,
          },
          {
            from: 86.5,
            parameters: {
              source: 'wave',
            },
          },
        ],
      });

      const { requests, result } = yield* againstRemote((stageRemote) => {
        return stageRemote.setPixelLines(command);
      }, programmed('SomeHeldBack'));

      const expected = yield* readJson(`{"Command": {"Lines": [
        {"Parameters": {
          "Level": {"Level": 0.03}, "Color": {"Color": {"R": 0.25, "G": 0, "B": 1}}, "SecondColor": {"SecondColor": {"R": 0, "G": 0, "B": 0}},
          "Source": {"Source": "Runner"}, "Length": {"Length": 8}, "Spacing": {"Spacing": 24}, "Speed": {"Speed": -50}, "Tail": {"Tail": 0.5}
        }},
        {"Line": {"Line": 6}, "From": {"From": 0}, "To": {"To": 0.5}, "Parameters": {"Source": {"Source": "Screens"}}},
        {"From": {"From": 86.5}, "Parameters": {"Source": {"Source": "Wave"}}}
      ]}}`);

      assert.deepStrictEqual(bodiesOf(requests), [stageCallOf('SetPixelLines', expected)]);
      assert.deepStrictEqual(result, {
        flashForecast: 'some-held-back',
      });
    });
  });

  it.effect('refuses a stretch that holds the middle of no tube, sending nothing', () => {
    return Effect.gen(function* () {
      const runs = yield* Effect.forEach(
        EMPTY_STRETCHES,
        (entry) => {
          return againstRemote((stageRemote) => {
            return Effect.flip(
              stageRemote.setPixelLines({
                lines: [entry],
              }),
            );
          }, programmed('NoneHeldBack'));
        },
        {
          concurrency: 1,
        },
      );

      deepStrictEqual(
        runs,
        Array.map(EMPTY_STRETCHES, () => {
          return {
            requests: [],
            result: RemoteCommandInvalid.make({
              message: String.concat('The stage cannot take this SetPixelLines: ', refusalAt(['lines', 0, 'to'], NO_TUBE)),
            }),
          };
        }),
      );
    });
  });

  it.effect('fails with RemoteCommandInvalid, naming the field and sending nothing, where a runner is asked for over 60 metres a second', () => {
    return Effect.gen(function* () {
      const runs = yield* Effect.forEach(
        [61, -61],
        (speed) => {
          return againstRemote((stageRemote) => {
            return Effect.flip(
              stageRemote.setPixelLines({
                lines: [
                  {
                    parameters: {
                      speed: uncheckedSpeed(speed),
                    },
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
        Array.replicate(String.concat('The stage cannot take this SetPixelLines: ', unexpectedAt(['lines', 0, 'parameters', 'speed'], '-60 to 60')), 2),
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
