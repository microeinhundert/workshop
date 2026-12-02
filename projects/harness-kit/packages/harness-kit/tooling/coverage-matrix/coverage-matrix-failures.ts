import { Schema } from 'effect';

/**
 * The coverage matrix leaves an inventory entry or edge case unproven, or is planned on an issue that has closed.
 */
export class CoverageMatrixIncomplete extends Schema.TaggedError<
  CoverageMatrixIncomplete,
  {
    readonly brand: unique symbol;
  }
>()('CoverageMatrixIncomplete', {
  message: Schema.String,
}) {}

/**
 * The state of an issue could not be read: GitHub's CLI is missing, not signed in, offline, or answered something else.
 * `cause` holds what failed; the failure never leaves the process that checks the matrix.
 */
export class IssueStateUnreadable extends Schema.TaggedError<
  IssueStateUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('IssueStateUnreadable', {
  cause: Schema.Defect(),
  message: Schema.String,
}) {}
