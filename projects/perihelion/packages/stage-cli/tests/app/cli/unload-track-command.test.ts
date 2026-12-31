import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { readJson, stageCallOf } from '@microeinhundert/perihelion-remote-control/testing';
import { Effect } from 'effect';

import { againstStage } from '#tests/helpers/remote-stage.ts';

layer(NodeServices.layer)('Unload track command', (it) => {
  it.effect('goes back to the built-in Show with a command that carries nothing', () => {
    return Effect.gen(function* () {
      const { bodies, printed } = yield* againstStage(['unload-track'], 200, {});
      const expected = yield* readJson('{"Command": {}}');

      assert.deepStrictEqual(bodies, [stageCallOf('UnloadTrack', expected)]);
      assert.deepStrictEqual(printed, ['unloaded the Track']);
    });
  });
});
