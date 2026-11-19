import { type Cause, Function, Option, Predicate, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { RpcClientError } from 'effect/rpc';

import { StudioFailureSchema } from '@/shared/model/errors';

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
 * The message a page shows when its query failed without a Studio failure, as when the call was interrupted.
 */
const UNEXPECTED_FAILURE_MESSAGE = 'Studio could not load this page. Reload it to try again.';

/**
 * The message a page shows while its query has no result yet.
 */
const LOADING_MESSAGE = 'Loading…';

/**
 * What a page says about its query: why it failed, or that it is still loading, with whether it reports a failure.
 */
export interface QueryNotice {
  readonly failed: boolean;
  readonly message: string;
}

/**
 * The notice a page shows about its query's result: why the query failed, also while an earlier result is still
 * shown; that it is loading while nothing is known yet; nothing once its result is shown without trouble.
 */
export const queryNotice = <Value>(result: AsyncResult.AsyncResult<Value, StreamFailure>): Option.Option<QueryNotice> => {
  if (AsyncResult.isFailure(result)) {
    const message = Option.match(AsyncResult.error(result), { onNone: Function.constant(UNEXPECTED_FAILURE_MESSAGE), onSome: callFailureMessage });

    return Option.some({ failed: true, message });
  }

  if (Option.isNone(AsyncResult.value(result))) {
    return Option.some({ failed: false, message: LOADING_MESSAGE });
  }

  return Option.none();
};
