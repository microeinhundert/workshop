import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * The Launcher was not found in the folder the command line
 * runs in: another program lies there, none, or none that can be read.
 */
export class LauncherProjectMissing extends Schema.TaggedError<
  LauncherProjectMissing,
  {
    readonly brand: unique symbol;
  }
>()('LauncherProjectMissing', {
  cause: ServerOnlyCause,
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the folder and the fix.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
