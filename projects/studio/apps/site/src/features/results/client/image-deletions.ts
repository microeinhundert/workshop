import { Array, Cause, Effect, ErrorReporter } from 'effect';

import { generationKey } from '#src/features/results/model/viewer-image.ts';
import { CLIENT_DELETION_TIMEOUT } from '#src/shared/model/deletion-windows.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import type { ImageKey } from '#src/shared/model/image-key.ts';

/**
 * Deletes the generations one after the other with the deletion given, and answers with the keys of the images that
 * could not be deleted: one that fails, stalls or dies does not stop the others. A deletion that stalls past
 * `CLIENT_DELETION_TIMEOUT` counts as one that failed, so it cannot keep the selection busy for good; the server may
 * still finish it, and the listing it invalidates shows it once it is fetched again. A defect (a server defect, an exit
 * that cannot be decoded) is reported to the error reporters and counts as a failure too.
 */
export const deleteImages = <Failure, Requirements>(generations: readonly GenerationRef[], remove: (generation: GenerationRef) => Effect.Effect<unknown, Failure, Requirements>) => {
  return Effect.forEach(
    generations,
    (generation) => {
      return remove(generation).pipe(
        Effect.timeout(CLIENT_DELETION_TIMEOUT),
        Effect.as(Array.empty<ImageKey>()),
        Effect.orElseSucceed(() => {
          return [generationKey(generation)];
        }),
        Effect.catchDefect((defect) => {
          return Effect.andThen(ErrorReporter.report(Cause.die(defect)), Effect.succeed([generationKey(generation)]));
        }),
      );
    },
    {
      concurrency: 1,
    },
  ).pipe(Effect.map(Array.flatten));
};
