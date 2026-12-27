import { Schema } from 'effect';

/**
 * A setting for the reports is not the address of a project in Sentry. It names the variable and never what it holds.
 */
export class SentryAddressInvalid extends Schema.TaggedError<
  SentryAddressInvalid,
  {
    readonly brand: unique symbol;
  }
>()('SentryAddressInvalid', {
  message: Schema.String,
  variable: Schema.String,
}) {}
