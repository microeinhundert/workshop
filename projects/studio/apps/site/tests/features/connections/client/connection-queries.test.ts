import { assert, layer } from '@effect/vitest';
import { Effect, Layer, Redacted } from 'effect';

import { ConnectionStatus } from '#src/features/connections/client/connection-queries.ts';
import { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';
import { fixtureClientLayer } from '#tests/helpers/studio-client-layer.ts';

/**
 * The connection status query over the fixture Worker.
 */
const queryLayer = ConnectionStatus.layer.pipe(Layer.provideMerge(fixtureClientLayer));

layer(queryLayer, {
  buildPerTest: true,
})('Connection status query', (it) => {
  it.effect('reads whether the signed-in user has saved a key', () => {
    return Effect.gen(function* () {
      const studioRpcClient = yield* StudioRpcClient;
      const connectionStatus = yield* ConnectionStatus;
      const before = yield* connectionStatus({});

      yield* studioRpcClient.Connect({
        key: Redacted.make('bfl-test-private-key'),
      });
      const after = yield* connectionStatus({});

      assert.deepStrictEqual([before.connected, after.connected], [false, true]);
    });
  });
});
