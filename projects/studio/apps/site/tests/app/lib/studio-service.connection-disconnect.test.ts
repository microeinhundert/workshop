import { assert, layer } from '@effect/vitest';
import { unusedCrypto } from '@microeinhundert/test-kit';
import { Effect, PubSub, Redacted, String } from 'effect';

import { StudioService } from '#src/app/lib/studio-service.ts';
import { EncryptedCredentialVault } from '#src/features/connections/api/encrypted-credential-vault.ts';
import { ConnectionEvents } from '#src/features/connections/model/connection-events.ts';
import { Credentials } from '#src/features/connections/model/credential-vault.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import { applicationLayer } from '#tests/helpers/application-fixture.ts';
import { migratedDatabase } from '#tests/helpers/memory-database.ts';
import { userRecords } from '#tests/helpers/user-records.ts';

/**
 * The vault of the owner over a migrated database, which answers a removal from the row its `DELETE … RETURNING`
 * deleted.
 */
const storedVault = Effect.gen(function* () {
  const crypto = yield* unusedCrypto;
  const database = yield* migratedDatabase;

  return new EncryptedCredentialVault(userRecords(database, OWNER), {
    crypto,
    encryptionKey: Effect.succeedSome(Redacted.make(String.repeat('0', 16 * 2))),
  });
});

layer(applicationLayer, {
  buildPerTest: true,
})('Disconnecting over the stored credentials', (it) => {
  it.effect('announces nothing when no key is saved', () => {
    return Effect.gen(function* () {
      const vault = yield* storedVault;
      const subscription = yield* (yield* ConnectionEvents).subscribe;
      const studio = yield* StudioService;

      yield* Effect.provideService(studio.disconnect(), Credentials, vault);
      const events = yield* PubSub.takeUpTo(subscription, 10);

      assert.lengthOf(events, 0);
    });
  });

  it.effect('announces the disconnect once when a saved key is removed', () => {
    return Effect.gen(function* () {
      const vault = yield* storedVault;
      const subscription = yield* (yield* ConnectionEvents).subscribe;
      const studio = yield* StudioService;

      yield* vault.save(Redacted.make('bfl-key'));
      yield* Effect.provideService(studio.disconnect(), Credentials, vault);
      yield* Effect.provideService(studio.disconnect(), Credentials, vault);
      const events = yield* PubSub.takeUpTo(subscription, 10);

      assert.lengthOf(events, 1);
    });
  });
});
