import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { readJson, stageCallOf } from '@microeinhundert/perihelion-remote-control/testing';
import { Effect } from 'effect';

import { againstStage } from '#tests/helpers/remote-stage.ts';

layer(NodeServices.layer)('Skip opening command', (it) => {
  it.effect('ends the Opening with a command that carries nothing', () => {
    return Effect.gen(function* () {
      const { bodies, printed } = yield* againstStage(['skip-opening'], 200, {});
      const expected = yield* readJson('{"Command": {}}');

      assert.deepStrictEqual(bodies, [stageCallOf('SkipOpening', expected)]);
      assert.deepStrictEqual(printed, ['skipped the Opening']);
    });
  });
});
