import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { readJson, stageCallOf } from '@microeinhundert/perihelion-remote-control/testing';
import { Effect } from 'effect';

import { againstStage, FLICKER_LIMITED, PLAYED_AS_ASKED } from '#tests/helpers/remote-stage.ts';

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Colour preset commands', (it) => {
  it.effect('set-color-presets stores a colour under its name and says where the stage leaves out flashes of what follows it', () => {
    return Effect.gen(function* () {
      const { bodies, printed } = yield* againstStage(['set-color-presets', '--name', 'House red', '--color', '1,0.1,0.05'], 200, FLICKER_LIMITED);
      const expected = yield* readJson('{"Command": {"Presets": [{"Name": "House red", "Color": {"R": 1, "G": 0.1, "B": 0.05}}]}}');

      assert.deepStrictEqual(bodies, [stageCallOf('SetColorPresets', expected)]);
      assert.deepStrictEqual(printed, ['programmed the preset House red', 'the stage leaves out flashes of this, to keep to its limit on flicker (get-state prints it)']);
    });
  });

  it.effect('remove-color-presets removes every preset it names', () => {
    return Effect.gen(function* () {
      const { bodies, printed } = yield* againstStage(['remove-color-presets', '--name', 'House red', '--name', 'Sky'], 200, PLAYED_AS_ASKED);
      const expected = yield* readJson('{"Command": {"Names": ["House red", "Sky"]}}');

      assert.deepStrictEqual(bodies, [stageCallOf('RemoveColorPresets', expected)]);
      assert.deepStrictEqual(printed, ['removed House red, Sky']);
    });
  });

  it.effect('a colour flag takes a preset by its name, and set-show the LED wall’s own two colours', () => {
    return Effect.gen(function* () {
      const { bodies } = yield* againstStage(['set-show', '--primary', 'House red', '--screen-primary', 'Accent', '--screen-secondary', '0,0,1'], 200, PLAYED_AS_ASKED);

      const expected = yield* readJson('{"Command": {"Palette": {"Primary": {"Primary": {"Preset": "House red"}}}, "Screens": {"Primary": {"Primary": {"Preset": "Accent"}}, "Secondary": {"Secondary": {"R": 0, "G": 0, "B": 1}}}}}');

      assert.deepStrictEqual(bodies, [stageCallOf('SetShow', expected)]);
    });
  });
});
