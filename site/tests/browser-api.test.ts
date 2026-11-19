import { describe, it } from '@effect/vitest';
import { strictEqual } from '@effect/vitest/utils';
import { Effect } from 'effect';
import { expect } from 'vite-plus/test';

import { NotFoundError } from '@/shared/model/errors';
import { callFailureMessage } from '@/shared/rpc/studio-client';

import { rpcClients } from './helpers/rpc-client.ts';
import { studio } from './helpers/studio.ts';
import { responseText } from './helpers/transport.ts';

/**
 * A Worker that answers every request with a private server diagnostic instead of an RPC response.
 */
const failingWorker = () => {
  return Promise.resolve(new Response('<html>private diagnostic</html>', { status: 502 }));
};

describe('Browser data calls', () => {
  it.effect('preserves actionable connection errors in the server-rendered form', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const response = yield* fixture.request('/actions/connection', { body: new URLSearchParams({ key: 'short' }) });
      const page = yield* responseText(response);
      expect(page).toMatch(/id="status"[^>]*[\s\S]*API key/u);
    });
  });

  it.effect('shows a failed request as a connection hint without private response diagnostics', () => {
    return Effect.gen(function* () {
      const client = yield* rpcClients(failingWorker)();
      const failure = yield* Effect.flip(client.ListGenerations({}));
      strictEqual(callFailureMessage(failure), 'Could not update Studio. Check your connection and try again.');
    });
  });

  it('shows a Studio failure with its own message', () => {
    expect(callFailureMessage(NotFoundError.make({ message: 'Composition not found' }))).toBe('Composition not found');
  });
});
