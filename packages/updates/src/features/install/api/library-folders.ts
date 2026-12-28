import { Effect, Path, type PlatformError } from 'effect';

import { LibraryUnusable } from '#src/features/install/model/install-failures.ts';
import { LibraryFolder } from '#src/features/install/model/library-folder.ts';

/**
 * Where the Versions of a product and the archives they come in are kept.
 */
export const libraryFolders = Effect.gen(function* () {
  const path = yield* Path.Path;
  const libraryFolder = yield* LibraryFolder;

  return {
    /**
     * The file that keeps the number of the last accepted Version list. It is apart from the history, which a person
     * may delete to have a refused Version tried again: that must not bring an older list back.
     */
    acceptedList: path.join(libraryFolder, 'accepted-list.json'),
    /**
     * Where an archive arrives, in a file named by its hash, so that another archive never goes on in it.
     */
    archives: path.join(libraryFolder, 'archives'),
    /**
     * The file that keeps what is known of the Versions beyond which ones are there.
     */
    history: path.join(libraryFolder, 'history.json'),
    /**
     * Where the copy of an app that moves is made and checked before it takes its place among the apps.
     */
    moving: path.join(libraryFolder, 'moving'),
    /**
     * Where a Version is moved before it is removed, so that no half of one is left among the installed ones.
     */
    removing: path.join(libraryFolder, 'removing'),
    /**
     * Where a Version is unpacked before it takes its place among the installed ones.
     */
    unpacking: path.join(libraryFolder, 'unpacking'),
    /**
     * The installed Versions, each in a folder named by its number.
     */
    versions: path.join(libraryFolder, 'versions'),
  };
});

/**
 * Turns a failure of the file system into the one an installation ends with, and leaves every other failure as it is.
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
