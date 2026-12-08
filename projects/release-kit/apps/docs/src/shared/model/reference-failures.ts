import { Schema } from 'effect';

/**
 * release-kit's tooling could not print the reference the reference pages and the docs' name checks read: its command
 * ended with another exit code than 0, which the message names with what it wrote on standard error.
 */
export class ReleaseKitReferenceUnreadable extends Schema.TaggedError<
  ReleaseKitReferenceUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('ReleaseKitReferenceUnreadable', {
  message: Schema.String,
}) {}
