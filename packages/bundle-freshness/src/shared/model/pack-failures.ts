import { withMessageReport } from '@microeinhundert/kit-foundation';
import { Predicate, Schema } from 'effect';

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
 * Runs a build step with the failure that ends it written to standard error: a failed step, or a bundled workspace
 * that is missing, as its message alone, since the message names what `vp pack` or a parent build already printed
 * (twice, where the build runs another build and quotes its output) or carries its own fix; any other cause as Effect
 * prints one. Every entry point of a build (the build itself, the write of the hashes, the build of the `pretest`
 * step) reports through it.
 */
export const withBuildFailureReport = withMessageReport(Predicate.or(Schema.is(PackFailed), Schema.is(BundledWorkspaceMissing)));
