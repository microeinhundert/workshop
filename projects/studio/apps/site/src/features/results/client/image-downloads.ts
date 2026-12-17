import { HtmlFiles } from '@effect/ui/html';
import { Array, Duration, Effect } from 'effect';
import { HttpClient, HttpClientResponse } from 'effect/http';

import { savedFile } from '#src/features/results/client/image-archive.ts';
import { downloadFileName } from '#src/features/results/model/image-selection.ts';
import { generationKey } from '#src/features/results/model/viewer-image.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import { FileRoute } from '#src/shared/model/routes/file-route.ts';

/**
 * The type a download that told none is saved as.
 */
const UNKNOWN_TYPE = 'application/octet-stream';

/**
 * How long one image may take to be read: a download that stalls past it counts as one that failed, so it cannot keep
 * the selection busy for good.
 */
const DOWNLOAD_TIMEOUT = Duration.seconds(60);

/**
 * Reads the original of a generation from its download on the Worker, named after the generation, and fails with the
 * generation's key when the download fails or stalls past {@link DOWNLOAD_TIMEOUT}.
 */
const readImage = Effect.fn('ImageDownloads.readImage')(
  function* (generation: GenerationRef) {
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

    return {
      bytes: new Uint8Array(bytes),
      name: downloadFileName(generation, type),
      type,
    };
  },
  Effect.timeout(DOWNLOAD_TIMEOUT),
  (effect, generation) => {
    return Effect.mapError(effect, () => {
      return generationKey(generation);
    });
  },
);

/**
 * Reads the originals of the generations one after the other, so a Worker never answers more than one at a time, and
 * asks the browser to save them as one file, since a browser saves one download per click: the image itself when one
 * was read, one archive of them all when several were. Answers with the keys of the images that could not be read,
 * which the file leaves out: one that fails does not stop the others.
 */
export const downloadImages = Effect.fn('ImageDownloads.downloadImages')(function* (generations: readonly GenerationRef[]) {
  const [images, failed] = yield* Effect.partition(
    generations,
    (generation) => {
      return readImage(generation);
    },
    {
      concurrency: 1,
    },
  );

  if (Array.isReadonlyArrayNonEmpty(images)) {
    yield* HtmlFiles.download(savedFile(images));
  }

  return failed;
});
