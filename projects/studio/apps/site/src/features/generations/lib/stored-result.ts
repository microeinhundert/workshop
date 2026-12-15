import { Context, Effect, Function, Layer, Number, Option, Predicate, Struct } from 'effect';

import { GenerationAccess } from '#src/features/generations/lib/generation-access.ts';
import { saveLiveGeneration } from '#src/features/generations/lib/live-records.ts';
import { type DerivedFile, DerivedFileSchema } from '#src/features/generations/model/derived-file.ts';
import { Generations } from '#src/features/generations/model/generation-repository.ts';
import type { UnlinkedStoredResult } from '#src/features/generations/model/generation-views.ts';
import type { Generation } from '#src/features/generations/model/generation.ts';
import type { StandingRecord } from '#src/features/generations/model/save-outcome.ts';
import { requireStoredResult } from '#src/features/generations/model/stored-result-guard.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { ignoreLogged, logFailure } from '#src/shared/lib/logged-failures.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import { Results, type ResultStore } from '#src/shared/model/result-store.ts';
import { sceneCreditField } from '#src/shared/model/scene-credit.ts';
import { ASSET_TYPE_AND_SIZE_KEYS, type AssetMetadata, type RangeImageSource, type StoredAsset } from '#src/shared/model/stored-asset.ts';
import type { StudioFailure } from '#src/shared/model/studio-failures.ts';

/**
 * Exposes a stored original as a ranged byte source: each read is clamped to the end of the original, and a read at
 * or past the end yields no bytes.
 */
const rangeSource = (results: ResultStore, ref: GenerationRef, asset: AssetMetadata): RangeImageSource => {
  /**
   * Reads up to `length` bytes from `offset`.
   */
  const read = Effect.fnUntraced(function* (offset: number, length: number) {
    if (offset >= asset.size || length === 0) {
      return new Uint8Array();
    }

    const found = yield* results.get(ref, {
      length: Number.min(length, asset.size - offset),
      offset,
    });

    const part = yield* domain(() => {
      return requireStoredResult(found);
    });

    return yield* part.readBytes;
  });

  return {
    read,
    size: asset.size,
  };
};

/**
 * A finished generation with its stored original: the original's size and type, ranged reads of its bytes and the
 * whole original for delivery.
 */
export interface ReadyResult {
  readonly asset: AssetMetadata;
  readonly bytes: RangeImageSource;
  readonly generation: Generation;
  readonly original: Effect.Effect<StoredAsset, StudioFailure>;
}

/**
 * Pairs a finished generation with its stored original.
 */
const readyResult = (results: ResultStore, generation: Generation, asset: AssetMetadata): ReadyResult => {
  const original = Effect.flatMap(results.get(generation.ref), (found) => {
    return domain(() => {
      return requireStoredResult(found);
    });
  });

  return {
    asset,
    bytes: rangeSource(results, generation.ref, asset),
    generation,
    original,
  };
};

/**
 * Describes a ready generation and its stored image, the response shape clients use to fetch the result.
 */
export const resultDescriptor = ({ asset, generation }: ReadyResult): UnlinkedStoredResult => {
  return {
    ...Struct.pick(generation, ['draftId', 'requestId', 'resolution', 'resultSourceUrl']),
    result: {
      ...Struct.pick(asset, ASSET_TYPE_AND_SIZE_KEYS),
      available: true,
    },
    status: 'Ready',
    ...sceneCreditField(generation.input?.scene),
  };
};

/**
 * Writes a derived file to result storage.
 */
const writeFile = (results: ResultStore) => {
  return DerivedFileSchema.match({
    Original: ({ generation, image }) => {
      return results.put(generation.ref, image);
    },
    Preview: ({ image, key, ref }) => {
      return results.putPreview(ref, key, image);
    },
    PreviewInfo: ({ dimensions, ref, version }) => {
      return results.savePreviewInfo(ref, version, dimensions);
    },
  });
};

/**
 * The stored result of a generation, or none while it is not ready or its original is not stored.
 */
const findReadyResult = Effect.fnUntraced(function* (generation: Generation) {
  if (!generation.isReady) {
    return Option.none();
  }

  const results = yield* Results;
  const asset = yield* results.head(generation.ref);

  return Option.map(asset, (stored) => {
    return readyResult(results, generation, stored);
  });
});

/**
 * Confirms that the generation of a freshly written file still exists and answers it as it stands, with whether the
 * confirmation wrote its record, failing as not found when it was deleted: an original saves the generation record
 * that points at it, a preview or its dimensions re-check generation access and write no record.
 */
const confirmOwner = (generationAccess: (typeof GenerationAccess)['Service']) => {
  /**
   * Re-checks access to the generation a cached file belongs to.
   */
  const confirmAccess = ({ ref }: { readonly ref: GenerationRef }) => {
    return Effect.map(generationAccess.generation(ref), (record): StandingRecord<Generation> => {
      return {
        isWritten: false,
        record,
      };
    });
  };

  return DerivedFileSchema.match({
    Original: ({ generation }) => {
      return saveLiveGeneration(generation);
    },
    Preview: confirmAccess,
    PreviewInfo: confirmAccess,
  });
};

/**
 * Removes what a derived file stored: an original with its previews, a preview or its dimensions with the previews
 * alone, so the purge of a preview never takes the original of a finished generation.
 */
const purge = (results: ResultStore) => {
  return DerivedFileSchema.match({
    Original: ({ generation }) => {
      return results.remove(generation.ref);
    },
    Preview: ({ ref }) => {
      return results.removePreviews(ref);
    },
    PreviewInfo: ({ ref }) => {
      return results.removePreviews(ref);
    },
  });
};

/**
 * Purges what a derived file stored as a best effort: a purge that fails is logged as `derived_file_unpurged` and the
 * failure that led to it stays the answer.
 */
const purgeQuietly = (purgeFile: Effect.Effect<void, StudioFailure>) => {
  return purgeFile.pipe(ignoreLogged(Effect.logWarning('derived_file_unpurged')));
};

/**
 * Whether a read of a generation found it gone: no record stands, or only the tombstone of a deletion.
 */
const isRecordGone = (
  record: Option.Option<{
    readonly isDeleted: boolean;
  }>,
) => {
  return Option.match(record, {
    onNone: Function.constant(true),
    onSome: ({ isDeleted }) => {
      return isDeleted;
    },
  });
};

/**
 * Purges what a derived file stored after its record could not be saved or confirmed for a reason other than a
 * deletion: an original goes only when a read confirms that no record or only a deletion tombstone stands. Any other
 * record keeps it, as does a record that cannot be read: a check that stored the same original side by side may save
 * the result that points at it after this read, so a purge could take the file of a ready record for good. A kept
 * original beside a record that never becomes ready is removed by the deletion or the erasure of its generation
 * (`results.remove(ref)`, the removal of the user's files); a preview stays for the next request.
 */
const purgeAfterFailure = (results: ResultStore) => {
  return DerivedFileSchema.match({
    Original: Effect.fnUntraced(function* ({ generation }) {
      const generations = yield* Generations;

      const standing = yield* generations.get(generation.ref).pipe(
        Effect.tapError(
          logFailure(
            Effect.logWarning('derived_file_kept_unconfirmed').pipe(
              Effect.annotateLogs({
                requestId: generation.requestId,
              }),
            ),
          ),
        ),
        Effect.option,
      );

      if (Option.exists(standing, isRecordGone)) {
        yield* purgeQuietly(results.remove(generation.ref));
      }
    }),
    Preview: Function.constant(Effect.void),
    PreviewInfo: Function.constant(Effect.void),
  });
};

/**
 * Builds the operation that stores a derived file only while its generation has a result: the file is written first,
 * then the generation is confirmed and answered as it stands, with whether the confirmation wrote its record. A
 * deletion found by that check purges what was stored and fails as not found, so no file stays without the record that
 * points at it; an original whose record could not be saved otherwise (a storage failure) is purged only when a fresh
 * read of its record finds it gone (no row, or a tombstone): a record that stands, pending or ready, and a read that
 * fails keep it, and a preview stays for the next request. A generation that stands without a result has what was
 * stored purged too, with a `derived_file_discarded` warning, and a purge that fails there is logged as
 * `derived_file_unpurged` while the store still answers the generation as it stands. The write, the confirmation and
 * the purge are one uninterruptible region, so no caller, a preview request that nothing else masks included, can be
 * interrupted between the write and the confirmation and leave a file without its record.
 */
const storeOperation = (generationAccess: (typeof GenerationAccess)['Service']) => {
  const confirm = confirmOwner(generationAccess);

  return Effect.fn('StoredResult.store')(function* (file: DerivedFile) {
    const results = yield* Results;
    yield* writeFile(results)(file);

    const owner = yield* confirm(file).pipe(
      Effect.tapError((failure) => {
        if (Predicate.isTagged(failure, 'NotFoundError')) {
          return purgeQuietly(purge(results)(file));
        }

        return purgeAfterFailure(results)(file);
      }),
    );

    if (!owner.record.isReady) {
      yield* Effect.logWarning('derived_file_discarded').pipe(
        Effect.annotateLogs({
          file: file._tag,
          requestId: owner.record.requestId,
          status: owner.record.status,
        }),
      );
      yield* purgeQuietly(purge(results)(file));
    }

    return owner;
  }, Effect.uninterruptible);
};

/**
 * Builds the stored result module on generation access.
 */
const make = Effect.gen(function* () {
  const generationAccess = yield* GenerationAccess;

  /**
   * An accessible generation with its stored result, absent while it is not ready or its original is not stored.
   */
  const lookup = Effect.fn('StoredResult.lookup')(function* (ref: GenerationRef) {
    const generation = yield* generationAccess.generation(ref);
    const result = yield* findReadyResult(generation);

    return {
      generation,
      result,
    };
  });

  /**
   * The stored result of a generation the user may access, failing until it is ready and its original is stored.
   */
  const ready = Effect.fn('StoredResult.ready')(function* (ref: GenerationRef) {
    const { generation, result } = yield* lookup(ref);
    yield* domain(() => {
      return generation.requireReady();
    });

    return yield* domain(() => {
      return requireStoredResult(result);
    });
  });

  const store = storeOperation(generationAccess);

  return {
    lookup,
    ready,
    store,
  };
});

/**
 * The stored original of a finished generation and the files derived from it: answers, after checking access, whether a
 * generation has a ready result, reads it in ranges, and stores originals and previews only while their generation
 * exists.
 */
export class StoredResult extends Context.Service<StoredResult>()('@microeinhundert/studio-site/features/generations/lib/stored-result/StoredResult', {
  make,
}) {
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
