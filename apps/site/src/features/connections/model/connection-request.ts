import { Schema } from 'effect';

/**
 * The BFL API key a user connects with, redacted from the moment it is decoded so it never reaches a log or an
 * inspection; it crosses the RPC JSON as a plain string, which the Studio contract's JSON codec unwraps and wraps
 * again.
 */
export const ConnectionRequestSchema = Schema.Struct({
  key: Schema.Redacted(Schema.String),
});

/**
 * The connection page's form, which posts a {@link ConnectionRequestSchema}: its key field arrives as plain text and
 * is redacted as it is decoded.
 */
export const ConnectionFormSchema = Schema.fromFormData(
  Schema.Struct({
    key: Schema.RedactedFromValue(Schema.String),
  }),
);
