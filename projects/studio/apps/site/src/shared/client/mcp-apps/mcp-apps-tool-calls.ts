import { Array, Deferred, Effect, Function, MutableHashMap, Option, Schema, Struct } from 'effect';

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
 * Waits on the host's answer to the tool call under the given id, which `post` sends once the widget waits: the
 * answer is the call's outcome, and the call is forgotten once it settles or the wait is interrupted, so an answer
 * the host sends after that settles nothing ({@link settleCall}). The wait has no bound of its own: the host carries
 * out a tool that writes whether the widget waits or not, so giving up on it would report a write as failed that may
 * still happen; a caller that only reads bounds its own wait (`POLL_TIMEOUT`).
 */
export const awaitCall = Effect.fnUntraced(
  function* (pending: PendingCalls, id: number, post: () => void) {
    const call = yield* Deferred.make<ToolResult, HostRequestFailed>();
    MutableHashMap.set(pending, id, call);
    post();

    return yield* Deferred.await(call);
  },
  (effect, pending, id) => {
    return Effect.ensuring(
      effect,
      Effect.sync(() => {
        MutableHashMap.remove(pending, id);
      }),
    );
  },
);
