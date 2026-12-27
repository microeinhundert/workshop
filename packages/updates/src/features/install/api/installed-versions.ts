import { absentWhenMissing } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Option, Path, type PlatformError, type Predicate } from 'effect';

import { archiveFile, discardArchive } from '#src/features/install/api/arriving-archive.ts';
import { checkRoom } from '#src/features/install/api/disk-room.ts';
import { libraryFolders, orUnusable } from '#src/features/install/api/library-folders.ts';
import type { VersionRecord } from '#src/features/install/api/version-record.ts';
import { ArchiveDamaged, DiskFull, LibraryUnusable } from '#src/features/install/model/install-failures.ts';
import { pickNewest } from '#src/features/install/model/pick-version.ts';
import type { InstalledVersion } from '#src/features/install/model/version-install.ts';
import type { Product } from '#src/features/version-list/model/product.ts';
import { SourceFault } from '#src/features/version-list/model/source-failures.ts';
import type { InnerPath, Version } from '#src/features/version-list/model/version.ts';
import { holdsFile, unpackArchive } from '#src/shared/api/archive-unpacking.ts';

/**
 * The folder in the folder of an installed Version that holds what the archive held, beside its record.
 */
const CONTENT_FOLDER = 'content';

/**
 * A product as its Versions are installed: which program starts one, and the record that says which one a folder holds.
 */
export interface StoredProduct<Listed extends Version> {
  readonly executableOf: Product<Listed>['executableOf'];
  readonly record: VersionRecord<Listed>;
}

/**
 * The Version a folder among the installed ones holds, none where it holds no whole one.
 */
const versionIn = Effect.fnUntraced(function* <Listed extends Version>({ executableOf, record }: StoredProduct<Listed>, folder: string) {
  const path = yield* Path.Path;
  const version = yield* record.read(folder);

  if (Option.isNone(version)) {
    return Option.none<Listed>();
  }

  const isWhole = yield* holdsFile(path.join(folder, CONTENT_FOLDER), executableOf(version.value));

  if (!isWhole) {
    return Option.none<Listed>();
  }

  return version;
});

/**
 * A Version as it is used once it is in its place among the installed ones.
 */
const installedAs = Effect.fnUntraced(function* <Listed extends Version>({ executableOf }: StoredProduct<Listed>, version: Listed) {
  const path = yield* Path.Path;
  const { versions } = yield* libraryFolders;

  const installed: InstalledVersion = {
    executable: path.join(versions, version.version, CONTENT_FOLDER, executableOf(version)),
    version: version.version,
  };

  return installed;
});

/**
 * The newest installed Version that fits, none where there is none.
 */
export const findInstalled = Effect.fn('findInstalled')(function* <Listed extends Version>(stored: StoredProduct<Listed>, isFitting: Predicate.Predicate<Listed>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { versions } = yield* libraryFolders;
  const folders = yield* fileSystem.readDirectory(versions).pipe(absentWhenMissing, Effect.map(Option.getOrElse(Array.empty<string>)));

  const whole = yield* Effect.forEach(
    folders,
    (folder) => {
      return versionIn(stored, path.join(versions, folder));
    },
    {
      concurrency: 1,
    },
  );

  const newest = Option.map(pickNewest(Array.getSomes(whole), isFitting), (version) => {
    return installedAs(stored, version);
  });

  return yield* Effect.transposeOption(newest);
}, orUnusable);

/**
 * Removes a folder with all it holds, where it exists.
 */
const clearFolder = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem.remove(folder, {
    force: true,
    recursive: true,
  });
});

/**
 * Removes what stands where a Version is unpacked and installed: what an interrupted attempt left, and a copy of that
 * Version that is not whole, since a usable one is never downloaded again. It comes before the disk's room is counted,
 * or what an attempt is about to remove would count as taken.
 */
export const makeWay = Effect.fn('makeWay')(function* ({ version }: Version) {
  const path = yield* Path.Path;
  const { unpacking, versions } = yield* libraryFolders;

  yield* clearFolder(unpacking);
  yield* clearFolder(path.join(versions, version));
}, orUnusable);

/**
 * Fails with the room that has to be freed after the disk ran full: what the count says is missing, and the whole
 * unpacked Version's room where the count says that there is enough.
 */
const ranOutOfSpace = Effect.fnUntraced(function* ({ unpackedSize }: Version) {
  yield* checkRoom(unpackedSize);

  return yield* DiskFull.make({
    missing: unpackedSize,
  });
});

/**
 * Unpacks a Version's archive into an empty folder, and checks that the program that starts the Version is there.
 */
const unpackContent = Effect.fnUntraced(function* (version: Version, executable: InnerPath, folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const file = yield* archiveFile(version);

  yield* fileSystem.makeDirectory(folder, {
    recursive: true,
  });
  yield* unpackArchive(file, folder);
  const isWhole = yield* holdsFile(folder, executable);

  if (!isWhole) {
    return yield* ArchiveDamaged.make({
      cause: SourceFault.make({
        message: `The archive holds no ${executable}.`,
      }),
    });
  }
});

/**
 * Unpacks a Version's archive into the unpacking folder, which is left empty of it where that fails.
 */
const unpackVersion = Effect.fnUntraced(function* (version: Version, executable: InnerPath) {
  const path = yield* Path.Path;
  const { unpacking } = yield* libraryFolders;

  yield* unpackContent(version, executable, path.join(unpacking, CONTENT_FOLDER)).pipe(
    // What was unpacked goes first, so that the disk's room is counted without it.
    Effect.tapError(() => {
      return clearFolder(unpacking);
    }),
    Effect.catchTags({
      ArchiveDamaged: ({ cause }) => {
        return discardArchive(version, cause);
      },
      UnpackingRanOutOfSpace: () => {
        return ranOutOfSpace(version);
      },
      UnpackingRefused: (cause) => {
        return discardArchive(version, cause);
      },
      UnpackingUnfinished: (cause) => {
        return Effect.fail(
          LibraryUnusable.make({
            cause,
          }),
        );
      },
    }),
  );
});

/**
 * Installs a Version from its archive, once {@link makeWay} has made way for it. Its record is written once it is
 * unpacked, and it takes its place among the installed ones in one step at the end, so an interruption never leaves a
 * part of one there.
 */
export const installArchive = Effect.fn('installArchive')(function* <Listed extends Version>(stored: StoredProduct<Listed>, version: Listed) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { unpacking, versions } = yield* libraryFolders;

  yield* unpackVersion(version, stored.executableOf(version));
  yield* stored.record.write(version, unpacking);
  yield* fileSystem.makeDirectory(versions, {
    recursive: true,
  });
  yield* fileSystem.rename(unpacking, path.join(versions, version.version));

  return yield* installedAs(stored, version);
}, orUnusable);

/**
 * Lets what cannot be removed stay, with a line in the debug log, for the next opening to remove: the installed Version
 * is usable either way.
 */
const orLeft = <Requirements>(removal: Effect.Effect<void, PlatformError.PlatformError, Requirements>) => {
  return Effect.catchTag(removal, 'PlatformError', ({ reason }) => {
    return Effect.logDebug('downloads_not_cleared').pipe(
      Effect.annotateLogs({
        reason: reason._tag,
      }),
    );
  });
};

/**
 * Removes what an interrupted attempt has unpacked, which nothing goes on with.
 */
export const clearUnpacked = Effect.fn('clearUnpacked')(function* () {
  const { unpacking } = yield* libraryFolders;

  yield* clearFolder(unpacking);
}, orLeft);

/**
 * Removes what downloads leave behind, once nothing goes on with any of them.
 */
export const clearDownloads = Effect.fn('clearDownloads')(function* () {
  const { archives, unpacking } = yield* libraryFolders;

  yield* clearFolder(archives);
  yield* clearFolder(unpacking);
}, orLeft);
