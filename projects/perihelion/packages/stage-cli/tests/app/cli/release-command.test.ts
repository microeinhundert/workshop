import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { sessionQuotes, stageCallOf } from '@microeinhundert/perihelion-remote-control/testing';
import { Effect } from 'effect';

import { againstStage } from '#tests/helpers/remote-stage.ts';

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Release command', (it) => {
  it.effect('releases the channels named, or every channel', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;
      const fixtures = yield* againstStage(['release', '--channel', 'fixtures'], 200, {});
      const all = yield* againstStage(['release'], 200, {});

      assert.deepStrictEqual(fixtures.bodies, [stageCallOf('Release', session.releaseFixtures)]);
      assert.deepStrictEqual(all.bodies, [stageCallOf('Release', session.releaseAll)]);
      assert.deepStrictEqual(all.printed, ['released fixtures', 'released every channel']);
    });
  });
});
