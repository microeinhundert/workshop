import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Option, Schema } from 'effect';

import { WireFixtures } from '#src/shared/api/programmer-wire.ts';
import { FixturesCommand } from '#src/shared/model/fixtures-command.ts';
import { LasersCommand } from '#src/shared/model/lasers-command.ts';
import { readJson, stageCallOf } from '#tests/helpers/session-quotes.ts';
import { accepted, againstRemote, programmed } from '#tests/helpers/stage-remote-fixtures.ts';

/**
 * Reads a command of the heads as an application gives it.
 */
const decodeFixtures = Schema.decodeUnknownEffect(FixturesCommand);

/**
 * Reads a command of the lasers as an application gives it.
 */
const decodeLasers = Schema.decodeUnknownEffect(LasersCommand);

/**
 * A command that programs the rails' heads.
 */
const railsWith = (parameters: Schema.Json) => {
  return {
    fixtures: [
      {
        group: 'rails',
        parameters,
      },
    ],
  };
};

layer(NodeServices.layer)('Stage remote channels', (it) => {
  it.effect('writes a value as a list of one, a spread, a phaser and a swing by their fields, and the selection beside them', () => {
    return Effect.gen(function* () {
      const command = yield* decodeFixtures({
        fixtures: [
          {
            group: 'rails',
            parameters: {
              color: {
                phaser: {
                  beats: 2,
                  steps: [
                    {
                      transition: 0,
                      value: {
                        preset: 'House',
                      },
                    },
                    {
                      value: {
                        blue: 0,
                        green: 0,
                        red: 1,
                      },
                      width: 2,
                    },
                  ],
                },
              },
              dimmer: 0.5,
              pan: {
                isStepped: true,
                values: [-30, 30],
              },
              rotatingGobo: {
                phaser: {
                  steps: [{ value: 1 }, { value: 2 }],
                },
              },
              tilt: {
                swing: {
                  beats: 8,
                  phases: [0, 360],
                  steps: [
                    {
                      value: -5,
                    },
                    { value: 5 },
                  ],
                },
                values: [40],
              },
            },
            selection: {
              blocks: 2,
              every: 2,
              groups: 3,
              isPanMirrored: true,
              isTiltMirrored: false,
              offset: 1,
              order: 'lines',
              wings: 2,
            },
          },
        ],
      });

      const { requests } = yield* againstRemote((stageRemote) => {
        return stageRemote.setFixtures(command);
      }, programmed('NoneHeldBack'));

      const expected = yield* readJson(`{"Command": {"Fixtures": [{
        "Group": {"Group": "Rails"},
        "Parameters": {
          "Color": {"Phaser": {"Beats": 2, "Steps": [{"Value": {"Preset": "House"}, "Transition": 0}, {"Value": {"R": 1, "G": 0, "B": 0}, "Width": 2}]}},
          "Dimmer": {"Values": [0.5]},
          "Pan": {"Values": [-30, 30], "bIsStepped": true},
          "RotatingGobo": {"Phaser": {"Steps": [{"Value": 1}, {"Value": 2}]}},
          "Tilt": {"Values": [40], "Swing": {"Beats": 8, "Phases": [0, 360], "Steps": [{"Value": -5}, {"Value": 5}]}}
        },
        "Selection": {"Order": "Lines", "Every": 2, "Offset": 1, "Blocks": 2, "Wings": 2, "Groups": 3, "bIsPanMirrored": true, "bIsTiltMirrored": false}
      }]}}`);

      assert.deepStrictEqual(Option.getOrThrow(requests[0]?.body ?? Option.none()), stageCallOf('SetFixtures', expected));
    });
  });

  it.effect('writes a laser entry’s selection and channels as a head’s', () => {
    return Effect.gen(function* () {
      const command = yield* decodeLasers({
        lasers: [
          {
            bank: 'gaps',
            parameters: {
              beams: {
                values: [5, 9],
              },
              pan: {
                values: [-10, 10],
              },
            },
            selection: {
              order: 'cells',
            },
          },
        ],
      });

      const { requests } = yield* againstRemote((stageRemote) => {
        return stageRemote.setLasers(command);
      }, accepted);

      const expected = yield* readJson('{"Command": {"Lasers": [{"Bank": {"Bank": "Gaps"}, "Parameters": {"Beams": {"Values": [5, 9]}, "Pan": {"Values": [-10, 10]}}, "Selection": {"Order": "Cells"}}]}}');

      assert.deepStrictEqual(Option.getOrThrow(requests[0]?.body ?? Option.none()), stageCallOf('SetLasers', expected));
    });
  });

  it.effect('reads what it wrote as the command it was, a value alone as itself and a channel left out as none', () => {
    return Effect.gen(function* () {
      const command = yield* decodeFixtures(
        railsWith({
          dimmer: 0.5,
          pan: {
            values: [-30, 30],
          },
          tilt: {
            swing: {
              steps: [
                {
                  value: -5,
                },
                { value: 5 },
              ],
            },
            values: [40],
          },
        }),
      );

      const written = yield* Schema.encodeEffect(WireFixtures)(command);
      const read = yield* Schema.decodeEffect(WireFixtures)(written);

      const withEmpty = yield* readJson('{"Fixtures": [{"Group": {"Group": "Rails"}, "Parameters": {"Dimmer": {}, "Pan": {"Values": [3]}}}]}');
      const readEmpty = yield* Schema.decodeUnknownEffect(WireFixtures)(withEmpty);

      const panAlone = yield* decodeFixtures(
        railsWith({
          pan: 3,
        }),
      );

      assert.deepStrictEqual(read, command);
      assert.deepStrictEqual(readEmpty, panAlone);
    });
  });
});
