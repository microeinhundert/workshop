import { Context, Effect, Layer, Number, Option } from 'effect';

import { GenerationAccess } from '@/features/generations/lib/generation-access';
import { saveLiveRecord } from '@/features/generations/lib/live-records';
import { type DerivedFile, derivedFileRef, DerivedFileSchema } from '@/features/generations/model/derived-file';
import type { Generation } from '@/features/generations/model/generation';
import { requireStoredResult } from '@/features/generations/model/stored-result-guard';
import { domain } from '@/shared/lib/domain-effect';
import { textOr } from '@/shared/lib/text';
import type { GenerationRef } from '@/shared/model/identity';
import { Results, type ResultStore } from '@/shared/model/result-store';
import type { AssetMetadata, RangeImageSource } from '@/shared/model/stored-asset';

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

    const found = yield* results.get(ref, { length: Number.min(length, asset.size - offset), offset });

    const part = yield* domain(() => {
      return requireStoredResult(found);
    });

    return yield* part.readBytes;
  });

  return { read, size: asset.size };
};

/**
 * A finished generation with its stored original: the original's size and type, ranged reads of its bytes and the
 * whole original for delivery.
 */
const readyResult = (results: ResultStore, generation: Generation, asset: AssetMetadata) => {
  const original = Effect.flatMap(results.get(generation.ref), (found) => {
    return domain(() => {
      return requireStoredResult(found);
    });
  });

  return { asset, bytes: rangeSource(results, generation.ref, asset), generation, original };
};

/**
 * A finished generation with its stored original.
 */
export type ReadyResult = ReturnType<typeof readyResult>;

/**
 * Describes a ready generation and its stored image, the response shape clients use to fetch the result.
 */
export const resultDescriptor = ({ asset, generation }: ReadyResult) => {
  return {
    draft_id: generation.ref.draftId,
    id: generation.ref.requestId,
    resolution: generation.resolution,
    result: {
      available: true,
      fetch_url: textOr(generation.result_source_url, null),
      mime: asset.mime,
      size_bytes: asset.size,
    },
    status: 'Ready' as const,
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
 * Confirms that the generation of a freshly written file still exists, failing as not found when it was deleted: an
 * original saves the generation record that points at it, a preview or its dimensions re-check generation access.
 */
const confirmOwner = (generationAccess: (typeof GenerationAccess)['Service']) => {
  /**
   * Re-checks access to the generation a cached file belongs to.
   */
  const confirmAccess = ({ ref }: { readonly ref: GenerationRef }) => {
    return Effect.asVoid(generationAccess.generation(ref));
  };

  return DerivedFileSchema.match({
    Original: ({ generation }) => {
      return saveLiveRecord(generation);
    },
    Preview: confirmAccess,
    PreviewInfo: confirmAccess,
  });
};

/**
 * Builds the stored result module on generation access.
 */
const make = Effect.gen(function* () {
  const generationAccess = yield* GenerationAccess;
  const confirm = confirmOwner(generationAccess);

  /**
   * An accessible generation with its stored result, absent while it is not ready or its original is not stored.
   */
  const lookup = Effect.fn('StoredResult.lookup')(function* (ref: GenerationRef) {
    const generation = yield* generationAccess.generation(ref);
    const result = yield* findReadyResult(generation);

    return { generation, result };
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

  /**
   * Stores a derived file unless its generation was deleted meanwhile: the file is written first, then the
   * generation is confirmed, and a deletion found by that check purges what was stored and fails as not found.
   */
  const store = Effect.fn('StoredResult.store')(function* (file: DerivedFile) {
    const results = yield* Results;
    yield* writeFile(results)(file);
    yield* confirm(file).pipe(
      Effect.tapErrorTag('NotFoundError', () => {
        return results.remove(derivedFileRef(file));
      }),
    );
  });

  return { lookup, ready, store };
});

/**
 * The stored original of a finished generation and the files derived from it: answers, after checking access, whether a
 * generation has a ready result, reads it in ranges, and stores originals and previews only while their generation
 * exists.
 */
export class StoredResult extends Context.Service<StoredResult, Effect.Success<typeof make>>()('flux-person-compose-studio/features/generations/lib/stored-result/StoredResult') {
  static readonly layer = Layer.effect(StoredResult, make);
}
