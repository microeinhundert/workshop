import { Schema } from 'effect';

/**
 * What a module loads could not be told, so the files Node reads from an entry on are unknown: the message names the
 * module and what in it was not followed.
 */
export class ImportNotFollowed extends Schema.TaggedError<
  ImportNotFollowed,
  {
    readonly brand: unique symbol;
  }
>()('ImportNotFollowed', {
  message: Schema.String,
}) {}
