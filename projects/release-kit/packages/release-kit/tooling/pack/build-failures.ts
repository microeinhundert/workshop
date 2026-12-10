import { withMessageReport } from '@microeinhundert/kit-foundation';
import { Schema } from 'effect';

/**
 * The build of a package that a step needs (`dist/`) could not run or exited with an error. Its message names the
 * package and what the build wrote.
 */
export class BuildFailed extends Schema.TaggedError<
  BuildFailed,
  {
    readonly brand: unique symbol;
  }
>()('BuildFailed', {
  message: Schema.String,
}) {}

/**
 * Runs a step with the failure that ends it written to standard error: a failed build as its message alone, which holds
 * the output of the build; any other cause as Effect prints one.
 */
export const withBuildFailureReport = withMessageReport(Schema.is(BuildFailed));
