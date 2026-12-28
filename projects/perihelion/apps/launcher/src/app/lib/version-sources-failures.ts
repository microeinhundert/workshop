import { Schema } from 'effect';

/**
 * A build was given variables that are no longer read. It names them and the ones to set in their place, and never what
 * they hold.
 */
export class VariablesRetired extends Schema.TaggedError<
  VariablesRetired,
  {
    readonly brand: unique symbol;
  }
>()('VariablesRetired', {
  message: Schema.String,
}) {}
