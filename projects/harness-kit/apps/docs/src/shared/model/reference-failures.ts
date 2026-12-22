import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

/**
 * harness-kit's build has not written `reference.json`, which the reference pages and the docs' name checks read; its
 * message names the file and the build that writes it.
 */
export class HarnessKitReferenceMissing extends Schema.TaggedError<
  HarnessKitReferenceMissing,
  {
    readonly brand: unique symbol;
  }
>()('HarnessKitReferenceMissing', {
  cause: ServerOnlyCause,
  message: Schema.String,
}) {}
