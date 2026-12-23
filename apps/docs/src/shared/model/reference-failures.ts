import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

/**
 * A kit's tooling could not print the reference its reference pages and the docs' name checks read: its command ended
 * with another exit code than 0, which the message names with what it wrote on standard error.
 */
export class ReferenceUnreadable extends Schema.TaggedError<
  ReferenceUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('ReferenceUnreadable', {
  cause: ServerOnlyCause,
  message: Schema.String,
}) {}
