import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Config, ConfigProvider, Effect, Option, Redacted } from 'effect';

import { sentryDsn } from '#src/shared/api/sentry-dsn.ts';

/**
 * A DSN of Sentry's own form, with a made-up public key.
 */
const DSN = 'https://0123456789abcdef0123456789abcdef@o1.ingest.de.sentry.io/4507';

/**
 * Reads the Sentry DSN from the given Worker bindings.
 */
const readDsn = (bindings: { readonly [key: string]: string }) => {
  return sentryDsn.parse(ConfigProvider.fromUnknown(bindings));
};

describe('Sentry DSN', () => {
  it.effect('reads the project a DSN names as a redacted value', () => {
    return Effect.gen(function* () {
      const dsn = yield* readDsn({
        SENTRY_DSN: DSN,
      });

      assertSome(Option.map(dsn, Redacted.value), {
        origin: 'https://o1.ingest.de.sentry.io',
        projectId: '4507',
        publicKey: '0123456789abcdef0123456789abcdef',
      });
    });
  });

  it.effect('reads an absent DSN as none', () => {
    return Effect.gen(function* () {
      const dsn = yield* readDsn({});

      assertNone(dsn);
    });
  });

  it.effect.each([
    {
      dsn: 'http://0123456789abcdef0123456789abcdef@o1.ingest.sentry.io/4507',
    },
    {
      dsn: 'https://o1.ingest.sentry.io/4507',
    },
    {
      dsn: 'https://0123456789abcdef0123456789abcdef@o1.ingest.sentry.io/project',
    },
  ])('rejects the malformed DSN $dsn without echoing its value', ({ dsn }) => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        readDsn({
          SENTRY_DSN: dsn,
        }),
      );

      assert.instanceOf(failure, Config.ConfigError);
      assert.include(failure.message, 'SENTRY_DSN');
      assert.notInclude(failure.message, dsn);
    });
  });
});
