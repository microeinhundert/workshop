import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { withFixLine } from '@microeinhundert/kit-foundation';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * Changesets could not read, plan or apply a Project's changesets, or a versioned workspace's `version` script failed.
 * The command line prints its message and fix.
 */
export class ChangesetsFailed extends Schema.TaggedError<
  ChangesetsFailed,
  {
    readonly brand: unique symbol;
  }
>()('ChangesetsFailed', {
  cause: ServerOnlyCause,
  fix: Schema.NonEmptyString,
  message: Schema.NonEmptyString,
}) {
  /**
   * What the command line prints for the failure: its message, then its fix.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this);
  }
}
