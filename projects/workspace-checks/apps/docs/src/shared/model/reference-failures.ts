import { Schema } from 'effect';

/**
 * workspace-checks' tooling could not print the reference the reference pages and the docs' name checks read: its
 * command ended with another exit code than 0, which the message names with what it wrote on standard error.
 */
export class WorkspaceChecksReferenceUnreadable extends Schema.TaggedError<
  WorkspaceChecksReferenceUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('WorkspaceChecksReferenceUnreadable', {
  message: Schema.String,
}) {}
