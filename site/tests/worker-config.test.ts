import { describe, it } from '@effect/vitest';
import { assertInstanceOf, assertNone, strictEqual } from '@effect/vitest/utils';
import { Config, ConfigProvider, Context, Effect, Layer, Option, Redacted, String } from 'effect';
import { Aead, SecureRandom } from 'effect/crypto';
import { expect } from 'vite-plus/test';

import { MemoryBucket } from '#scripts/lib/memory-bucket.ts';
import { r2UserData } from '@/app/r2-storage';
import { createApplication } from '@/app/worker';
import { credentialEncryptionKey } from '@/shared/lib/worker-config';
import { CredentialConfigurationError } from '@/shared/model/errors';
import { Credentials } from '@/shared/model/ports';

import { encodeJson } from './helpers/wire.ts';

/**
 * Reads the credential encryption key from the given Worker bindings.
 */
const readKey = (bindings: Record<string, string>) => {
  return credentialEncryptionKey.parse(ConfigProvider.fromUnknown(bindings));
};

/**
 * Calls a tool as a signed-in user on a Worker whose credential key is the given value.
 */
const toolRequestWithKey = Effect.fn('toolRequestWithKey')(function* (key: string) {
  const handler = createApplication();
  const body = yield* encodeJson({ arguments: {}, name: 'compose_status' });

  const request = new Request('https://studio.example/api/tool', {
    body,
    headers: { 'content-type': 'application/json', 'oai-authenticated-user-id': 'alice', origin: 'https://studio.example' },
    method: 'POST',
  });

  return yield* Effect.promise(() => {
    return handler(request, { BUCKET: new MemoryBucket(), CREDENTIAL_ENCRYPTION_KEY: key });
  });
});

/**
 * Web Crypto services for vaults whose tests never reach encryption.
 */
const UNUSED_CRYPTO = Effect.runSync(
  Effect.gen(function* () {
    return { aead: yield* Aead.Aead, random: yield* SecureRandom.SecureRandom };
  }).pipe(Effect.provide(Aead.layerWebCrypto.pipe(Layer.provideMerge(SecureRandom.layerWebCrypto)))),
);

/**
 * The credential vault a request opens for alice on Worker bindings whose credential key is the given value.
 */
const vaultWithKey = Effect.fn('vaultWithKey')(function* (key: string) {
  const bindings = { BUCKET: new MemoryBucket(), CREDENTIAL_ENCRYPTION_KEY: key };

  const ports = yield* r2UserData(UNUSED_CRYPTO, bindings)
    .open('alice')
    .pipe(Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown(bindings)));

  return Context.get(ports, Credentials);
});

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

  it.effect('serves requests that need no credential on a malformed key', () => {
    return Effect.gen(function* () {
      const response = yield* toolRequestWithKey('abc');
      strictEqual(response.status, 200);
    });
  });

  it.effect('fails saving a credential on a malformed key with a configuration failure', () => {
    return Effect.gen(function* () {
      const vault = yield* vaultWithKey('abc');
      const failure = yield* Effect.flip(vault.save(Redacted.make('bfl-key')));
      assertInstanceOf(failure, CredentialConfigurationError);
    });
  });
});
