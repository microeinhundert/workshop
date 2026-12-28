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

/**
 * The `reference.json` of harness-kit's build is not the reference the docs read, as when the build is older than the
 * kit's sources; its message says what differs and names the build that writes it anew.
 */
export class HarnessKitReferenceStale extends Schema.TaggedError<
  HarnessKitReferenceStale,
  {
    readonly brand: unique symbol;
  }
>()('HarnessKitReferenceStale', {
  message: Schema.String,
}) {}
