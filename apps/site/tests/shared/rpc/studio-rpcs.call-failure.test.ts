import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { callFailureMessage } from '#src/shared/model/call-failure.ts';
import { rpcClients } from '#tests/helpers/rpc-client.ts';

/**
 * A Worker that answers every request with a private server diagnostic instead of an RPC response.
 */
const failingWorker = () => {
  return Promise.resolve(
    new Response('<html>private diagnostic</html>', {
      status: 502,
    }),
  );
};

describe('Studio RPC call failure', () => {
  it.effect('shows a failed request as a connection hint without private response diagnostics', () => {
    return Effect.gen(function* () {
      const client = yield* rpcClients(failingWorker)();

      const failure = yield* Effect.flip(client.ListGenerations({}));

      assert.strictEqual(callFailureMessage(failure), 'Could not update Studio. Check your connection and try again.');
    });
  });
});
