import { Schema } from 'effect';

/**
 * The package the suites import is not built: the message names the missing entry and the command that builds it.
 */
export class WorkspaceChecksNotBuilt extends Schema.TaggedError<
  WorkspaceChecksNotBuilt,
  {
    readonly brand: unique symbol;
  }
>()('WorkspaceChecksNotBuilt', {
  message: Schema.String,
}) {}
