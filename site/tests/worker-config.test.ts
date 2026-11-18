import { describe, it } from '@effect/vitest';
import { assertInstanceOf, assertNone, strictEqual } from '@effect/vitest/utils';
import { Config, ConfigProvider, Effect, Option, Redacted, String } from 'effect';
import { expect } from 'vite-plus/test';

import { MemoryBucket } from '#scripts/lib/memory-bucket.ts';
import { createApplication } from '@/app/worker';
import { credentialEncryptionKey } from '@/shared/lib/worker-config';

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

  it.effect('answers a request on a malformed key with a credential configuration failure', () => {
    return Effect.gen(function* () {
      const response = yield* toolRequestWithKey('abc');
      strictEqual(response.status, 500);
    });
  });
});
