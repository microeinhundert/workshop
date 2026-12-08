import { HtmlFiles } from '@effect/ui/html';
import { Array, Duration, Effect } from 'effect';
import { HttpClient, HttpClientResponse } from 'effect/http';

import { downloadFileName } from '#src/features/results/model/image-selection.ts';
import { generationKey } from '#src/features/results/model/viewer-image.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import type { ImageKey } from '#src/shared/model/image-key.ts';
import { FileRoute } from '#src/shared/model/routes/file-route.ts';

/**
 * The type a download that told none is saved as.
 */
const UNKNOWN_TYPE = 'application/octet-stream';

/**
 * How long one image may take to be read and handed over: a download that stalls past it counts as one that failed, so
 * it cannot keep the selection busy for good.
 */
const DOWNLOAD_TIMEOUT = Duration.seconds(60);

/**
 * Asks the browser to save the original of a generation: it reads its download from the Worker and hands the bytes
 * over as a file, named after the generation, which the browser saves without leaving the page.
 */
const downloadImage = Effect.fn('downloadImage')(function* (generation: GenerationRef) {
  const answer = yield* HttpClient.get(
    FileRoute.print(
      FileRoute.Download({
        params: generation,
      }),
    ),
  );

  const response = yield* HttpClientResponse.filterStatusOk(answer);
  const type = response.headers['content-type'] ?? UNKNOWN_TYPE;
  const bytes = yield* response.arrayBuffer;

  yield* HtmlFiles.download(
    new File([bytes], downloadFileName(generation, type), {
      type,
    }),
  );
});

/**
 * Saves the originals of the generations one after the other, so the browser takes each as a download of its own and
 * a Worker never answers more than one at a time, and answers with the keys of the images that could not be saved: one
 * that fails does not stop the others.
 */
export const downloadImages = (generations: readonly GenerationRef[]) => {
  return Effect.forEach(
    generations,
    (generation) => {
      return downloadImage(generation).pipe(
        Effect.timeout(DOWNLOAD_TIMEOUT),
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
