import { Config, Schema, SchemaGetter, SchemaTransformation, String } from 'effect';

/**
 * A Sentry DSN: an HTTPS URL whose user is the project's 32-digit public key and whose path is the project's number.
 */
const DSN_PATTERN = /^https:\/\/[\da-f]{32}@[\w.-]+(?::\d+)?\/\d+$/u;

/**
 * The Sentry project telemetry is sent to: the ingest origin, the project's number and the public key that
 * authenticates the sender.
 */
const SentryProjectSchema = Schema.Struct({
  origin: Schema.String,
  projectId: Schema.String.pipe(Schema.brand('SentryProjectId')),
  publicKey: Schema.String,
});

/**
 * The project a well-formed DSN names.
 */
const projectOf = (dsn: URL) => {
  return {
    origin: dsn.origin,
    projectId: String.slice(dsn.pathname, 1),
    publicKey: dsn.username,
  };
};

/**
 * A DSN in its configured form, decoded into the project it names.
 */
const SentryDsnSchema = Schema.String.check(Schema.isPattern(DSN_PATTERN)).pipe(
  Schema.decodeTo(Schema.URL, SchemaTransformation.urlFromString),
  Schema.decodeTo(SentryProjectSchema, {
    decode: SchemaGetter.transform(projectOf),
    encode: SchemaGetter.forbiddenEncoding,
  }),
);

/**
 * The Sentry project of a configured DSN.
 */
export type SentryProject = typeof SentryProjectSchema.Type;

/**
 * The Worker secret that names the Sentry project the Site's traces, logs and error events go to, read as a redacted
 * value so its key never reaches a log. Each request provides `ConfigProvider.fromUnknown` over its own Worker
 * bindings, so the DSN is read per request. An absent DSN is `None`, which sends nothing; a malformed DSN fails with a
 * `ConfigError`, whose message names the setting but not its value.
 */
export const sentryDsn = Config.option(Config.schema(Schema.RedactedFromValue(SentryDsnSchema), 'SENTRY_DSN'));
