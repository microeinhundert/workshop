import { Effect, FileSystem, Path } from 'effect';
import { Url } from 'effect/http';

/**
 * The canned PNG, relative to this module.
 */
const CANNED_IMAGE_FILE = '../../assets/canned-result.png';

/**
 * The bytes of the one image every stand-in delivers, so a recording shows the same picture on every run.
 */
export const cannedImage = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const url = yield* Effect.fromResult(Url.fromString(CANNED_IMAGE_FILE, import.meta.url));
  const file = yield* path.fromFileUrl(url);

  return yield* fileSystem.readFile(file);
});
