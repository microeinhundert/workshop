import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * A film was not written: its writer could not run, did not finish, or met a frame it could not take.
 */
export class FilmUnwritten extends Schema.TaggedError<
  FilmUnwritten,
  {
    readonly brand: unique symbol;
  }
>()('FilmUnwritten', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the film and the writer's reason.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
