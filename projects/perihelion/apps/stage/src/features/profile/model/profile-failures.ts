import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A CSV profile could not be read for the GPU's passes: no file that can be read, one the engine never closed, or one
 * recorded without the GPU's times.
 */
export class ProfileUnreadable extends Schema.TaggedError<
  ProfileUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('ProfileUnreadable', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the file, why and what to do.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A CSV profile holds the GPU's passes for fewer frames than its reader asked for.
 */
export class ProfileTooShort extends Schema.TaggedError<
  ProfileTooShort,
  {
    readonly brand: unique symbol;
  }
>()('ProfileTooShort', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the file and both counts.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
