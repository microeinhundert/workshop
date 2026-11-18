import { Context } from 'effect';

import type { UserData } from '@/app/studio-service';
import { EncryptedCredentialVault, type VaultCrypto } from '@/features/connections/api/credential-vault';
import { R2Compositions } from '@/features/drafts/api/r2-compositions';
import { R2Images } from '@/features/drafts/api/r2-images';
import { Compositions } from '@/features/drafts/model/ports';
import { R2Generations } from '@/features/generations/api/r2-generations';
import { Generations } from '@/features/generations/model/ports';
import { R2Results } from '@/features/results/api/r2-results';
import type { ObjectBucket } from '@/shared/api/object-bucket';
import { UserStorage } from '@/shared/api/r2-user-storage';
import { Credentials, Images, Results } from '@/shared/model/ports';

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
 * The Worker bindings of one request: the storage bucket and the credential encryption key.
 */
export interface Environment {
  readonly BUCKET: ObjectBucket;
  readonly CREDENTIAL_ENCRYPTION_KEY?: string;
}

/**
 * Opens the R2 repositories and encrypted credential vault of the request's users on the request's bucket.
 */
export const r2UserData = (crypto: VaultCrypto, environment: Environment): UserData['Service'] => {
  return {
    open: (userId) => {
      const adapters = storageAdapters(environment.BUCKET, userId);
      const credentials = new EncryptedCredentialVault(adapters.storage, { crypto, encryptionKey: environment.CREDENTIAL_ENCRYPTION_KEY, userId });

      return Context.make(Compositions, adapters.compositions).pipe(
        Context.add(Generations, adapters.generations),
        Context.add(Images, adapters.images),
        Context.add(Results, adapters.results),
        Context.add(Credentials, credentials),
      );
    },
  };
};
