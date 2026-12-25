import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

/**
 * A field of the client's schema has no field of its name on the wire, so its reference could not tell a request how to
 * write it: a wire schema that renames a field otherwise than the stage's C++ names one.
 */
export class StageFieldUnnamed extends Schema.TaggedError<
  StageFieldUnnamed,
  {
    readonly brand: unique symbol;
  }
>()('StageFieldUnnamed', {
  message: Schema.String,
}) {}

/**
 * A field's schema says something its reference does not tell, or nothing of what the field takes: the message names
 * the field and what the reader met. A reference that passed it over would print a range as open that is not.
 */
export class StageFieldUnread extends Schema.TaggedError<
  StageFieldUnread,
  {
    readonly brand: unique symbol;
  }
>()('StageFieldUnread', {
  cause: ServerOnlyCause,
  message: Schema.String,
}) {}

/**
 * Why the fields of a command or an answer cannot be told.
 */
export type StageFieldFailure = StageFieldUnnamed | StageFieldUnread;
