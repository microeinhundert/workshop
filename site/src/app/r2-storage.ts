import { ConfigProvider, Context, Effect } from 'effect';

import type { UserData } from '@/app/studio-service';
import { EncryptedCredentialVault, type VaultCrypto } from '@/features/connections/api/credential-vault';
import { R2Compositions } from '@/features/drafts/api/r2-compositions';
import { R2Images } from '@/features/drafts/api/r2-images';
import { Compositions } from '@/features/drafts/model/composition-repository';
import { R2Generations } from '@/features/generations/api/r2-generations';
import { Generations } from '@/features/generations/model/generation-repository';
import { R2Results } from '@/features/results/api/r2-results';
import type { ObjectBucket } from '@/shared/api/object-bucket';
import { UserStorage } from '@/shared/api/r2-user-storage';
import { credentialEncryptionKey } from '@/shared/lib/worker-config';
import { Credentials } from '@/shared/model/credential-vault';
import { CredentialConfigurationError } from '@/shared/model/errors';
import { Images } from '@/shared/model/image-store';
import { Results } from '@/shared/model/result-store';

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
 * The Worker bindings of one request: the storage bucket and the secrets `Config` reads, such as
 * `CREDENTIAL_ENCRYPTION_KEY`.
 */
export interface Environment {
  readonly BUCKET: ObjectBucket;
  readonly CREDENTIAL_ENCRYPTION_KEY?: string;
}

/**
 * Reads the configured credential encryption key, still redacted, or nothing when none is configured; a malformed
 * key is a credential configuration failure.
 */
const CREDENTIAL_KEY = credentialEncryptionKey.pipe(
  Effect.mapError((cause) => {
    return CredentialConfigurationError.make({ cause, message: 'Credential storage needs configuration' });
  }),
);

/**
 * Opens the R2 repositories and encrypted credential vault of the request's users on the request's bucket. The vault
 * reads the credential key from the request's configuration only when it seals or opens a credential.
 */
export const r2UserData = (crypto: VaultCrypto, environment: Environment): UserData['Service'] => {
  return {
    open: Effect.fn('UserData.open')(function* (userId: string) {
      const configuration = yield* ConfigProvider.ConfigProvider;
      const encryptionKey = CREDENTIAL_KEY.pipe(Effect.provideService(ConfigProvider.ConfigProvider, configuration));
      const adapters = storageAdapters(environment.BUCKET, userId);
      const credentials = new EncryptedCredentialVault(adapters.storage, { crypto, encryptionKey, userId });

      return Context.make(Compositions, adapters.compositions).pipe(
        Context.add(Generations, adapters.generations),
        Context.add(Images, adapters.images),
        Context.add(Results, adapters.results),
        Context.add(Credentials, credentials),
      );
    }),
  };
};
