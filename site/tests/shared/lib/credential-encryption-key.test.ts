import { describe, it } from '@effect/vitest';
import { assertInstanceOf, assertNone, strictEqual } from '@effect/vitest/utils';
import { Config, ConfigProvider, Effect, Option, Redacted, String } from 'effect';
import { expect } from 'vite-plus/test';

import { credentialEncryptionKey } from '@/shared/lib/credential-encryption-key';

/**
 * Reads the credential encryption key from the given Worker bindings.
 */
const readKey = (bindings: Record<string, string>) => {
  return credentialEncryptionKey.parse(ConfigProvider.fromUnknown(bindings));
};

describe('Worker configuration', () => {
  it.effect.each([String.repeat(16)('ab'), String.repeat(32)('AB')])('accepts the hex key %s as a redacted value', (hex) => {
    return Effect.gen(function* () {
      const key = yield* readKey({ CREDENTIAL_ENCRYPTION_KEY: hex });
      strictEqual(Option.getOrThrow(Option.map(key, Redacted.value)), hex);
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
      const failure = yield* Effect.flip(readKey({ CREDENTIAL_ENCRYPTION_KEY: 'not-a-secret-key' }));
      assertInstanceOf(failure, Config.ConfigError);
      expect(failure.message).not.toContain('not-a-secret-key');
    });
  });
});
