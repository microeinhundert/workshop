import { withMessageReport } from '@microeinhundert/kit-foundation';
import { Schema } from 'effect';

/**
 * A workspace package the build bundles into the kit is not among the repository's workspaces, so the hashes of what
 * the bundle was built from would leave its sources out. Its message names the package.
 */
export class BundledWorkspaceMissing extends Schema.TaggedError<
  BundledWorkspaceMissing,
  {
    readonly brand: unique symbol;
  }
>()('BundledWorkspaceMissing', {
  message: Schema.String,
}) {}

/**
 * A step of the build failed: `vp pack` exited with an error, or could not run. Its message names the step and what it
 * printed.
 */
export class PackFailed extends Schema.TaggedError<
  PackFailed,
  {
    readonly brand: unique symbol;
  }
>()('PackFailed', {
  message: Schema.String,
}) {}

/**
 * Runs a build step with the failure that ends it written to standard error: a failed step as its message alone, since
 * the message names what `vp pack` or a parent build already printed (twice, where the build runs another build and
 * quotes its output); any other cause as Effect prints one.
 */
export const withBuildFailureReport = withMessageReport(Schema.is(PackFailed));
