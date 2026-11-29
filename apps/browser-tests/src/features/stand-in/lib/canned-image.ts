import { Effect, FileSystem } from 'effect';
import { HttpServerResponse } from 'effect/http';

import { packagePath } from '#src/shared/lib/package-paths.ts';

/**
 * The canned PNG, relative to this package's root.
 */
const CANNED_IMAGE_FILE = 'assets/canned-result.png';

/**
 * The bytes of the one image every stand-in delivers, so a recording shows the same picture on every run.
 */
export const cannedImage = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const file = yield* packagePath(CANNED_IMAGE_FILE);

  return yield* fileSystem.readFile(file);
});

/**
 * The canned image as a PNG response, which every stand-in route that delivers an image answers with.
 */
export const cannedImageResponse = Effect.map(cannedImage, (image) => {
  return HttpServerResponse.uint8Array(image, {
    contentType: 'image/png',
  });
});
