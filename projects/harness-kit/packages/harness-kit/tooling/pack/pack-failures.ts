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
