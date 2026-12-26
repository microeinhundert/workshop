import { Effect, Path, type PlatformError } from 'effect';

import { LibraryUnusable } from '#src/features/install/model/install-failures.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';

/**
 * Where the Launcher keeps the Stages and the archives they come in.
 */
export const libraryFolders = Effect.gen(function* () {
  const path = yield* Path.Path;
  const launcherFolder = yield* LauncherFolder;
  const root = path.join(launcherFolder, 'stage');

  return {
    /**
     * Where an archive arrives, in a file named by its hash, so that another archive never goes on in it.
     */
    archives: path.join(root, 'archives'),
    /**
     * Where a Stage is unpacked before it takes its place among the installed ones.
     */
    unpacking: path.join(root, 'unpacking'),
    /**
     * The installed Stages, each in a folder named by its version.
     */
    versions: path.join(root, 'versions'),
  };
});

/**
 * Turns a failure of the file system into the one the Launcher shows, and leaves every other failure as it is.
 */
export const orUnusable = <Value, Failure, Requirements>(use: Effect.Effect<Value, Failure | PlatformError.PlatformError, Requirements>) => {
  return Effect.catchTag(use, 'PlatformError', (cause) => {
    return Effect.fail(
      LibraryUnusable.make({
        cause,
      }),
    );
  });
};
