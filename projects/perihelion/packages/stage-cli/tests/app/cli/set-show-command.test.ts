import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { readJson, stageCallOf } from '@microeinhundert/perihelion-remote-control/testing';
import { Effect } from 'effect';

import { againstStage, PLAYED_AS_ASKED } from '#tests/helpers/remote-stage.ts';

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Set show command', (it) => {
  it.effect('set-show programs the fields given, by group, and leaves out every group none of whose fields is given', () => {
    return Effect.gen(function* () {
      const actAndColour = yield* againstStage(['set-show', '--act', '4', '--primary', '1,0.1,0.05', '--flames-at', '61'], 200, PLAYED_AS_ASKED);
      const screensAndBaffles = yield* againstStage(['set-show', '--look', 'amber-stripes', '--motif-level', '0.5', '--wall-level', '0.035', '--no-baffles'], 200, PLAYED_AS_ASKED);
      const tempo = yield* againstStage(['set-show', '--tempo', '300'], 200, PLAYED_AS_ASKED);

      const first = yield* readJson('{"Command": {"Clock": {"Act": {"Act": 4}}, "Palette": {"Primary": {"Primary": {"R": 1, "G": 0.1, "B": 0.05}}}, "Effects": {"Flames": {"StartSeconds": {"StartSeconds": 61}}}}}');

      const second = yield* readJson('{"Command": {"Screens": {"Look": {"Look": "AmberStripes"}, "MotifLevel": {"MotifLevel": 0.5}, "WallLevel": {"WallLevel": 0.035}}, "bAreBafflesFlownIn": {"bAreBafflesFlownIn": false}}}');

      assert.deepStrictEqual(actAndColour.bodies, [stageCallOf('SetShow', first)]);
      assert.deepStrictEqual(screensAndBaffles.bodies, [stageCallOf('SetShow', second)]);
      assert.deepStrictEqual(tempo.bodies, [
        stageCallOf('SetShow', {
          Command: {
            Clock: {
              Tempo: {
                Tempo: 300,
              },
            },
          },
        }),
      ]);
      assert.deepStrictEqual(tempo.printed, ['programmed the show', 'programmed the show', 'programmed the show']);
    });
  });

  it.effect('set-show fires the smoke machines’ bed and columns and the confetti cannons each at its own time', () => {
    return Effect.gen(function* () {
      const { bodies, printed } = yield* againstStage(['set-show', '--smoke-bed-at', '30', '--smoke-columns-at', '45', '--confetti-at', '46', '--confetti-pieces', '1000'], 200, PLAYED_AS_ASKED);

      const expected = yield* readJson(
        '{"Command": {"Effects": {"SmokeBed": {"StartSeconds": {"StartSeconds": 30}}, "SmokeColumns": {"StartSeconds": {"StartSeconds": 45}}, "Confetti": {"StartSeconds": {"StartSeconds": 46}}, "ConfettiPieces": {"ConfettiPieces": 1000}}}}',
      );

      assert.deepStrictEqual(bodies, [stageCallOf('SetShow', expected)]);
      assert.deepStrictEqual(printed, ['programmed the show']);
    });
  });
});
