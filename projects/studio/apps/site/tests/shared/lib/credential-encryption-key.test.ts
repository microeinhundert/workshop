import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Config, ConfigProvider, Effect, Option, pipe, Redacted, String } from 'effect';

import { credentialEncryptionKey } from '#src/shared/lib/credential-encryption-key.ts';

/**
 * Reads the credential encryption key from the given Worker bindings.
 */
const readKey = (bindings: { readonly [key: string]: string }) => {
  return credentialEncryptionKey.parse(ConfigProvider.fromUnknown(bindings));
};

describe('Credential encryption key', () => {
  it.effect.each([
    {
      hex: pipe('ab', String.repeat(16)),
    },
    {
      hex: pipe('AB', String.repeat(32)),
    },
  ])('accepts the hex key $hex as a redacted value', ({ hex }) => {
    return Effect.gen(function* () {
      const key = yield* readKey({
        CREDENTIAL_ENCRYPTION_KEY: hex,
      });

      assertSome(Option.map(key, Redacted.value), hex);
    });
  });

  it.effect('reads an absent key as none', () => {
    return Effect.gen(function* () {
      const key = yield* readKey({});

      assertNone(key);
    });
  });

  it.effect('rejects a malformed key without echoing its value', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        readKey({
          CREDENTIAL_ENCRYPTION_KEY: 'not-a-secret-key',
        }),
      );

      assert.instanceOf(failure, Config.ConfigError);
      assert.notInclude(failure.message, 'not-a-secret-key');
    });
  });
});
