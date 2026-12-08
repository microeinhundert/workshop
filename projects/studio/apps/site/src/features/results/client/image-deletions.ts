import { Array, Duration, Effect } from 'effect';

import { generationKey } from '#src/features/results/model/viewer-image.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import type { ImageKey } from '#src/shared/model/image-key.ts';

/**
 * How long one image may take to be deleted: a deletion that stalls past it counts as one that failed, so it cannot
 * keep the selection busy for good. The deletion may still finish on the server, and the listing it invalidates shows
 * it once it is fetched again.
 */
const DELETION_TIMEOUT = Duration.seconds(30);

/**
 * Deletes the generations one after the other with the deletion given, and answers with the keys of the images that
 * could not be deleted: one that fails or stalls does not stop the others.
 */
export const deleteImages = <Failure, Requirements>(generations: readonly GenerationRef[], remove: (generation: GenerationRef) => Effect.Effect<unknown, Failure, Requirements>) => {
  return Effect.forEach(
    generations,
    (generation) => {
      return remove(generation).pipe(
        Effect.timeout(DELETION_TIMEOUT),
        Effect.as(Array.empty<ImageKey>()),
        Effect.orElseSucceed(() => {
          return [generationKey(generation)];
        }),
      );
    },
    {
      concurrency: 1,
    },
  ).pipe(Effect.map(Array.flatten));
};
