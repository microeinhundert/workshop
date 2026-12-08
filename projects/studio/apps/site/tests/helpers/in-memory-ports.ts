import { scriptedEffect, type ScriptedOperation } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Array, Effect, Function, MutableHashMap, Option, pipe, Redacted, String } from 'effect';
import { SecureRandom } from 'effect/crypto';

import type { CredentialVault } from '#src/features/connections/model/credential-vault.ts';
import type { KeyVerifier } from '#src/features/connections/model/key-verification.ts';
import { SqlCompositions } from '#src/features/drafts/api/sql-compositions.ts';
import { SqlImageNames } from '#src/features/drafts/api/sql-image-names.ts';
import type { ChatImages } from '#src/features/drafts/model/chat-images.ts';
import type { CompositionRepository } from '#src/features/drafts/model/composition-repository.ts';
import type { ImageStore } from '#src/features/drafts/model/image-store.ts';
import { SqlGenerationFavorites } from '#src/features/generations/api/sql-generation-favorites.ts';
import { SqlGenerationGroups } from '#src/features/generations/api/sql-generation-groups.ts';
import type { ImageGenerator } from '#src/features/generations/model/image-generator.ts';
import { AcceptedSubmissionSchema, BflJobIdSchema, BflPollingUrlSchema, type ProviderObservation, ProviderObservationSchema, type ProviderSubmission } from '#src/features/generations/model/provider-outcome.ts';
import type { SceneFaceMasking } from '#src/features/generations/model/scene-face-mask.ts';
import { R2Results } from '#src/features/results/api/r2-results.ts';
import { SqlPreviewDimensions } from '#src/features/results/api/sql-preview-dimensions.ts';
import type { PreviewRenderer } from '#src/features/results/model/preview-renderer.ts';
import { SqlSnapshotChoices } from '#src/features/snapshots/api/sql-snapshot-choices.ts';
import { SqlSnapshotCollections } from '#src/features/snapshots/api/sql-snapshot-collections.ts';
import type { RecordDatabase } from '#src/shared/api/database/record-database.ts';
import { UserStorage } from '#src/shared/api/r2-user-storage.ts';
import { SqlUserErasure } from '#src/shared/api/sql-user-erasure.ts';
import type { Dimensions, ImageBytes } from '#src/shared/model/images.ts';
import type { Operation } from '#src/shared/model/operation.ts';
import type { StoredAsset } from '#src/shared/model/stored-asset.ts';
import type { StudioFailure } from '#src/shared/model/studio-failures.ts';
import { OWNER } from '#tests/helpers/addresses.ts';
import { type ScriptedBucket, scriptedBucket } from '#tests/helpers/scripted-bucket.ts';
import { type ScriptedGenerations, scriptedGenerations } from '#tests/helpers/scripted-generations.ts';
import { type ScriptedSnapshotDetail, scriptedSnapshotDetail, type ScriptedSnapshotFile, scriptedSnapshotFiles, type ScriptedSnapshotRead, type ScriptedSnapshotSearch, scriptedSnapshotSearch } from '#tests/helpers/scripted-snapshot-provider.ts';
import { userRecords } from '#tests/helpers/user-records.ts';

/**
 * MIME type of every fixture image.
 */
const PNG_MIME = 'image/png';

/**
 * Number of original bytes the fixture renderer copies into a preview.
 */
const PREVIEW_BYTES = 16;

/**
 * Port operation a use case must not reach in these tests.
 */
const unexpected = () => {
  return Effect.die('Unexpected test port operation');
};

/**
 * Stored asset view of in-memory image bytes.
 */
const storedAsset = (image: ImageBytes): StoredAsset => {
  return {
    body: image.data,
    mime: image.mime,
    readBytes: Effect.succeed(image.data),
    size: image.data.length,
  };
};

/**
 * Accepts a submission with a pending provider job.
 */
const pendingSubmission: ImageGenerator['submit'] = () => {
  return Effect.succeed(
    AcceptedSubmissionSchema.make({
      bflId: BflJobIdSchema.make('test-job'),
      pollingUrl: BflPollingUrlSchema.make('test-poll'),
    }),
  );
};

/**
 * Reports a provider job as ready with a result to download.
 */
const readyObservation: ImageGenerator['poll'] = () => {
  return Effect.succeed(
    ProviderObservationSchema.make({
      result: Option.some({
        sample: 'test-result',
      }),
      status: 'Ready',
    }),
  );
};

/**
 * The image provider as a test scripts it: every operation of the port, recorded and answered from a script.
 */
export interface ScriptedGenerator {
  readonly download: ScriptedOperation<Parameters<ImageGenerator['download']>, Operation<ImageBytes>>;
  readonly poll: ScriptedOperation<Parameters<ImageGenerator['poll']>, Operation<ProviderObservation>>;
  readonly submit: ScriptedOperation<Parameters<ImageGenerator['submit']>, Operation<ProviderSubmission>>;
}

/**
 * The preview renderer as a test scripts it.
 */
interface ScriptedPreviewRenderer {
  readonly inspect: ScriptedOperation<Parameters<PreviewRenderer['inspect']>, Operation<Dimensions>>;
  readonly render: ScriptedOperation<Parameters<PreviewRenderer['render']>, Operation<Option.Option<ImageBytes>>>;
}

/**
 * The scene face mask as a test scripts it.
 */
interface ScriptedFaceMask {
  readonly blur: ScriptedOperation<Parameters<SceneFaceMasking['blur']>, Operation<Uint8Array>>;
}

/**
 * The fixture ports: the in-memory repositories, the production generation and result adapters over one scripted
 * bucket and an in-memory database, and the scripted provider, preview renderer and snapshot provider search.
 */
export interface Ports {
  readonly bucket: ScriptedBucket;
  readonly chatImages: ChatImages;
  readonly compositions: CompositionRepository;
  readonly credentials: CredentialVault;
  readonly erasure: SqlUserErasure;
  readonly faceMask: ScriptedFaceMask;
  readonly favorites: SqlGenerationFavorites;
  readonly generations: ScriptedGenerations;
  readonly generator: ScriptedGenerator;
  readonly groupMemberships: SqlGenerationGroups;
  readonly imageNames: SqlImageNames;
  readonly images: ImageStore;
  readonly keyVerifier: KeyVerifier;
  readonly previewRenderer: ScriptedPreviewRenderer;
  readonly random: SecureRandom.SecureRandom['Service'];
  readonly results: R2Results;
  readonly snapshotChoices: SqlSnapshotChoices;
  readonly snapshotCollections: SqlSnapshotCollections;
  readonly snapshotDetail: ScriptedSnapshotDetail;
  readonly snapshotFile: ScriptedSnapshotFile;
  readonly snapshotRead: ScriptedSnapshotRead;
  readonly snapshotSearch: ScriptedSnapshotSearch;
}

/**
 * Scripted provider operations: by default a submission is accepted as a pending job, a status check reports it ready
 * and a download delivers the given bytes.
 */
const createGenerator = (bytes: Uint8Array): ScriptedGenerator => {
  /**
   * Delivers the fixture's result image.
   */
  const delivery: ImageGenerator['download'] = () => {
    return Effect.succeed({
      data: bytes,
      mime: PNG_MIME,
    });
  };

  return {
    download: scriptedEffect(delivery),
    poll: scriptedEffect(readyObservation),
    submit: scriptedEffect(pendingSubmission),
  };
};

/**
 * Forgets every preview cached for an upload.
 */
const removePreviewsOf = (previews: MutableHashMap.MutableHashMap<string, ImageBytes>, id: string) => {
  const keys = pipe(MutableHashMap.keys(previews), Array.fromIterable, Array.filter(String.startsWith(`${id}/`)));

  Array.forEach(keys, (key) => {
    MutableHashMap.remove(previews, key);
  });
};

/**
 * In-memory reference image store, with its previews kept apart from the uploads under `<image id>/<preview key>`.
 */
const createImages = (images: MutableHashMap.MutableHashMap<string, ImageBytes>, previews: MutableHashMap.MutableHashMap<string, ImageBytes>): ImageStore => {
  return {
    get: (id) => {
      return Effect.sync(() => {
        return Option.map(MutableHashMap.get(images, id), storedAsset);
      });
    },
    getPreview: (id, key) => {
      return Effect.sync(() => {
        return Option.map(MutableHashMap.get(previews, `${id}/${key}`), storedAsset);
      });
    },
    put: (id, image) => {
      return Effect.sync(() => {
        MutableHashMap.set(images, id, image);
      });
    },
    putPreview: (id, key, image) => {
      return Effect.sync(() => {
        MutableHashMap.set(previews, `${id}/${key}`, image);
      });
    },
    remove: (id) => {
      return Effect.sync(() => {
        MutableHashMap.remove(images, id);
        removePreviewsOf(previews, id);
      });
    },
  };
};

/**
 * Reports fixed dimensions for every inspected image.
 */
const fixedDimensions: PreviewRenderer['inspect'] = () => {
  return Effect.succeed({
    height: 3,
    width: 4,
  });
};

/**
 * Renders a preview as the first bytes of the original.
 */
const leadingBytes: PreviewRenderer['render'] = (original) => {
  return Effect.map(original, (data) => {
    return Option.some({
      data: data.subarray(0, PREVIEW_BYTES),
      mime: 'image/jpeg',
    });
  });
};

/**
 * Scripted preview renderer operations: by default inspection reports fixed dimensions and a rendered preview is the
 * first bytes of the original.
 */
const createPreviewRenderer = (): ScriptedPreviewRenderer => {
  return {
    inspect: scriptedEffect(fixedDimensions),
    render: scriptedEffect(leadingBytes),
  };
};

/**
 * A scripted scene face mask: by default it returns the scene unchanged; its calls record the face boxes it was given.
 */
const createFaceMask = (): ScriptedFaceMask => {
  return {
    blur: scriptedEffect<Parameters<SceneFaceMasking['blur']>, Uint8Array, StudioFailure, never>((scene) => {
      return Effect.succeed(scene);
    }),
  };
};

/**
 * Chat image downloads that always deliver the given bytes as a PNG.
 */
const createChatImages = (bytes: Uint8Array): ChatImages => {
  return {
    download: () => {
      return Effect.succeed({
        data: bytes,
        mime: PNG_MIME,
      });
    },
  };
};

/**
 * A credential vault holding the connected test key, whose writes a use case must not reach.
 */
const createCredentials = (): CredentialVault => {
  return {
    configured: Effect.succeed(true),
    /**
     * The connected test key.
     */
    get get() {
      return Effect.succeedSome(Redacted.make('test-key'));
    },
    remove: unexpected(),
    save: unexpected,
  };
};

/**
 * In-memory ports around a scripted provider and preview renderer, whose operations a test scripts and reads back
 * through `@microeinhundert/test-kit/shared/lib/scripted-operation.ts`, which records a call when its effect runs; time follows
 * Effect's Clock, so `it.effect` drives it with `TestClock`. Drafts, generations and results use the production
 * adapters over one `ScriptedBucket` and the given migrated database, so their claim, tombstone, listing and range
 * rules are the production ones.
 */
export const createPorts = (bytes: Uint8Array, database: RecordDatabase): Ports => {
  const bucket = scriptedBucket();
  const storage = new UserStorage(bucket, OWNER);
  const records = userRecords(database, OWNER);

  return {
    bucket,
    chatImages: createChatImages(bytes),
    compositions: new SqlCompositions(records),
    credentials: createCredentials(),
    erasure: new SqlUserErasure(records, storage),
    faceMask: createFaceMask(),
    favorites: new SqlGenerationFavorites(records),
    generations: scriptedGenerations(records),
    generator: createGenerator(bytes),
    groupMemberships: new SqlGenerationGroups(records),
    imageNames: new SqlImageNames(records),
    images: createImages(MutableHashMap.empty(), MutableHashMap.empty()),
    keyVerifier: {
      verify: Function.constant(Effect.void),
    },
    previewRenderer: createPreviewRenderer(),
    random: SecureRandom.make(SecureRandom.randomBytesUnsafe),
    results: new R2Results(storage, new SqlPreviewDimensions(records)),
    snapshotChoices: new SqlSnapshotChoices(records),
    snapshotCollections: new SqlSnapshotCollections(records),
    snapshotDetail: scriptedSnapshotDetail(),
    ...scriptedSnapshotFiles(),
    snapshotSearch: scriptedSnapshotSearch(),
  };
};
