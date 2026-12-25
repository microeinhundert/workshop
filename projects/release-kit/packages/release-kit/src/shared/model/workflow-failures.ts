import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { withFixLine } from '@microeinhundert/kit-foundation';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * The command line runs under a workflow file other than the one its release ships (`workflow/release-kit.yml` of the
 * package), or one it cannot read: the repository's copy and its `@microeinhundert/release-kit` dependency are of
 * different releases, so the jobs and the command they run may disagree.
 */
export class WorkflowSkew extends Schema.TaggedError<
  WorkflowSkew,
  {
    readonly brand: unique symbol;
  }
>()('WorkflowSkew', {
  fix: Schema.NonEmptyString,
  message: Schema.NonEmptyString,
}) {
  /**
   * What the command line prints for this failure: what is wrong, then its `Fix:` line.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this);
  }
}

/**
 * The workflow file the installed release-kit ships (`workflow/release-kit.yml` of the package) cannot be read: the
 * install is incomplete.
 */
export class ShippedWorkflowUnreadable extends Schema.TaggedError<
  ShippedWorkflowUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('ShippedWorkflowUnreadable', {
  cause: ServerOnlyCause,
  fix: Schema.NonEmptyString,
  message: Schema.NonEmptyString,
}) {
  /**
   * What the command line prints for this failure: what is wrong, then its `Fix:` line.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this);
  }
}

/**
 * The repository's copy of the reusable workflow (`.github/workflows/release-kit.yml`) cannot be read or written: the
 * file or its folder is not what the command can read or write.
 */
export class WorkflowCopyFailed extends Schema.TaggedError<
  WorkflowCopyFailed,
  {
    readonly brand: unique symbol;
  }
>()('WorkflowCopyFailed', {
  cause: ServerOnlyCause,
  fix: Schema.NonEmptyString,
  message: Schema.NonEmptyString,
}) {
  /**
   * What the command line prints for this failure: what is wrong, then its `Fix:` line.
   */
  override get [CliError.userMessage]() {
    return withFixLine(this);
  }
}
