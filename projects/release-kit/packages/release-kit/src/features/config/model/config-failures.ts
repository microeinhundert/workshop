import { ConfigInvalid, ConfigLoosened, ConfigNotFound, ConfigUnloadable, withFixLine } from '@microeinhundert/kit-foundation';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * The release configuration cannot be used, for kit-foundation's reason (`ConfigNotFound`, `ConfigUnloadable`,
 * `ConfigInvalid` or `ConfigLoosened`), which carries the message, the fix and the files involved.
 */
export class ReleaseConfigBroken extends Schema.TaggedError<
  ReleaseConfigBroken,
  {
    readonly brand: unique symbol;
  }
>()('ReleaseConfigBroken', {
  reason: Schema.Union([ConfigInvalid, ConfigLoosened, ConfigNotFound, ConfigUnloadable]),
}) {
  /**
   * What the command line prints for this failure: what is wrong, then its `Fix:` line.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this.reason);
  }
}
