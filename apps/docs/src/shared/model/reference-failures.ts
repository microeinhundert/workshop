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
  message: Schema.String,
}) {}

/**
 * Two of the protocol's JSON Schemas give one definition name different shapes, so the protocol page cannot show the
 * definition once; its message names the definitions.
 */
export class ProtocolDefinitionsConflict extends Schema.TaggedError<
  ProtocolDefinitionsConflict,
  {
    readonly brand: unique symbol;
  }
>()('ProtocolDefinitionsConflict', {
  message: Schema.String,
}) {}
