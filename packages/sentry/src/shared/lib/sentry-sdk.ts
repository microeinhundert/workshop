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
 * The client as an event names it, with what Sentry may derive from the request that carries the event: never the
 * sender's address, which it would otherwise take as the user's on every event of the JavaScript platform.
 */
export const SentryEventSdkSchema = Schema.Struct({
  ...SentrySdkSchema.fields,
  settings: Schema.Struct({
    inferIp: Schema.Literal('never'),
  }).pipe(
    Schema.encodeKeys({
      inferIp: 'infer_ip',
    }),
  ),
});

/**
 * The client as an event names it.
 */
type SentryEventSdk = typeof SentryEventSdkSchema.Type;

/**
 * The client as the events it sends name it.
 */
export const eventSdkOf = (sdk: SentrySdk): SentryEventSdk => {
  return {
    ...sdk,
    settings: {
      inferIp: 'never',
    },
  };
};

/**
 * This package, as the client it names to Sentry unless the options name another.
 */
export const SENTRY_SDK: SentrySdk = {
  name: 'microeinhundert.sentry',
  version: '1.1.0',
};
