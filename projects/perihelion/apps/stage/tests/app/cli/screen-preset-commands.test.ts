import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { readJson, stageCallOf } from '@microeinhundert/perihelion-remote-control/testing';
import { Effect } from 'effect';

import { againstStage, PLAYED_AS_ASKED } from '#tests/helpers/remote-stage.ts';

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('The screen presets’ commands', (it) => {
  it.effect('set-screen-presets stores a picture under its name', () => {
    return Effect.gen(function* () {
      const { bodies, printed } = yield* againstStage(['set-screen-presets', '--name', 'House', '--layer', '{"name": "Rings", "generator": "rings"}'], 200, PLAYED_AS_ASKED);
      const expected = yield* readJson('{"Command": {"Presets": [{"Name": "House", "Layers": [{"Name": "Rings", "Generator": "Rings"}]}]}}');

      assert.deepStrictEqual(bodies, [stageCallOf('SetScreenPresets', expected)]);
      assert.deepStrictEqual(printed, ['programmed the screen preset House']);
    });
  });

  it.effect('remove-screen-presets removes every preset it names', () => {
    return Effect.gen(function* () {
      const { bodies, printed } = yield* againstStage(['remove-screen-presets', '--name', 'House', '--name', 'Rain'], 200, {});
      const expected = yield* readJson('{"Command": {"Names": ["House", "Rain"]}}');

      assert.deepStrictEqual(bodies, [stageCallOf('RemoveScreenPresets', expected)]);
      assert.deepStrictEqual(printed, ['removed House, Rain']);
    });
  });
});
