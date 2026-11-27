import { assert, layer } from '@effect/vitest';
import { Effect, Layer } from 'effect';

import { GroupStatus } from '#src/features/generations/client/group-queries.ts';
import { requestedGroup } from '#tests/helpers/application-scenarios.ts';
import { studioClientLayer } from '#tests/helpers/studio-client-layer.ts';

/**
 * The group query over the in-process Studio RPC client.
 */
const queriesLayer = GroupStatus.layer.pipe(Layer.provideMerge(studioClientLayer));

layer(queriesLayer, {
  buildPerTest: true,
})('Group queries', (it) => {
  it.effect('reads a group’s saved state', () => {
    return Effect.gen(function* () {
      const address = yield* requestedGroup(2);
      const groupStatus = yield* GroupStatus;

      const state = yield* groupStatus(address);

      assert.strictEqual(state.count, 2);
    });
  });
});
