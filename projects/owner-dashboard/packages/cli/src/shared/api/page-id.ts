import { Effect, FileSystem, Path, Schema, String } from 'effect';

import { dashboardFolder } from '#src/shared/api/dashboard-folder.ts';
import { CommandRefused } from '#src/shared/model/command-failures.ts';
import { PageIdSchema } from '#src/shared/model/page-id.ts';

/**
 * The file that holds the ID of the owner's page.
 */
const OWNER_PAGE_FILE = 'page';

/**
 * Reads the ID of a page.
 */
const decodePageId = Schema.decodeEffect(PageIdSchema);

/**
 * Whether this machine knows the page of the owner at all; one that does not, such as one of CI, follows no Dashboard.
 */
export const followsPage = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* dashboardFolder;

  return yield* fileSystem.exists(path.join(folder, OWNER_PAGE_FILE));
});

/**
 * The ID of the owner's page or of the trial page, from its file on this machine. The message of a
 * refusal never holds what the file says, since it may end up in a log.
 */
export const pageIdOf = Effect.fn('pageIdOf')(function* (isTrial: boolean) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const folder = yield* dashboardFolder;
  const file = path.join(folder, isTrial ? 'trial-page' : OWNER_PAGE_FILE);

  const text = yield* fileSystem.readFileString(file).pipe(
    Effect.mapError((cause) => {
      return CommandRefused.make({
        cause,
        message: `The address of the page is missing. Write the ID of the artifact, and nothing else, into ${file}.`,
      });
    }),
  );

  return yield* decodePageId(String.trim(text)).pipe(
    Effect.mapError((cause) => {
      return CommandRefused.make({
        cause,
        message: `${file} does not hold the ID of an artifact. It is the UUID that the tool list_artifacts gives as slug.`,
      });
    }),
  );
});
