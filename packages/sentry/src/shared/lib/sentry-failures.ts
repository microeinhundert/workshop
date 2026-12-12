import { Schema } from 'effect';

/**
 * A DSN that names no Sentry project: no `http` or `https` scheme, no public key or no project id. It never carries
 * the DSN, which holds the public key.
 */
export class InvalidSentryDsn extends Schema.TaggedError<
  InvalidSentryDsn,
  {
    readonly brand: unique symbol;
  }
>()('InvalidSentryDsn', {
  message: Schema.String,
}) {}
