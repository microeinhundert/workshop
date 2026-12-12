import { assert, describe, it } from '@effect/vitest';
import { Effect, Redacted } from 'effect';

import { parseSentryDsn, sentryAuthHeader } from '#src/shared/lib/sentry-dsn.ts';

/**
 * Parses a DSN given as plain text.
 */
const parse = (dsn: string) => {
  return parseSentryDsn(Redacted.make(dsn));
};

describe('Sentry DSN', () => {
  describe('parseSentryDsn', () => {
    it.effect('reads the public key, the project and the envelope endpoint of a DSN', () => {
      return Effect.gen(function* () {
        const dsn = yield* parse('https://abc123@o1.ingest.sentry.io/42');

        assert.strictEqual(Redacted.value(dsn.publicKey), 'abc123');
        assert.strictEqual(dsn.projectId, '42');
        assert.strictEqual(dsn.envelopeUrl, 'https://o1.ingest.sentry.io/api/42/envelope/');
      });
    });

    it.effect('keeps the port and the path of a self-hosted Sentry', () => {
      return Effect.gen(function* () {
        const dsn = yield* parse('http://key:secret@sentry.example.com:9000/prefix/7');

        assert.strictEqual(Redacted.value(dsn.publicKey), 'key');
        assert.strictEqual(dsn.envelopeUrl, 'http://sentry.example.com:9000/prefix/api/7/envelope/');
      });
    });

    it.effect('fails with InvalidSentryDsn on a DSN without a project', () => {
      return Effect.gen(function* () {
        const failure = yield* parse('https://abc123@o1.ingest.sentry.io/').pipe(Effect.flip);

        assert.strictEqual(failure._tag, 'InvalidSentryDsn');
      });
    });

    it.effect('fails with InvalidSentryDsn on text that is no URL', () => {
      return Effect.gen(function* () {
        const failure = yield* parse('not a dsn').pipe(Effect.flip);

        assert.strictEqual(failure._tag, 'InvalidSentryDsn');
      });
    });

    it.effect('never puts the DSN into the failure', () => {
      return Effect.gen(function* () {
        const failure = yield* parse('ftp://secret-key@host/1').pipe(Effect.flip);

        assert.notInclude(failure.message, 'secret-key');
      });
    });
  });

  describe('sentryAuthHeader', () => {
    it.effect('names the protocol version, the public key and the client', () => {
      return Effect.gen(function* () {
        const dsn = yield* parse('https://abc123@o1.ingest.sentry.io/42');

        const header = sentryAuthHeader(dsn, {
          name: 'app',
          version: '1.0.0',
        });

        assert.strictEqual(Redacted.value(header), 'Sentry sentry_version=7, sentry_key=abc123, sentry_client=app/1.0.0');
      });
    });
  });
});
