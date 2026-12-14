import { assert, describe, it } from '@effect/vitest';
import { Effect, Fiber, Function, MutableHashMap } from 'effect';
import { TestClock } from 'effect/testing';

import { HostRequestFailed } from '#src/shared/client/mcp-apps/mcp-apps-failures.ts';
import { awaitCall, type PendingCalls, settleCall, TOOL_CALL_TIMEOUT } from '#src/shared/client/mcp-apps/mcp-apps-tool-calls.ts';

/**
 * A call the widget waits on under the id 1, on a host that the test answers or leaves silent: the calls pending and
 * the fiber of the wait.
 */
const waitingCall = Effect.gen(function* () {
  const pending: PendingCalls = MutableHashMap.empty();
  const call = yield* awaitCall(pending, 1, Function.constVoid).pipe(Effect.forkScoped);
  yield* Effect.yieldNow;

  return {
    call,
    pending,
  };
});

describe('MCP Apps tool calls', () => {
  it.effect('fails a call the host never answers as a failure of the host, and forgets it', () => {
    return Effect.gen(function* () {
      const { call, pending } = yield* waitingCall;

      yield* TestClock.adjust(TOOL_CALL_TIMEOUT);
      const failure = yield* Fiber.join(call).pipe(Effect.flip);

      assert.deepStrictEqual(
        [failure, MutableHashMap.size(pending)],
        [
          HostRequestFailed.make({
            message: 'ChatGPT did not answer this request in time. Try again.',
            retryable: true,
          }),
          0,
        ],
      );
    });
  });

  it.effect('answers with the result the host sends before the wait runs out', () => {
    return Effect.gen(function* () {
      const { call, pending } = yield* waitingCall;

      yield* settleCall(pending, {
        id: 1,
        jsonrpc: '2.0',
        result: {
          structuredContent: {
            status: 'saved',
          },
        },
      });
      yield* TestClock.adjust(TOOL_CALL_TIMEOUT);
      const result = yield* Fiber.join(call);

      assert.deepStrictEqual(result.structuredContent, {
        status: 'saved',
      });
    });
  });
});
