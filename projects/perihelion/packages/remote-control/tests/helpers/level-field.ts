import { Array, Option, pipe, Result, Schema } from 'effect';

import { type StageFieldFailure, StageFieldUnread } from '#src/shared/model/reference/stage-field-failures.ts';
import { requireStageFields } from '#src/shared/model/reference/stage-fields.ts';

/**
 * What the reader makes of the one field, `level`, of a struct the wire writes by the same schema.
 */
export const requireLevel = (schema: Schema.Codec<unknown, unknown>) => {
  const fields = requireStageFields({
    client: Schema.Struct({
      level: schema,
    }),
    wire: Schema.Struct({
      Level: schema,
    }),
  });

  return Result.map(
    fields,
    Array.map(({ value }) => {
      return value;
    }),
  );
};

/**
 * The message of a read that failed with `StageFieldUnread`, none for one that did not.
 */
export const unreadMessage = <Value>(read: Result.Result<Value, StageFieldFailure>) => {
  return pipe(
    read,
    Result.getFailure,
    Option.filter(Schema.is(StageFieldUnread)),
    Option.map(({ message }) => {
      return message;
    }),
    Option.getOrUndefined,
  );
};
