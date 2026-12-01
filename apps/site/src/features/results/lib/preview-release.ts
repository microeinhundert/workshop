import { Effect, Predicate } from 'effect';

import type { StoredAsset } from '#src/shared/model/stored-asset.ts';
import { PreviewUnavailableError } from '#src/shared/model/studio-failures.ts';

/**
 * Releases the opened preview stream after delivery, rejection or interruption; a preview held in memory has nothing
 * to release, and a stream that cannot be cancelled has nothing left to free.
 */
export const releasePreview = (asset: StoredAsset) => {
  if (Predicate.isUint8Array(asset.body)) {
    return Effect.void;
  }

  const body = asset.body;

  return Effect.tryPromise({
    catch: (cause) => {
      return PreviewUnavailableError.make({
        cause,
        message: 'The preview stream could not be released.',
      });
    },
    try: () => {
      return body.cancel();
    },
  }).pipe(Effect.ignore);
};

/**
 * Uses the preview a render opens and releases it however the use ends. Both the render and the use stay interruptible,
 * so an abandoned request stops reading and frees the codec permit; only the hand-off between them is masked, so an
 * interruption never leaves an opened preview unreleased.
 */
export const withPreview = <Failure, Requirements, Used, UseFailure, UseRequirements>(render: Effect.Effect<StoredAsset, Failure, Requirements>, use: (asset: StoredAsset) => Effect.Effect<Used, UseFailure, UseRequirements>) => {
  return Effect.uninterruptibleMask((restore) => {
    return Effect.flatMap(restore(render), (asset) => {
      return restore(use(asset)).pipe(Effect.ensuring(releasePreview(asset)));
    });
  });
};
