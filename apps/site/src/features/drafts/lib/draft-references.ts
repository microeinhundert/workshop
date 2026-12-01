import { Effect, Number, Option, Record, Ref, Result, Struct, Tuple } from 'effect';

import type { Images } from '#src/features/drafts/model/image-store.ts';
import { requireReferenceBudget } from '#src/features/drafts/model/reference-budget.ts';
import type { ReferenceImages } from '#src/features/drafts/model/reference-images.ts';
import { AGENT_PREVIEW, type PreviewSize, type ReferencePreviewRenderer } from '#src/features/drafts/model/reference-preview.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { ignoreLogged } from '#src/shared/lib/logged-failures.ts';
import type { ImageId } from '#src/shared/model/identifiers.ts';
import type { ImageReference } from '#src/shared/model/images.ts';
import type { Operation } from '#src/shared/model/operation.ts';
import { assetOfBytes, type StoredAsset } from '#src/shared/model/stored-asset.ts';
import { MissingReferenceError, PreviewUnavailableError } from '#src/shared/model/studio-failures.ts';

/**
 * The signed-in user's image store, which holds the bytes and sizes of every reference.
 */
type ImageStore = Images['Service'];

/**
 * Fails with MissingReferenceError when a reference's stored image has vanished, so the
 * user attaches it again instead of generating with a gap.
 */
const requireStoredReference = <Asset>(asset: Option.Option<Asset>): Result.Result<Asset, MissingReferenceError> => {
  return Result.fromOption(asset, () => {
    return MissingReferenceError.make({
      message: 'A saved reference image is unavailable; attach it again before generating',
    });
  });
};

/**
 * Loads the stored metadata of a referenced image and fails when the image has vanished,
 * so a draft never points at missing bytes.
 */
export const loadStoredAsset = Effect.fnUntraced(function* (images: ImageStore, reference: ImageReference) {
  const found = yield* images.get(reference.id);

  return yield* domain(() => {
    return requireStoredReference(found);
  });
});

/**
 * Adds the stored sizes of the given references to an initial size, which lets an upload
 * be checked against the combined reference budget before it is stored.
 */
export const storedSize = Effect.fnUntraced(function* (images: ImageStore, entries: readonly (readonly [string, ImageReference])[], initialSize: number) {
  const sizes = yield* Effect.forEach(
    entries,
    ([, reference]) => {
      return Effect.map(loadStoredAsset(images, reference), Struct.get('size'));
    },
    {
      concurrency: 1,
    },
  );

  return Number.sumAll([initialSize, ...sizes]);
});

/**
 * Loads one role's reference with its stored asset and adds its size to the running total, failing once the
 * total exceeds the combined reference budget.
 */
const loadBudgetedReference = Effect.fnUntraced(function* (images: ImageStore, totalSize: Ref.Ref<number>, [role, reference]: readonly [string, ImageReference]) {
  const asset = yield* loadStoredAsset(images, reference);

  const loadedSize = yield* Ref.updateAndGet(totalSize, (size) => {
    return size + asset.size;
  });

  yield* domain(() => {
    return requireReferenceBudget(loadedSize);
  });

  return Tuple.make(role, {
    ...reference,
    asset,
  });
});

/**
 * Builds the operation that loads every reference of a draft with its stored asset,
 * failing as soon as the running total exceeds the combined reference budget.
 */
export const loadDraftReferences = (services: { readonly images: ImageStore }) => {
  return Effect.fn('Drafts.loadReferences')(function* (references: ReferenceImages) {
    const totalSize = yield* Ref.make(0);

    const loadedEntries = yield* Effect.forEach(
      references.entries(),
      (entry) => {
        return loadBudgetedReference(services.images, totalSize, entry);
      },
      {
        concurrency: 1,
      },
    );

    return Record.fromEntries(loadedEntries);
  });
};

/**
 * A reference of a draft loaded with its stored asset.
 */
type LoadedReference = ImageReference & {
  readonly asset: StoredAsset;
};

/**
 * What previewing a draft's references needs: the store that caches each preview beside its image and the renderer.
 */
export interface PreviewServices {
  readonly images: ImageStore;
  readonly previews: ReferencePreviewRenderer;
}

/**
 * A stored reference to preview: its image ID, and its stored original, which is read only when a preview has to be
 * rendered.
 */
export interface PreviewSource {
  readonly id: ImageId;
  readonly original: Operation<StoredAsset>;
}

/**
 * Reads a stored original whole with its media type.
 */
const readOriginal = Effect.fnUntraced(function* (original: Operation<StoredAsset>) {
  const asset = yield* original;

  return {
    data: yield* asset.readBytes,
    mime: asset.mime,
  };
});

/**
 * The failure of a preview cache that reported a preview missing, then a rendering request to have cached it, and then
 * lost it.
 */
const previewLost = () => {
  return PreviewUnavailableError.make({
    message: 'A saved reference could not be prepared for viewing. Read the draft again; do not ask for the photo again.',
  });
};

/**
 * Renders the bounded preview of a stored reference and caches it beside its image. The renderer checks the cache
 * again and reads the original once it holds the codec permit, so concurrent requests for one image render it once; a
 * request that finds the preview cached meanwhile reads it. A preview that cannot be cached is still delivered and the
 * failure logged as a warning; the next read renders it again.
 */
const renderPreview = Effect.fnUntraced(function* ({ images, previews }: PreviewServices, size: PreviewSize, { id, original }: PreviewSource) {
  const rendered = yield* previews.render(readOriginal(original), size.maxSide, Effect.map(images.getPreview(id, size.key), Option.isNone));

  if (Option.isNone(rendered)) {
    const cached = yield* images.getPreview(id, size.key);

    return yield* Effect.fromOption(cached).pipe(Effect.mapError(previewLost));
  }

  yield* images.putPreview(id, size.key, rendered.value).pipe(ignoreLogged(Effect.logWarning('reference_preview_uncached')));

  return assetOfBytes(rendered.value.data, rendered.value.mime);
});

/**
 * The bounded preview of one stored reference at the given size: the cached one, or one rendered now.
 */
export const previewAsset = Effect.fnUntraced(function* (services: PreviewServices, size: PreviewSize, source: PreviewSource) {
  const cached = yield* services.images.getPreview(source.id, size.key);

  return yield* Option.match(cached, {
    onNone: () => {
      return renderPreview(services, size, source);
    },
    onSome: Effect.succeed,
  });
});

/**
 * Replaces one loaded reference's stored asset with the bounded preview an agent looks at.
 */
const previewReference = Effect.fnUntraced(function* (services: PreviewServices, [role, reference]: readonly [string, LoadedReference]) {
  const asset = yield* previewAsset(services, AGENT_PREVIEW, {
    id: reference.id,
    original: Effect.succeed(reference.asset),
  });

  return Tuple.make(role, {
    ...reference,
    asset,
  });
});

/**
 * Builds the operation that replaces the stored asset of every loaded reference with its bounded preview, one at a
 * time to bound memory use.
 */
export const previewDraftReferences = (services: PreviewServices) => {
  return Effect.fn('Drafts.previewReferences')(function* (references: { readonly [key: string]: LoadedReference }) {
    const previewed = yield* Effect.forEach(
      Record.toEntries(references),
      (entry) => {
        return previewReference(services, entry);
      },
      {
        concurrency: 1,
      },
    );

    return Record.fromEntries(previewed);
  });
};
