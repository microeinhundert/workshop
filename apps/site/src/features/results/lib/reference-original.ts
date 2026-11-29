import { Effect } from 'effect';

import type { ImageStore } from '#src/features/drafts/model/image-store.ts';
import { requireStoredReference } from '#src/features/results/model/result-references.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { releasedAssetBody } from '#src/shared/lib/released-asset-body.ts';
import type { ImageId } from '#src/shared/model/identifiers.ts';

/**
 * A reference image's stored original, failing as not found when storage no longer holds it.
 */
export const storedOriginal = Effect.fnUntraced(function* (images: ImageStore, id: ImageId) {
  const found = yield* images.get(id);

  return yield* domain(() => {
    return requireStoredReference(found);
  });
});

/**
 * The whole stored original of a reference image: nothing touches storage until the operation runs, which the renderer
 * does once it holds the codec permit. Both the fetch and the read stay interruptible, so the renderer's bound ends a
 * stalled one, and the fetched body is released however the read ends, so an interruption between the fetch and the
 * read leaves no body open.
 */
export const originalBytes = (images: ImageStore, id: ImageId) => {
  return Effect.uninterruptibleMask((restore) => {
    return Effect.flatMap(restore(storedOriginal(images, id)), (asset) => {
      return restore(asset.readBytes).pipe(Effect.ensuring(releasedAssetBody(asset)));
    });
  });
};
