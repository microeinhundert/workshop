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
 * A page of Built-in Policies whose area names a constructor the kit does not have, so its "At a glance" card cannot be
 * generated; its message names the page and the constructor.
 */
export class PolicyAreaUnknownPolicy extends Schema.TaggedError<
  PolicyAreaUnknownPolicy,
  {
    readonly brand: unique symbol;
  }
>()('PolicyAreaUnknownPolicy', {
  message: Schema.String,
}) {}
