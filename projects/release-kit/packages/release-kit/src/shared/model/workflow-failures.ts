import { withFixLine } from '@microeinhundert/kit-foundation';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * The command line runs under a reusable workflow of another release-kit version than its own: the thin workflow's
 * `uses:` ref and the repository's `@microeinhundert/release-kit` dependency name different releases, so the jobs and
 * the command they run may disagree.
 */
export class WorkflowVersionSkew extends Schema.TaggedError<
  WorkflowVersionSkew,
  {
    readonly brand: unique symbol;
  }
>()('WorkflowVersionSkew', {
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
