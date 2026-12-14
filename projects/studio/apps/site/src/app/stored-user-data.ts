import { ConfigProvider, Context, Effect } from 'effect';

import { UserData } from '#src/app/lib/user-data.ts';
import type { Databases } from '#src/app/request-database.ts';
import type { SchemaGate } from '#src/app/schema-gate.ts';
import type { Environment } from '#src/app/worker-environment.ts';
import { EncryptedCredentialVault, type VaultCrypto } from '#src/features/connections/api/encrypted-credential-vault.ts';
import { Credentials } from '#src/features/connections/model/credential-vault.ts';
import { R2Images } from '#src/features/drafts/api/r2-images.ts';
import { SqlCompositions } from '#src/features/drafts/api/sql-compositions.ts';
import { SqlImageNames } from '#src/features/drafts/api/sql-image-names.ts';
import { Compositions } from '#src/features/drafts/model/composition-repository.ts';
import { ImageNames } from '#src/features/drafts/model/image-names.ts';
import { Images } from '#src/features/drafts/model/image-store.ts';
import { SqlGenerationFavorites } from '#src/features/generations/api/sql-generation-favorites.ts';
import { SqlGenerationGroups } from '#src/features/generations/api/sql-generation-groups.ts';
import { SqlGenerations } from '#src/features/generations/api/sql-generations.ts';
import { Favorites } from '#src/features/generations/model/favorite-repository.ts';
import { Generations } from '#src/features/generations/model/generation-repository.ts';
import { GroupMemberships } from '#src/features/generations/model/group-membership-repository.ts';
import { R2Results } from '#src/features/results/api/r2-results.ts';
import { SqlPreviewDimensions } from '#src/features/results/api/sql-preview-dimensions.ts';
import { SqlSnapshotChoices } from '#src/features/snapshots/api/sql-snapshot-choices.ts';
import { SqlSnapshotCollections } from '#src/features/snapshots/api/sql-snapshot-collections.ts';
import { SnapshotChoices } from '#src/features/snapshots/model/snapshot-choice-repository.ts';
import { SnapshotCollections } from '#src/features/snapshots/model/snapshot-collection-repository.ts';
import type { UserDatabase } from '#src/shared/api/database/user-database.ts';
import type { ObjectBucket } from '#src/shared/api/object-bucket.ts';
import { UserStorage } from '#src/shared/api/r2-user-storage.ts';
import { SqlUserErasure } from '#src/shared/api/sql-user-erasure.ts';
import { credentialEncryptionKey } from '#src/shared/lib/credential-encryption-key.ts';
import type { UserId } from '#src/shared/model/identifiers.ts';
import { Results } from '#src/shared/model/result-store.ts';
import { CredentialConfigurationError } from '#src/shared/model/studio-failures.ts';
import { Erasure } from '#src/shared/model/user-erasure.ts';

/**
 * Where one user's data lives: the shared R2 bucket for image bytes and the request's database for records.
 */
interface UserStores extends UserDatabase {
  readonly bucket: ObjectBucket;
}

/**
 * Binds every repository to one user: record repositories query only that user's rows, and blob stores address only
 * that user's R2 key prefix, so no adapter can reach another user's data.
 */
export const storageAdapters = (stores: UserStores) => {
  const storage = new UserStorage(stores.bucket, stores.userId);

  return {
    compositions: new SqlCompositions(stores),
    erasure: new SqlUserErasure(stores, storage),
    favorites: new SqlGenerationFavorites(stores),
    generations: new SqlGenerations(stores),
    groupMemberships: new SqlGenerationGroups(stores),
    imageNames: new SqlImageNames(stores),
    images: new R2Images(storage),
    results: new R2Results(storage, new SqlPreviewDimensions(stores)),
    snapshotChoices: new SqlSnapshotChoices(stores),
    snapshotCollections: new SqlSnapshotCollections(stores),
  };
};

/**
 * The context of one user's repositories on their stores.
 */
const userRepositories = (stores: UserStores) => {
  const adapters = storageAdapters(stores);

  return Context.make(Compositions, adapters.compositions).pipe(
    Context.add(Erasure, adapters.erasure),
    Context.add(Favorites, adapters.favorites),
    Context.add(Generations, adapters.generations),
    Context.add(GroupMemberships, adapters.groupMemberships),
    Context.add(ImageNames, adapters.imageNames),
    Context.add(Images, adapters.images),
    Context.add(Results, adapters.results),
    Context.add(SnapshotChoices, adapters.snapshotChoices),
    Context.add(SnapshotCollections, adapters.snapshotCollections),
  );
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
 * What a request opens its users' data with: the vault crypto, the database opener and the request's bindings.
 */
interface UserDataSources {
  readonly crypto: VaultCrypto;
  readonly databases: Databases['Service'];
  readonly environment: Environment;
  readonly gate: SchemaGate['Service'];
}

/**
 * Opens the repositories and encrypted credential vault of the request's users on the request's bucket and database,
 * once the schema gate admits the database. The vault reads the credential key from the request's configuration only
 * when it seals or opens a credential.
 */
export const storedUserData = ({ crypto, databases, environment, gate }: UserDataSources) => {
  return UserData.of({
    open: Effect.fn('UserData.open')(function* (userId: UserId) {
      const configProvider = yield* ConfigProvider.ConfigProvider;
      const encryptionKey = CREDENTIAL_KEY.pipe(Effect.provideService(ConfigProvider.ConfigProvider, configProvider));
      const database = yield* databases.open(environment);
      yield* gate(database.migrator);

      const stores: UserStores = {
        bucket: environment.BUCKET,
        database,
        userId,
      };

      const credentials = new EncryptedCredentialVault(stores, {
        crypto,
        encryptionKey,
      });

      return Context.add(userRepositories(stores), Credentials, credentials);
    }),
  });
};
