import { assert, describe, it } from '@effect/vitest';
import { assertFailure } from '@effect/vitest/utils';
import { refusalAt } from '@microeinhundert/test-kit';
import { Effect, Schema, String } from 'effect';

import { FixtureIndex, FixturesCommand } from '#src/shared/model/fixtures-command.ts';
import { RemoteAnswerUnreadable, RemoteCommandInvalid } from '#src/shared/model/remote-control-failures.ts';
import { bodiesOf } from '#tests/helpers/scripted-remote-control.ts';
import { readJson, stageCallOf } from '#tests/helpers/session-quotes.ts';
import { accepted, againstRemote, programmed } from '#tests/helpers/stage-remote-fixtures.ts';

describe('Stage remote programmer commands', () => {
  it.effect('answers whether the limit on flicker leaves out a flash of what the show’s state and the Fixtures are asked for', () => {
    return Effect.gen(function* () {
      const strobing = yield* Schema.decodeEffect(FixturesCommand)({
        fixtures: [
          {
            group: 'rails',
            parameters: {
              shutterMode: 'strobe',
              strobeRate: 20,
            },
          },
        ],
      });

      const limited = yield* againstRemote((stageRemote) => {
        return Effect.all([stageRemote.setFixtures(strobing), stageRemote.setShow({})], {
          concurrency: 1,
        });
      }, programmed('SomeHeldBack'));

      const whole = yield* againstRemote((stageRemote) => {
        return stageRemote.setFixtures(strobing);
      }, programmed('NoneHeldBack'));

      assert.deepStrictEqual(limited.result, [
        {
          flashForecast: 'some-held-back',
        },
        {
          flashForecast: 'some-held-back',
        },
      ]);
      assert.deepStrictEqual(whole.result, {
        flashForecast: 'none-held-back',
      });
    });
  });

  it.effect('fails with RemoteAnswerUnreadable where the stage does not say whether it plays the Fixtures as asked', () => {
    return Effect.gen(function* () {
      const { result } = yield* againstRemote((stageRemote) => {
        return Effect.flip(
          stageRemote.setFixtures({
            fixtures: [],
          }),
        );
      }, accepted);

      assert.isTrue(Schema.is(RemoteAnswerUnreadable)(result));
      assert.include(result.message, 'Remote Control answered SetFixtures with a body the client cannot read');
    });
  });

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
      }, programmed('NoneHeldBack'));

      const expected = yield* readJson(`{"Command": {"Fixtures": [{"Group": {"Group": "GapColumns"}, "Index": {"Index": 113}, "Parameters": {
        "Pan": {"Values": [-270]}, "Tilt": {"Values": [135]}, "MoveSpeed": {"Values": [0.5]}, "Dimmer": {"Values": [1]}, "Shutter": {"Values": [1]},
        "ShutterMode": {"ShutterMode": "RandomStrobe"}, "StrobeRate": {"Values": [20]}, "Cyan": {"Values": [0.25]}, "Magenta": {"Values": [0.5]},
        "Yellow": {"Values": [0.75]}, "Cto": {"Values": [0.1]}, "ColorWheel": {"Values": [2.5]}, "Zoom": {"Values": [55]}, "FocusDistance": {"Values": [100]},
        "Iris": {"Values": [0.5]}, "LightFrost": {"Values": [0.2]}, "HeavyFrost": {"Values": [0]}, "RotatingGobo": {"Values": [6]},
        "RotatingGoboAngle": {"Values": [720]}, "RotatingGoboSpeed": {"Values": [-600]}, "StaticGobo": {"Values": [3.5]},
        "StaticGoboSpeed": {"Values": [10]}, "AnimationWheel": {"Values": [1]}, "AnimationWheelSpeed": {"Values": [-360]},
        "Prism": {"Prism": "Linear"}, "PrismAngle": {"Values": [-45]}, "PrismSpeed": {"Values": [600]},
        "Framing": [{"Insertion": {"Values": [0.5]}, "Angle": {"Values": [-30]}}, {}, {"Angle": {"Values": [30]}}], "FramingRotation": {"Values": [60]}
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
        return Effect.result(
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

      assert.strictEqual(lone.message, refusalAt(['fixtures', 0, 'index'], 'an index counts the heads of a group, so it comes with a group'));
      assert.strictEqual(past.message, refusalAt(['fixtures', 0, 'index'], 'index 55 is past the last head of apron, whose 55 heads are 0 to 54'));
      assert.lengthOf(named.fixtures, 2);
      assertFailure(
        result,
        RemoteCommandInvalid.make({
          message: String.concat('The stage cannot take this SetFixtures: ', refusalAt(['fixtures', 0, 'index'], 'index 49 is past the last head of rails, whose 49 heads are 0 to 48')),
        }),
      );
      assert.deepStrictEqual(requests, []);
    });
  });
});
