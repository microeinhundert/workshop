import { assert, describe, it } from '@effect/vitest';
import { assertFailure } from '@effect/vitest/utils';
import { Array, Effect, Schema } from 'effect';

import { FixtureIndex, FixturesCommand } from '#src/shared/model/fixtures-command.ts';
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

describe('Stage remote programmer commands', () => {
  it.effect('writes every channel of a moving head under the names of FPerihelionFixtureParameters, framing blades as a plain list', () => {
    return Effect.gen(function* () {
      const command = yield* Schema.decodeEffect(FixturesCommand)({
        fixtures: [
          {
            group: 'gap-columns',
            index: 113,
            parameters: {
              animationWheel: 1,
              animationWheelSpeed: -360,
              colorWheel: 2.5,
              cto: 0.1,
              cyan: 0.25,
              dimmer: 1,
              focusDistance: 100,
              framing: [
                {
                  angle: -30,
                  insertion: 0.5,
                },
                {},
                {
                  angle: 30,
                },
              ],
              framingRotation: 60,
              heavyFrost: 0,
              iris: 0.5,
              lightFrost: 0.2,
              magenta: 0.5,
              moveSpeed: 0.5,
              pan: -270,
              prism: 'linear',
              prismAngle: -45,
              prismSpeed: 600,
              rotatingGobo: 6,
              rotatingGoboAngle: 720,
              rotatingGoboSpeed: -600,
              shutter: 1,
              shutterMode: 'random-strobe',
              staticGobo: 3.5,
              staticGoboSpeed: 10,
              strobeRate: 20,
              tilt: 135,
              yellow: 0.75,
              zoom: 55,
            },
          },
        ],
      });

      const { requests } = yield* againstRemote((stageRemote) => {
        return stageRemote.setFixtures(command);
      }, accepted);

      const expected = yield* readJson(`{"Command": {"Fixtures": [{"Group": {"Group": "GapColumns"}, "Index": {"Index": 113}, "Parameters": {
        "Pan": {"Pan": -270}, "Tilt": {"Tilt": 135}, "MoveSpeed": {"MoveSpeed": 0.5}, "Dimmer": {"Dimmer": 1}, "Shutter": {"Shutter": 1},
        "ShutterMode": {"ShutterMode": "RandomStrobe"}, "StrobeRate": {"StrobeRate": 20}, "Cyan": {"Cyan": 0.25}, "Magenta": {"Magenta": 0.5},
        "Yellow": {"Yellow": 0.75}, "Cto": {"Cto": 0.1}, "ColorWheel": {"ColorWheel": 2.5}, "Zoom": {"Zoom": 55}, "FocusDistance": {"FocusDistance": 100},
        "Iris": {"Iris": 0.5}, "LightFrost": {"LightFrost": 0.2}, "HeavyFrost": {"HeavyFrost": 0}, "RotatingGobo": {"RotatingGobo": 6},
        "RotatingGoboAngle": {"RotatingGoboAngle": 720}, "RotatingGoboSpeed": {"RotatingGoboSpeed": -600}, "StaticGobo": {"StaticGobo": 3.5},
        "StaticGoboSpeed": {"StaticGoboSpeed": 10}, "AnimationWheel": {"AnimationWheel": 1}, "AnimationWheelSpeed": {"AnimationWheelSpeed": -360},
        "Prism": {"Prism": "Linear"}, "PrismAngle": {"PrismAngle": -45}, "PrismSpeed": {"PrismSpeed": 600},
        "Framing": [{"Insertion": {"Insertion": 0.5}, "Angle": {"Angle": -30}}, {}, {"Angle": {"Angle": 30}}], "FramingRotation": {"FramingRotation": 60}
      }}]}}`);

      assert.deepStrictEqual(bodiesOf(requests), [stageCallOf('SetFixtures', expected)]);
    });
  });

  it.effect('refuses a head index without a group, or past the last head of its group, sending nothing', () => {
    return Effect.gen(function* () {
      const lone = yield* Effect.flip(
        Schema.decodeEffect(FixturesCommand)({
          fixtures: [
            {
              index: 3,
              parameters: {},
            },
          ],
        }),
      );

      const past = yield* Effect.flip(
        Schema.decodeEffect(FixturesCommand)({
          fixtures: [
            {
              group: 'apron',
              index: 55,
              parameters: {},
            },
          ],
        }),
      );

      const named = yield* Schema.decodeEffect(FixturesCommand)({
        fixtures: [
          {
            id: 7,
            index: 3,
            parameters: {},
          },
          {
            group: 'gap-columns',
            index: 113,
            parameters: {},
          },
        ],
      });

      const { requests, result } = yield* againstRemote((stageRemote) => {
        return Effect.flip(
          stageRemote.setFixtures({
            fixtures: [
              {
                group: 'rails',
                index: FixtureIndex.make(49),
                parameters: {},
              },
            ],
          }),
        );
      }, accepted);

      assert.include(lone.message, 'an index counts the heads of a group, so it comes with a group');
      assert.include(past.message, 'index 55 is past the last head of apron, whose 55 heads are 0 to 54');
      assert.lengthOf(named.fixtures, 2);
      assert.strictEqual(result._tag, 'RemoteCommandInvalid');
      assert.include(result.message, 'index 49 is past the last head of rails, whose 49 heads are 0 to 48');
      assert.deepStrictEqual(requests, []);
    });
  });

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
