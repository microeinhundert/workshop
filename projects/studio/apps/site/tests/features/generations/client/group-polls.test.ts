import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { pollGroups } from '#src/features/generations/client/group-polls.ts';
import { pageGroups } from '#src/features/generations/model/group-folders.ts';
import { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { requestedGroup } from '#tests/helpers/application-scenarios.ts';
import { studioClientLayer } from '#tests/helpers/studio-client-layer.ts';

/**
 * The ready members the groups listing shows for each of its groups.
 */
const listedReady = Effect.gen(function* () {
  const studioRpcClient = yield* StudioRpcClient;
  const page = yield* studioRpcClient.ListGroups({});

  return Array.map(pageGroups(page), (card) => {
    return card.counts.ready;
  });
});

layer(studioClientLayer, {
  buildPerTest: true,
})('Group polls', (it) => {
  it.effect('bring the saved summary of the groups they poll up to date, which reading the listing alone never does', () => {
    return Effect.gen(function* () {
      const ref = yield* requestedGroup(2);
      const studioRpcClient = yield* StudioRpcClient;
      const stale = yield* listedReady;

      yield* pollGroups(studioRpcClient, [ref]);
      const fresh = yield* listedReady;

      assert.deepStrictEqual([stale, fresh], [[0], [2]]);
    });
  });

  it.effect('go on past a group whose poll failed', () => {
    return Effect.gen(function* () {
      const ref = yield* requestedGroup(2);
      const studioRpcClient = yield* StudioRpcClient;

      yield* pollGroups(studioRpcClient, [generationRef(ref.draftId, 'missing-group'), ref]);
      const ready = yield* listedReady;

      assert.deepStrictEqual(ready, [2]);
    });
  });
});
