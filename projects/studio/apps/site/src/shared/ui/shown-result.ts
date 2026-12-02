import { Placeholder, type Shown } from '@microeinhundert/studio-ui/shared/ui/placeholder/placeholder.ts';
import { Result } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { causeFailureMessage, type StreamFailure } from '#src/shared/model/call-failure.ts';

/**
 * What a view shows for a query's result: the value it holds, kept while a refetch waits or after a refetch fails,
 * and the stand-in while it has none, or the message of the failure when the query failed before it held a value.
 */
export const requireShownResult = <Value>(result: AsyncResult.AsyncResult<Value, StreamFailure>, standIn: Shown<Value>): Result.Result<Shown<Value>, string> => {
  const shown = Placeholder.of(result, standIn);

  if (AsyncResult.isFailure(result) && Placeholder.isPlaceholder(shown)) {
    return result.cause.pipe(causeFailureMessage, Result.fail);
  }

  return Result.succeed(shown);
};
