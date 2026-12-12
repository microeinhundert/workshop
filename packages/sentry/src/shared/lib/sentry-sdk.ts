import { Schema } from 'effect';

/**
 * The name and version of the client that sends to Sentry, as an event's `sdk` and the `sentry_client` of each request.
 */
export const SentrySdkSchema = Schema.Struct({
  name: Schema.String,
  version: Schema.String,
});

/**
 * The client that sends to Sentry.
 */
export type SentrySdk = typeof SentrySdkSchema.Type;

/**
 * This package, as the client it names to Sentry unless the options name another.
 */
export const SENTRY_SDK: SentrySdk = {
  name: 'microeinhundert.sentry',
  version: '1.0.0',
};
