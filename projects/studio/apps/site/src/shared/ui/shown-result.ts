import { Placeholder, type Shown } from '@microeinhundert/studio-ui';
import type { Data } from 'effect';
import { Result } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { causeFailureMessage, type StreamFailure } from '#src/shared/model/call-failure.ts';

/**
 * The props of a page's content for a query's result ({@link requireShownResult}): the failure's copy when the query
 * failed before it held a value, and otherwise the value, or its stand-in while it loads, with whether it is fetched
 * again and what else the content is told (`Extra`).
 */
export type ShownContentProps<Value, Extra extends Readonly<Record<string, unknown>> = Record<never, never>> = Data.TaggedEnum<{
  readonly Failed: {
    readonly message: string;
  };
  readonly Shown: Extra & {
    readonly isWaiting: boolean;
    readonly shown: Shown<Value>;
  };
}>;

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
