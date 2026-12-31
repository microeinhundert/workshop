import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * The page is not ready to be uploaded. The message says why, and what to do.
 */
export class UploadRefused extends Schema.TaggedError<
  UploadRefused,
  {
    readonly brand: unique symbol;
  }
>()('UploadRefused', {
  cause: Schema.optionalKey(ServerOnlyCause),
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
