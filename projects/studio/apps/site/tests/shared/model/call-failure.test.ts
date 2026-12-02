import { assert, describe, it } from '@effect/vitest';
import { Cause, Effect, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { RpcClientError } from 'effect/rpc';

import { callFailureMessage, queryNotice, settleCall } from '#src/shared/model/call-failure.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';

/**
 * The Studio failure a group query ends with.
 */
const GROUP_MISSING = NotFoundError.make({
  message: 'Group not found',
});

/**
 * The notice of a query that failed because the group is missing.
 */
const GROUP_MISSING_NOTICE = Option.some({
  failed: true,
  message: 'Group not found',
});

/**
 * How a call settles in these tests: the failure's message, or the value it answered with.
 */
const settled = settleCall({
  onFailure: (message) => {
    return `failed: ${message}`;
  },
  onSuccess: (value: string) => {
    return `succeeded: ${value}`;
  },
});

/**
 * A call the client could not complete, carrying a private server diagnostic as its cause.
 */
const UNREACHABLE = RpcClientError.RpcClientError.make({
  reason: RpcClientError.RpcClientDefect.make({
    cause: new Error('<html>private diagnostic</html>'),
    message: 'Unexpected response',
  }),
});

describe('Call failure', () => {
  it('shows a failed request as a connection hint without private response diagnostics', () => {
    assert.strictEqual(callFailureMessage(UNREACHABLE), 'Could not update Studio. Check your connection and try again.');
  });

  it('shows a Studio failure with its own message', () => {
    const failure = NotFoundError.make({
      message: 'Composition not found',
    });

    assert.strictEqual(callFailureMessage(failure), 'Composition not found');
  });

  it.effect('settles a failed call with the message the page shows for its failure', () => {
    return Effect.gen(function* () {
      const unreachable = yield* Effect.fail(UNREACHABLE).pipe(settled);
      const missing = yield* Effect.fail(GROUP_MISSING).pipe(settled);

      assert.deepStrictEqual([unreachable, missing], ['failed: Could not update Studio. Check your connection and try again.', 'failed: Group not found']);
    });
  });

  it.effect('settles a successful call with its value', () => {
    return Effect.gen(function* () {
      const settledValue = yield* Effect.succeed('saved').pipe(settled);

      assert.strictEqual(settledValue, 'succeeded: saved');
    });
  });

  it.each([
    {
      name: 'a loading query',
      notice: Option.some({
        failed: false,
        message: 'Loading…',
      }),
      result: AsyncResult.initial(true),
    },
    {
      name: 'a loaded query',
      notice: Option.none(),
      result: AsyncResult.success('page'),
    },
    {
      name: 'a failed query',
      notice: GROUP_MISSING_NOTICE,
      result: AsyncResult.fail(GROUP_MISSING),
    },
    {
      name: 'a failed refresh of a loaded query',
      notice: GROUP_MISSING_NOTICE,
      result: AsyncResult.fail(GROUP_MISSING, {
        previousSuccess: Option.some(AsyncResult.success('page')),
      }),
    },
    {
      name: 'a query that ended without a Studio failure',
      notice: Option.some({
        failed: true,
        message: 'Studio ran into an unexpected problem. Reload the page to try again.',
      }),
      result: AsyncResult.failure(Cause.interrupt()),
    },
  ])('tells the page about $name', ({ notice, result }) => {
    assert.deepStrictEqual(queryNotice(result), notice);
  });
});
