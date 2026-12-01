import { Schema } from 'effect';

/**
 * Fewest characters a BFL API key has, as the key field and the Worker both check it.
 */
export const MIN_KEY_LENGTH = 8;

/**
 * Most characters a BFL API key has, which bounds what is encrypted and stored.
 */
export const MAX_KEY_LENGTH = 4096;

/**
 * Why a key shorter than {@link MIN_KEY_LENGTH} characters is refused, on its field and by the Worker.
 */
export const SHORT_KEY_MESSAGE = `A BFL API key has at least ${MIN_KEY_LENGTH} characters.`;

/**
 * Why a key longer than {@link MAX_KEY_LENGTH} characters is refused, on its field and by the Worker.
 */
export const LONG_KEY_MESSAGE = `A BFL API key has at most ${MAX_KEY_LENGTH} characters.`;

/**
 * A BFL API key as typed, trimmed of the whitespace a paste brings along: between {@link MIN_KEY_LENGTH} and
 * {@link MAX_KEY_LENGTH} characters once trimmed, each bound stating its own message. The key field's rule and the Worker's check of every submitted key
 * (`requireBflKey`, for the RPC and the form post alike) decode this one schema, so the page and the Worker never
 * disagree on a key.
 */
export const ConnectionKeySchema = Schema.Trim.check(
  Schema.isMinLength(MIN_KEY_LENGTH, {
    message: SHORT_KEY_MESSAGE,
  }),
  Schema.isMaxLength(MAX_KEY_LENGTH, {
    message: LONG_KEY_MESSAGE,
  }),
);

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
 * is redacted as it is decoded, before anything judges it, so no decode failure ever holds the key's text; the Worker
 * then checks it against {@link ConnectionKeySchema} as it does a key sent over the RPC.
 */
export const ConnectionFormSchema = Schema.fromFormData(
  Schema.Struct({
    key: Schema.RedactedFromValue(Schema.String),
  }),
);
