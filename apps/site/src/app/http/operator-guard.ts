import { Config, Effect, Function, Option, Redacted, Schema } from 'effect';
import { Digest, Mac } from 'effect/crypto';
import { HttpServerRequest } from 'effect/http';

import { AuthenticationError } from '#src/app/http/inbound-failures.ts';
import { MigrationConfigurationError, NotFoundError } from '#src/shared/model/studio-failures.ts';

/**
 * The request header that carries the operator's migration token.
 */
const MIGRATION_TOKEN_HEADER = 'studio-migration-token';

/**
 * A usable migration token: header values reach the Worker trimmed, so a token with surrounding whitespace could never
 * match one.
 */
const MigrationTokenSchema = Schema.NonEmptyString.check(Schema.isTrimmed());

/**
 * The migration token the Worker is configured with, still redacted, or none when the operator endpoints are off (an
 * empty value counts as absent, as `ConfigProvider` reads it); a configured but unusable token is a migration
 * configuration failure.
 */
const CONFIGURED_TOKEN = Config.option(Config.schema(Schema.Redacted(MigrationTokenSchema), 'MIGRATION_TOKEN')).pipe(
  Effect.mapError((cause) => {
    return MigrationConfigurationError.make({
      cause,
      message: 'The migration endpoints need configuration',
    });
  }),
);

/**
 * The SHA-256 digest of a token's UTF-8 bytes, a fixed-length value whatever the token's length.
 */
const tokenDigest = Effect.fnUntraced(function* (token: string) {
  const digest = yield* Digest.Digest;

  return yield* digest.digest(Digest.sha256, new TextEncoder().encode(token));
});

/**
 * Whether two tokens are equal, compared in constant time over their digests so that neither their content nor their
 * lengths leak.
 */
const isSameToken = Effect.fnUntraced(function* (expected: Redacted.Redacted, received: string) {
  const expectedDigest = yield* expected.pipe(Redacted.value, tokenDigest);
  const receivedDigest = yield* tokenDigest(received);

  return Mac.timingSafeEqual(expectedDigest, receivedDigest);
});

/**
 * Admits only a request whose migration token header matches the configured token.
 */
const requireToken = (configured: Redacted.Redacted, request: HttpServerRequest.HttpServerRequest) => {
  const received = request.headers[MIGRATION_TOKEN_HEADER] ?? '';

  return isSameToken(configured, received).pipe(
    Effect.filterOrFail(Function.identity, () => {
      return AuthenticationError.make({
        message: 'A valid migration token is required',
      });
    }),
    Effect.asVoid,
  );
};

/**
 * Admits only a request carrying the configured migration token. Without a configured token the endpoints do not
 * exist, and with an unusable one they fail as misconfigured; the hosting platform admits the request only with the Sites bypass token or a signed-in user before that.
 */
export const requireOperator = Effect.fnUntraced(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest;
  const configured = yield* CONFIGURED_TOKEN;

  if (Option.isNone(configured)) {
    return yield* NotFoundError.make({
      message: 'Not found',
    });
  }

  return yield* requireToken(configured.value, request);
});
