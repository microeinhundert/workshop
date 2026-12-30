import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { commandReferences } from '@microeinhundert/kit-foundation/command-reference';
import { readJson, stageCallOf } from '@microeinhundert/perihelion-remote-control/testing';
import { Array, Effect, Struct } from 'effect';

import { setShowCommand } from '#src/app/cli/set-show-command.ts';
import { againstStage, PLAYED_AS_ASKED } from '#tests/helpers/remote-stage.ts';

/**
 * The flag of `set-show` that says how the stage is reached, and nothing of the show.
 */
const CONNECTION_FLAG = 'websocket';

/**
 * Every flag of the show's state with a value no other flag has, so that one that sets another's field shows.
 */
const GIVEN_FLAGS = [
  ['act', '4'],
  ['backdrop-level', '0.1'],
  ['baffles', 'true'],
  ['beat', '32.5'],
  ['confetti-at', '10'],
  ['confetti-pieces', '1000'],
  ['flame-level', '0.2'],
  ['flames-at', '20'],
  ['jet-mask', '63'],
  ['jets-at', '30'],
  ['look', 'rings'],
  ['motif', 'ripple'],
  ['motif-level', '0.3'],
  ['primary', 'Key one'],
  ['screen-primary', 'Wall one'],
  ['screen-secondary', 'Wall two'],
  ['secondary', 'Key two'],
  ['smoke-bed-at', '40'],
  ['smoke-columns-at', '50'],
  ['sparks-at', '60'],
  ['tempo', '124'],
  ['wall-level', '0.4'],
];

layer(NodeServices.layer)('Set show command, its flags', (it) => {
  it.effect('every flag the help lists, in its order, reaches its own field of the request', () => {
    return Effect.gen(function* () {
      const references = yield* commandReferences(setShowCommand);

      const names = Array.map(GIVEN_FLAGS, ([name]) => {
        return name;
      });

      const args = Array.map(GIVEN_FLAGS, ([name, value]) => {
        return `--${name}=${value}`;
      });

      const { bodies } = yield* againstStage(['set-show', ...args], 200, PLAYED_AS_ASKED);

      const expected = yield* readJson(`{
        "Command": {
          "bAreBafflesFlownIn": {"bAreBafflesFlownIn": true},
          "Clock": {"Act": {"Act": 4}, "Beat": {"Beat": 32.5}, "Tempo": {"Tempo": 124}},
          "Effects": {
            "Confetti": {"StartSeconds": {"StartSeconds": 10}},
            "ConfettiPieces": {"ConfettiPieces": 1000},
            "FlameLevel": {"FlameLevel": 0.2},
            "Flames": {"StartSeconds": {"StartSeconds": 20}},
            "JetMask": {"JetMask": 63},
            "Jets": {"StartSeconds": {"StartSeconds": 30}},
            "SmokeBed": {"StartSeconds": {"StartSeconds": 40}},
            "SmokeColumns": {"StartSeconds": {"StartSeconds": 50}},
            "Sparks": {"StartSeconds": {"StartSeconds": 60}}
          },
          "Palette": {"Primary": {"Primary": {"Preset": "Key one"}}, "Secondary": {"Secondary": {"Preset": "Key two"}}},
          "Screens": {
            "BackdropLevel": {"BackdropLevel": 0.1},
            "Look": {"Look": "Rings"},
            "Motif": {"Motif": "Ripple"},
            "MotifLevel": {"MotifLevel": 0.3},
            "Primary": {"Primary": {"Preset": "Wall one"}},
            "Secondary": {"Secondary": {"Preset": "Wall two"}},
            "WallLevel": {"WallLevel": 0.4}
          }
        }
      }`);

      const flags = Array.flatMap(references, ({ flags: own }) => {
        return Array.map(own, Struct.get('name'));
      });

      assert.deepStrictEqual(bodies, [stageCallOf('SetShow', expected)]);
      assert.deepStrictEqual(flags, [...names, CONNECTION_FLAG]);
    });
  });
});
