import { withMessageReport } from '@microeinhundert/kit-foundation';
import { Schema } from 'effect';

/**
 * A workspace package the build bundles is not among the repository's workspaces, so the hashes of what the bundle was
 * built from would leave its sources out. Its message names the package.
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
 * The build that the `pretest` step started to replace a stale bundle failed, or could not run. Its message names what
 * the build printed.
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
 * Runs a build step with the failure that ends it written to standard error: a failed build as its message alone,
 * since the message quotes what the build printed; any other cause as Effect prints one.
 */
export const withBuildFailureReport = withMessageReport(Schema.is(PackFailed));
