import { Cause, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import type { CallFailure } from '#src/shared/model/call-failure.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';

/**
 * The failure the refetch of the examples ends with.
 */
const REFETCH_FAILURE: CallFailure = NotFoundError.make({
  message: 'The listing could not load.',
});

/**
 * A query's result after a refetch failed: the failure, with the value the query held before it.
 */
export const failedRefetchOf = <Value>(value: Value): AsyncResult.AsyncResult<Value, CallFailure> => {
  return AsyncResult.failure(Cause.fail(REFETCH_FAILURE), {
    previousSuccess: Option.some(AsyncResult.success(value)),
  });
};

/**
 * A query's result that failed before it held a value.
 */
export const failedFirstLoad = <Value>(): AsyncResult.AsyncResult<Value, CallFailure> => {
  return AsyncResult.failure(Cause.fail(REFETCH_FAILURE));
};
