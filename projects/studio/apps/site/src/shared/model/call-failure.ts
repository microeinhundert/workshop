import { Cause, Effect, Function, Option, Predicate, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { RpcClientError } from 'effect/rpc';

import type { PageNotice } from '#src/shared/model/page-notice.ts';
import { StudioFailureSchema } from '#src/shared/model/studio-failures.ts';

/**
 * Every failure a Studio call can end with: a Studio failure the Worker answered, or a failed request.
 */
export const CallFailureSchema = Schema.Union([StudioFailureSchema, RpcClientError.RpcClientError]);

/**
 * A failure a Studio call ended with.
 */
export type CallFailure = typeof CallFailureSchema.Type;

/**
 * A failure a streamed Studio call ended with, including a stream that ended before its first value.
 */
export type StreamFailure = CallFailure | Cause.NoSuchElementError;

/**
 * The message a page shows when a call failed: the Studio failure's own message, or a hint to check the connection
 * when the request itself failed.
 */
export const callFailureMessage = (failure: StreamFailure) => {
  if (Predicate.isTagged(failure, 'RpcClientError')) {
    return 'Could not update Studio. Check your connection and try again.';
  }

  return failure.message;
};

/**
 * Options of {@link settleCall}: the message a failed call ends with, given the message a page shows for its failure,
 * and the message a successful call ends with, given its value.
 */
export interface SettleCallOptions<Value, Failed, Succeeded> {
  readonly onFailure: (message: string) => Failed;
  readonly onSuccess: (value: Value) => Succeeded;
}

/**
 * Settles a Studio call into the message its command answers with, as `Effect.match` does: a failure becomes the
 * failure message with the message a page shows for it ({@link callFailureMessage}), and a success the success message.
 */
export const settleCall = <Value, Failed, Succeeded>(options: SettleCallOptions<Value, Failed, Succeeded>) => {
  return Effect.match({
    onFailure: (failure: StreamFailure) => {
      return options.onFailure(callFailureMessage(failure));
    },
    onSuccess: options.onSuccess,
  });
};

/**
 * The message a page shows when a call failed without a Studio failure, as when it was interrupted or hit a defect.
 */
const UNEXPECTED_FAILURE_MESSAGE = 'Studio ran into an unexpected problem. Reload the page to try again.';

/**
 * The message a page shows for the cause a call ended with: the message of its Studio failure or failed request,
 * or the unexpected-failure message when the call was interrupted or hit a defect.
 */
export const causeFailureMessage = (cause: Cause.Cause<StreamFailure>) => {
  return Option.match(Cause.findErrorOption(cause), {
    onNone: Function.constant(UNEXPECTED_FAILURE_MESSAGE),
    onSome: callFailureMessage,
  });
};

/**
 * The message a page shows while its query has no result yet.
 */
export const LOADING_MESSAGE = 'Loading…';

/**
 * The notice a page shows about its query's result: why the query failed, also while an earlier result is still
 * shown; that it is loading while nothing is known yet; nothing once its result is shown without trouble.
 */
export const queryNotice = <Value>(result: AsyncResult.AsyncResult<Value, StreamFailure>): Option.Option<PageNotice> => {
  if (AsyncResult.isFailure(result)) {
    return Option.some({
      failed: true,
      message: causeFailureMessage(result.cause),
    });
  }

  if (result.pipe(AsyncResult.value, Option.isNone)) {
    return Option.some({
      failed: false,
      message: LOADING_MESSAGE,
    });
  }

  return Option.none();
};
