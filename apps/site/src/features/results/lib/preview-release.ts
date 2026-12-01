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
