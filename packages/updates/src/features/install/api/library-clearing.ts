import { Effect, FileSystem, Path, type PlatformError } from 'effect';

import { libraryFolders } from '#src/features/install/api/library-folders.ts';
import { diskReason } from '#src/features/install/model/disk-reason.ts';
import type { VersionNumber } from '#src/features/version-list/model/version.ts';

/**
 * Removes a folder with all it holds, where it exists.
 */
export const clearFolder = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem.remove(folder, {
    force: true,
    recursive: true,
  });
});

/**
 * Lets what cannot be removed stay, with a line in the debug log, for a
 * later opening to remove: the installed Version is usable either way.
 */
export const orLeft = <Requirements>(removal: Effect.Effect<void, PlatformError.PlatformError, Requirements>) => {
  return Effect.catch(removal, (error) => {
    return Effect.logDebug('library_not_cleared').pipe(
      Effect.annotateLogs({
        reason: diskReason(error),
      }),
    );
  });
};

/**
 * Removes what an interrupted attempt has unpacked and what is
 * left of an interrupted removal, which nothing goes on with.
 */
export const clearInterrupted = Effect.fn('clearInterrupted')(function* () {
  const { removing, unpacking } = yield* libraryFolders;

  yield* clearFolder(unpacking);
  yield* clearFolder(removing);
}, orLeft);

/**
 * Removes what downloads leave behind, once nothing goes on with any of them.
 */
export const clearDownloads = Effect.fn('clearDownloads')(function* () {
  const { archives, unpacking } = yield* libraryFolders;

  yield* clearFolder(archives);
  yield* clearFolder(unpacking);
}, orLeft);

/**
 * Removes an installed Version. It leaves its place in one step first, so that an
 * interruption never leaves a half of it there that would be taken for a whole one.
 */
const removeVersion = Effect.fnUntraced(function* (version: VersionNumber) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { removing, versions } = yield* libraryFolders;
  const leaving = path.join(removing, version);

  yield* clearFolder(leaving);
  yield* fileSystem.makeDirectory(removing, {
    recursive: true,
  });
  yield* fileSystem.rename(path.join(versions, version), leaving);
  yield* clearFolder(removing);
}, orLeft);

/**
 * Removes installed Versions, one after the other. One that cannot be removed stays and holds up none of the others.
 */
export const removeVersions = Effect.fn('removeVersions')(function* (versions: readonly VersionNumber[]) {
  yield* Effect.forEach(versions, removeVersion, {
    concurrency: 1,
    discard: true,
  });
});
