import { Schema } from 'effect';

/**
 * A run named the artifact suite before the Worker it loads was built; `message` says how to build and run it.
 */
export class ArtifactSuiteUnbuilt extends Schema.TaggedError<
  ArtifactSuiteUnbuilt,
  {
    readonly brand: unique symbol;
  }
>()('ArtifactSuiteUnbuilt', {
  message: Schema.String,
}) {}
