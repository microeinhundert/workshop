import { assert, describe, it } from '@effect/vitest';
import { Cause, Effect, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { callFailureMessage, queryNotice } from '#src/shared/model/call-failure.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';
import { rpcClients } from '#tests/helpers/rpc-client.ts';

/**
 * The Studio failure a group query ends with.
 */
const GROUP_MISSING = NotFoundError.make({ message: 'Group not found' });

/**
 * The notice of a query that failed because the group is missing.
 */
const GROUP_MISSING_NOTICE = Option.some({ failed: true, message: 'Group not found' });

/**
 * A Worker that answers every request with a private server diagnostic instead of an RPC response.
 */
const failingWorker = () => {
  return Promise.resolve(new Response('<html>private diagnostic</html>', { status: 502 }));
};

describe('Call failure', () => {
  it.effect('shows a failed request as a connection hint without private response diagnostics', () => {
    return Effect.gen(function* () {
      const client = yield* rpcClients(failingWorker)();

      const failure = yield* Effect.flip(client.ListGenerations({}));

      assert.strictEqual(callFailureMessage(failure), 'Could not update Studio. Check your connection and try again.');
    });
  });

  it('shows a Studio failure with its own message', () => {
    const failure = NotFoundError.make({ message: 'Composition not found' });

    assert.strictEqual(callFailureMessage(failure), 'Composition not found');
  });

  it.each([
    { name: 'a loading query', notice: Option.some({ failed: false, message: 'Loading…' }), result: AsyncResult.initial(true) },
    { name: 'a loaded query', notice: Option.none(), result: AsyncResult.success('page') },
    { name: 'a failed query', notice: GROUP_MISSING_NOTICE, result: AsyncResult.fail(GROUP_MISSING) },
    {
      name: 'a failed refresh of a loaded query',
      notice: GROUP_MISSING_NOTICE,
      result: AsyncResult.fail(GROUP_MISSING, { previousSuccess: Option.some(AsyncResult.success('page')) }),
    },
    {
      name: 'a query that ended without a Studio failure',
      notice: Option.some({ failed: true, message: 'Studio ran into an unexpected problem. Reload the page to try again.' }),
      result: AsyncResult.failure(Cause.interrupt()),
    },
  ])('tells the page about $name', ({ notice, result }) => {
    assert.deepStrictEqual(queryNotice(result), notice);
  });
});
