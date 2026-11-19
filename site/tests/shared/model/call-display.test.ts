import { describe, it } from '@effect/vitest';
import { strictEqual } from '@effect/vitest/utils';
import { Cause, Effect, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { expect } from 'vite-plus/test';

import { rpcClients } from '#tests/helpers/rpc-client.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';
import { responseText } from '#tests/helpers/worker-requests.ts';
import { callFailureMessage, queryNotice } from '@/shared/model/call-display';
import { NotFoundError } from '@/shared/model/errors';

/**
 * A Worker that answers every request with a private server diagnostic instead of an RPC response.
 */
const failingWorker = () => {
  return Promise.resolve(new Response('<html>private diagnostic</html>', { status: 502 }));
};

describe('Browser data calls', () => {
  it.effect('keeps the upstream failure status on a server-rendered connection error', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      fixture.fetch.mockResolvedValue(new Response(null, { status: 503 }));
      const response = yield* fixture.request('/actions/connection', { body: new URLSearchParams({ key: 'mock-valid-key' }) });
      expect(response.status).toBe(502);
    });
  });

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

  it.each([
    ['a loading query', AsyncResult.initial(true), Option.some({ failed: false, message: 'Loading…' })],
    ['a loaded query', AsyncResult.success('page'), Option.none()],
    ['a failed query', AsyncResult.fail(NotFoundError.make({ message: 'Group not found' })), Option.some({ failed: true, message: 'Group not found' })],
    [
      'a failed refresh of a loaded query',
      AsyncResult.fail(NotFoundError.make({ message: 'Group not found' }), { previousSuccess: Option.some(AsyncResult.success('page')) }),
      Option.some({ failed: true, message: 'Group not found' }),
    ],
    ['a query that ended without a Studio failure', AsyncResult.failure(Cause.interrupt()), Option.some({ failed: true, message: 'Studio ran into an unexpected problem. Reload the page to try again.' })],
  ])('tells the page about %s', (_case, result, notice) => {
    expect(queryNotice(result)).toStrictEqual(notice);
  });
});
