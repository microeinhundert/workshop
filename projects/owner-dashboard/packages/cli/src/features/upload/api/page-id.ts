import { Config, Effect, FileSystem, Path, Schema, String } from 'effect';

import { UploadRefused } from '#src/features/upload/model/upload-failures.ts';
import { PageIdSchema } from '#src/features/upload/model/upload.ts';

/**
 * Where the addresses stand, below the home folder: outside the repository, which is public.
 */
const ADDRESS_FOLDER = '.config/owner-dashboard';

/**
 * Reads the ID of a page.
 */
const decodePageId = Schema.decodeEffect(PageIdSchema);

/**
 * The ID of the owner's page or of the trial page, from its file on this machine. The message of a
 * refusal never holds what the file says, since it may end up in a log.
 */
export const pageIdOf = Effect.fn('pageIdOf')(function* (page: 'page' | 'trial-page') {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const home = yield* Config.String('HOME').pipe(
    Effect.mapError((cause) => {
      return UploadRefused.make({
        cause,
        message: 'The variable HOME is not set, so the address of the page cannot be found.',
      });
    }),
  );

  const file = path.join(home, ADDRESS_FOLDER, page);

  const text = yield* fileSystem.readFileString(file).pipe(
    Effect.mapError((cause) => {
      return UploadRefused.make({
        cause,
        message: `The address of the page is missing. Write the ID of the artifact, and nothing else, into ${file}.`,
      });
    }),
  );

  return yield* decodePageId(String.trim(text)).pipe(
    Effect.mapError((cause) => {
      return UploadRefused.make({
        cause,
        message: `${file} does not hold the ID of an artifact. It is the UUID that the tool list_artifacts gives as slug.`,
      });
    }),
  );
});
