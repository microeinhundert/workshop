import { assert, describe, it } from '@effect/vitest';
import { Duration, Effect, Fiber, Function, MutableHashMap, Option } from 'effect';
import { TestClock } from 'effect/testing';

import type { ResponseSchema } from '#src/shared/client/mcp-apps/mcp-apps-messages.ts';
import { awaitCall, type PendingCalls, settleCall } from '#src/shared/client/mcp-apps/mcp-apps-tool-calls.ts';

/**
 * The host's answer to the call under the id 1: a tool result that says the Studio saved.
 */
const SAVED_ANSWER: typeof ResponseSchema.Type = {
  id: 1,
  jsonrpc: '2.0',
  result: {
    structuredContent: {
      status: 'saved',
    },
  },
};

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
  it.effect('keeps waiting on a call the host has not answered after an hour, and answers with its result then', () => {
    return Effect.gen(function* () {
      const { call, pending } = yield* waitingCall;

      yield* TestClock.adjust(Duration.hours(1));
      const unsettled = call.pollUnsafe();

      yield* settleCall(pending, SAVED_ANSWER);
      const result = yield* Fiber.join(call);

      assert.deepStrictEqual(
        [Option.isNone(Option.fromUndefinedOr(unsettled)), result.structuredContent, MutableHashMap.size(pending)],
        [
          true,
          {
            status: 'saved',
          },
          0,
        ],
      );
    });
  });

  it.effect('forgets a call whose wait was given up, so the answer the host sends afterwards settles nothing', () => {
    return Effect.gen(function* () {
      const { call, pending } = yield* waitingCall;

      yield* Fiber.interrupt(call);
      const waiting = MutableHashMap.size(pending);
      yield* settleCall(pending, SAVED_ANSWER);

      assert.deepStrictEqual([waiting, MutableHashMap.size(pending)], [0, 0]);
    });
  });
});
