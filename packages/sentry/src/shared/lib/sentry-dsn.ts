import { Array, Effect, Option, pipe, Redacted, Result, String } from 'effect';
import { Url } from 'effect/http';

import { InvalidSentryDsn } from '#src/shared/lib/sentry-failures.ts';
import { type SentryProjectId, SentryProjectIdSchema } from '#src/shared/lib/sentry-ids.ts';
import type { SentrySdk } from '#src/shared/lib/sentry-sdk.ts';

/**
 * The protocol version of Sentry's ingestion endpoints that envelopes are written in.
 */
const SENTRY_PROTOCOL_VERSION = 7;

/**
 * Text of decimal digits only, as a project id is.
 */
const DIGITS = /^\d+$/u;

/**
 * Where a DSN sends envelopes, and the public key that authenticates them.
 */
export interface SentryDsn {
  readonly envelopeUrl: string;
  readonly projectId: SentryProjectId;
  readonly publicKey: Redacted.Redacted;
}

/**
 * Whether a URL is reached over HTTP, the only transport Sentry's ingestion speaks.
 */
const isHttp = (url: URL) => {
  return url.protocol === 'http:' || url.protocol === 'https:';
};

/**
 * The parts of a DSN `scheme://publicKey@host[:port]/[path/]projectId`, when it has all of them.
 */
const dsnParts = (url: URL): Option.Option<SentryDsn> => {
  const segments = pipe(String.split(url.pathname, '/'), Array.filter(String.isNonEmpty));

  const projectId = pipe(
    Array.last(segments),
    Option.filter((segment) => {
      return DIGITS.test(segment);
    }),
  );

  if (!isHttp(url) || String.isEmpty(url.username) || Option.isNone(projectId)) {
    return Option.none();
  }

  const pathPrefix = pipe(
    Array.dropRight(segments, 1),
    Array.map((segment) => {
      return `/${segment}`;
    }),
    Array.join(''),
  );

  return Option.some({
    envelopeUrl: `${url.protocol}//${url.host}${pathPrefix}/api/${projectId.value}/envelope/`,
    projectId: SentryProjectIdSchema.make(projectId.value),
    publicKey: Redacted.make(url.username),
  });
};

/**
 * Reads the envelope endpoint and the public key of a DSN, or fails with {@link InvalidSentryDsn}.
 */
export const parseSentryDsn = Effect.fnUntraced(function* (dsn: Redacted.Redacted) {
  const parts = pipe(
    dsn,
    Redacted.value,
    Url.fromString,
    Result.match({
      onFailure: () => {
        return Option.none();
      },
      onSuccess: dsnParts,
    }),
  );

  if (Option.isNone(parts)) {
    return yield* InvalidSentryDsn.make({
      message: 'The Sentry DSN names no http(s) endpoint, public key and project id.',
    });
  }

  return parts.value;
});

/**
 * The `X-Sentry-Auth` header that authenticates an envelope with the DSN's public key and names the client.
 */
export const sentryAuthHeader = (dsn: SentryDsn, sdk: SentrySdk) => {
  return Redacted.make(`Sentry sentry_version=${SENTRY_PROTOCOL_VERSION}, sentry_key=${Redacted.value(dsn.publicKey)}, sentry_client=${sdk.name}/${sdk.version}`);
};
