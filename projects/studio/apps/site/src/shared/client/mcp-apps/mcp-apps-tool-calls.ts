import { Array, Deferred, Duration, Effect, Function, MutableHashMap, Option, Schema, Struct } from 'effect';

import { HostRequestFailed } from '#src/shared/client/mcp-apps/mcp-apps-failures.ts';
import { CallToolResultSchema, ErrorResponseSchema, type ResponseSchema, type ToolResultSchema } from '#src/shared/client/mcp-apps/mcp-apps-messages.ts';

/**
 * The result of a tool the widget called.
 */
type ToolResult = typeof ToolResultSchema.Type;

/**
 * The tool calls the widget waits on, each by the id of its `tools/call` request, until the host answers it.
 */
export type PendingCalls = MutableHashMap.MutableHashMap<number, Deferred.Deferred<ToolResult, HostRequestFailed>>;

/**
 * What the user is told when the host answers a tool call with something that is not a tool's result.
 */
const UNREADABLE_RESULT = 'The Studio could not read the answer to this request. Try again.';

/**
 * What the user is told when a tool failed without saying why.
 */
const UNEXPLAINED_FAILURE = 'The Studio could not finish this request. Try again.';

/**
 * How long the widget waits on the host's answer to a tool call: three times the longest wait a Studio tool takes by
 * design (the 20 seconds of a poll), so only a host that lost the call runs it out.
 */
export const TOOL_CALL_TIMEOUT = Duration.seconds(60);

/**
 * What the user is told when the host did not answer a tool call in time.
 */
const UNANSWERED_CALL = 'ChatGPT did not answer this request in time. Try again.';

/**
 * Decodes the result of a host's answer as a tool's result.
 */
const decodeCallToolResult = Schema.decodeUnknownOption(CallToolResultSchema);

/**
 * Decodes a content block of a tool's result as text.
 */
const decodeTextBlock = Schema.decodeUnknownOption(
  Schema.Struct({
    text: Schema.String,
    type: Schema.Literal('text'),
  }),
);

/**
 * Whether the host's answer is the error a request failed with.
 */
const isErrorResponse = Schema.is(ErrorResponseSchema);

/**
 * A failed tool call, with the reason the user is shown.
 */
const callFailed = (message: string) => {
  return Effect.fail(
    HostRequestFailed.make({
      message,
    }),
  );
};

/**
 * Why a tool failed: the first text of its result, which the Studio's tools write for the user.
 */
const failureText = ({ content = [] }: ToolResult) => {
  const text = Array.findFirst(content, (block) => {
    return Option.map(decodeTextBlock(block), Struct.get('text'));
  });

  return Option.getOrElse(text, Function.constant(UNEXPLAINED_FAILURE));
};

/**
 * What a tool call comes to once the host answered it: the tool's result, or a failure with the host's error, the
 * tool's own reason or, for an answer that is no tool result, a plain one.
 */
const outcomeOf = (response: typeof ResponseSchema.Type): Effect.Effect<ToolResult, HostRequestFailed> => {
  if (isErrorResponse(response)) {
    return Effect.fail(
      HostRequestFailed.make({
        message: response.error.message,
        retryable: true,
      }),
    );
  }

  return Option.match(decodeCallToolResult(response.result), {
    onNone: () => {
      return callFailed(UNREADABLE_RESULT);
    },
    onSome: (result) => {
      if (result.isError === true) {
        return callFailed(failureText(result));
      }

      return Effect.succeed(result);
    },
  });
};

/**
 * Settles the tool call the host's answer names, if the widget waits on one; an answer to any other request (or to
 * none) settles nothing.
 */
export const settleCall = (pending: PendingCalls, response: typeof ResponseSchema.Type) => {
  return Option.match(MutableHashMap.get(pending, response.id), {
    onNone: Function.constant(Effect.void),
    onSome: (call) => {
      return Deferred.completeWith(call, outcomeOf(response));
    },
  });
};

/**
 * Fails a tool call the host did not answer in time as a failure of the host itself, which the same call may not meet
 * again.
 */
const callUnanswered = () => {
  return Effect.fail(
    HostRequestFailed.make({
      message: UNANSWERED_CALL,
      retryable: true,
    }),
  );
};

/**
 * Waits on the host's answer to the tool call under the given id, which `post` sends once the widget waits: the
 * answer is the call's outcome, a host that does not answer within {@link TOOL_CALL_TIMEOUT} fails the call
 * ({@link callUnanswered}), and the call is forgotten once it settles, times out or the wait is interrupted.
 */
export const awaitCall = Effect.fnUntraced(
  function* (pending: PendingCalls, id: number, post: () => void) {
    const call = yield* Deferred.make<ToolResult, HostRequestFailed>();
    MutableHashMap.set(pending, id, call);
    post();

    return yield* Deferred.await(call);
  },
  Effect.timeoutOrElse({
    duration: TOOL_CALL_TIMEOUT,
    orElse: callUnanswered,
  }),
  (effect, pending, id) => {
    return Effect.ensuring(
      effect,
      Effect.sync(() => {
        MutableHashMap.remove(pending, id);
      }),
    );
  },
);
