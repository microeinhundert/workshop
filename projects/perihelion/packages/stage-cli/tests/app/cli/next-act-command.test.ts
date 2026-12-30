import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { sessionQuotes, stageCallOf } from '@microeinhundert/perihelion-remote-control/testing';
import { Effect } from 'effect';

import { againstStage } from '#tests/helpers/remote-stage.ts';

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Next Act command', (it) => {
  it.effect('jumps to the next Act', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;
      const { bodies, printed } = yield* againstStage(['next-act'], 200, {});

      assert.deepStrictEqual(bodies, [stageCallOf('NextAct', session.nextAct)]);
      assert.deepStrictEqual(printed, ['moved to the next Act']);
    });
  });
});
