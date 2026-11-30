import { assert, layer } from '@effect/vitest';
import { Effect, Redacted } from 'effect';

import { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';
import { requestedGroup } from '#tests/helpers/application-scenarios.ts';
import { studioClientLayer } from '#tests/helpers/studio-client-layer.ts';

layer(studioClientLayer, {
  buildPerTest: true,
})('In-process RPC client', (it) => {
  it.effect('answers with the handlers as the viewer, without HTTP', () => {
    return Effect.gen(function* () {
      yield* requestedGroup(2);
      const studioRpcClient = yield* StudioRpcClient;

      const groups = yield* studioRpcClient.ListGroups({});

      assert.lengthOf(groups.generations, 1);
    });
  });

  it.effect('keeps the typed failure a handler answers with', () => {
    return Effect.gen(function* () {
      const studioRpcClient = yield* StudioRpcClient;

      const failure = yield* Effect.flip(
        studioRpcClient.Connect({
          key: Redacted.make('short'),
        }),
      );

      assert.strictEqual(failure._tag, 'ValidationError');
    });
  });
});
