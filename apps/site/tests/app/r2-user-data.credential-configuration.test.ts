import { describe, it } from '@effect/vitest';
import { assertInstanceOf } from '@effect/vitest/utils';
import { ConfigProvider, Context, Effect, Redacted } from 'effect';

import { MemoryBucket } from '#scripts/lib/memory-bucket.ts';
import { r2UserData } from '#src/app/r2-user-data.ts';
import { Credentials } from '#src/features/connections/model/credential-vault.ts';
import { CredentialConfigurationError } from '#src/shared/model/studio-failures.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import { unusedCrypto } from '#tests/helpers/unused-crypto.ts';

/**
 * The credential vault a request opens for the owner on Worker bindings whose credential key is the given value.
 */
const vaultWithKey = Effect.fn('vaultWithKey')(function* (key: string) {
  const bindings = { BUCKET: new MemoryBucket(), CREDENTIAL_ENCRYPTION_KEY: key };
  const crypto = yield* unusedCrypto;

  const ports = yield* r2UserData(crypto, bindings)
    .open(OWNER)
    .pipe(Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown(bindings)));

  return Context.get(ports, Credentials);
});

describe('User data credential configuration', () => {
  it.effect('fails saving a credential on a malformed key with a configuration failure', () => {
    return Effect.gen(function* () {
      const vault = yield* vaultWithKey('abc');

      const failure = yield* Effect.flip(vault.save(Redacted.make('bfl-key')));

      assertInstanceOf(failure, CredentialConfigurationError);
    });
  });
});
