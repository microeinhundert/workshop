import { Schema } from 'effect';

/**
 * A session state file or folder the kit will not read or write through: a symbolic link, an entry owned by another
 * user, or a folder that is a file. Its message names the path and the step that clears it.
 */
export class StateEntryRefused extends Schema.TaggedError<
  StateEntryRefused,
  {
    readonly brand: unique symbol;
  }
>()('StateEntryRefused', {
  message: Schema.String,
  path: Schema.String,
}) {}
