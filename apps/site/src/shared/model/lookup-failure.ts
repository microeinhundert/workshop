import { Cause, Option, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import type { StreamFailure } from '#src/shared/model/call-failure.ts';
import { StudioFailureSchema } from '#src/shared/model/studio-failures.ts';

/**
 * The tag of the Studio failure a page's lookup of the record its address names ended with, or none when it failed
 * without one, as when its request failed or it hit a defect.
 */
export const LookupFailureSchema = Schema.UndefinedOr(Schema.Literals(StudioFailureSchema.discriminants));

/**
 * The tag of the Studio failure a cause ends with, or none for a failed request, an interruption or a defect.
 */
const studioFailureTag = (cause: Cause.Cause<StreamFailure>): typeof LookupFailureSchema.Type => {
  return Option.getOrUndefined(
    Cause.findErrorOption(cause).pipe(
      Option.filter(Schema.is(StudioFailureSchema)),
      Option.map((failure) => {
        return failure._tag;
      }),
    ),
  );
};

/**
 * The failure of a page's lookup of the record its address names, while the query failed before it held the record;
 * none while it waits for its first result or holds the record, even when a refetch of it failed.
 */
export const lookupFailure = <Value>(result: AsyncResult.AsyncResult<Value, StreamFailure>): Option.Option<typeof LookupFailureSchema.Type> => {
  if (!AsyncResult.isFailure(result) || Option.isSome(AsyncResult.value(result))) {
    return Option.none();
  }

  return Option.some(studioFailureTag(result.cause));
};
