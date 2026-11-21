import { ConfigProvider, Context, Effect } from 'effect';

import { UserData } from '#src/app/lib/user-data.ts';
import type { Environment } from '#src/app/worker-environment.ts';
import { EncryptedCredentialVault, type VaultCrypto } from '#src/features/connections/api/encrypted-credential-vault.ts';
import { Credentials } from '#src/features/connections/model/credential-vault.ts';
import { R2Compositions } from '#src/features/drafts/api/r2-compositions.ts';
import { R2Images } from '#src/features/drafts/api/r2-images.ts';
import { Compositions } from '#src/features/drafts/model/composition-repository.ts';
import { Images } from '#src/features/drafts/model/image-store.ts';
import { R2Generations } from '#src/features/generations/api/r2-generations.ts';
import { Generations } from '#src/features/generations/model/generation-repository.ts';
import { R2Results } from '#src/features/results/api/r2-results.ts';
import type { ObjectBucket } from '#src/shared/api/object-bucket.ts';
import { UserStorage } from '#src/shared/api/r2-user-storage.ts';
import { credentialEncryptionKey } from '#src/shared/lib/credential-encryption-key.ts';
import { Results } from '#src/shared/model/result-store.ts';
import { CredentialConfigurationError } from '#src/shared/model/studio-failures.ts';

/**
 * Binds every R2-backed repository to one user's storage namespace, so no adapter can reach another user's keys.
 */
export const storageAdapters = (bucket: ObjectBucket, userId: string) => {
  const storage = new UserStorage(bucket, userId);

  return {
    compositions: new R2Compositions(storage),
    generations: new R2Generations(storage),
    images: new R2Images(storage),
    results: new R2Results(storage),
    storage,
  };
};

/**
 * Reads the configured credential encryption key, still redacted, or nothing when none is configured; a malformed
 * key is a credential configuration failure.
 */
const CREDENTIAL_KEY = credentialEncryptionKey.pipe(
  Effect.mapError((cause) => {
    return CredentialConfigurationError.make({
      cause,
      message: 'Credential storage needs configuration',
    });
  }),
);

/**
 * Opens the R2 repositories and encrypted credential vault of the request's users on the request's bucket. The vault
 * reads the credential key from the request's configuration only when it seals or opens a credential.
 */
export const r2UserData = (crypto: VaultCrypto, environment: Environment) => {
  return UserData.of({
    open: Effect.fn('UserData.open')(function* (userId: string) {
      const configuration = yield* ConfigProvider.ConfigProvider;
      const encryptionKey = CREDENTIAL_KEY.pipe(Effect.provideService(ConfigProvider.ConfigProvider, configuration));
      const adapters = storageAdapters(environment.BUCKET, userId);

      const credentials = new EncryptedCredentialVault(adapters.storage, {
        crypto,
        encryptionKey,
        userId,
      });

      return Context.make(Compositions, adapters.compositions).pipe(
        Context.add(Generations, adapters.generations),
        Context.add(Images, adapters.images),
        Context.add(Results, adapters.results),
        Context.add(Credentials, credentials),
      );
    }),
  });
};
