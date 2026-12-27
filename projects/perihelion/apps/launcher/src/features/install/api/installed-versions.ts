import { absentWhenMissing, absentWhenUnreadable } from '@microeinhundert/effect-kit';
import { SourceFault, type Version } from '@microeinhundert/updates';
import { holdsFile, unpackArchive } from '@microeinhundert/updates/installing';
import { Array, Effect, FileSystem, Option, Path, Schema } from 'effect';

import { archiveFile, discardArchive } from '#src/features/install/api/arriving-archive.ts';
import { checkRoom } from '#src/features/install/api/disk-room.ts';
import { libraryFolders, orUnusable } from '#src/features/install/api/library-folders.ts';
import { ArchiveDamaged, DiskFull, LibraryUnusable } from '#src/features/install/model/install-failures.ts';
import { pickNewest, type VersionNeeds } from '#src/features/install/model/pick-version.ts';
import type { InstalledVersion } from '#src/features/install/model/stage-install.ts';
import { StageVersion } from '#src/features/install/model/stage-version.ts';

/**
 * The file in the folder of an installed Stage that says which Version it is. It is written once the Stage is whole.
 * Its name is older than the word Version and stays, since a Stage with a record of another name would not be found.
 */
const RECORD_FILE = 'release.json';

/**
 * The folder beside it that holds what the archive held.
 */
const CONTENT_FOLDER = 'content';

/**
 * The record of an installed Stage.
 */
const VersionRecord = Schema.fromJsonString(StageVersion);

/**
 * Reads the record of an installed Stage, none where it is of another shape, as one a later Launcher wrote may be.
 */
const decodeRecord = Schema.decodeOption(VersionRecord);

/**
 * Writes the record of an installed Stage.
 */
const encodeRecord = Schema.encodeEffect(VersionRecord);

/**
 * The Version a folder among the installed Stages holds, none where it holds no whole one.
 */
const versionIn = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* absentWhenUnreadable(fileSystem.readFileString(path.join(folder, RECORD_FILE)));
  const version = Option.flatMap(text, decodeRecord);

  if (Option.isNone(version)) {
    return Option.none();
  }

  const isWhole = yield* holdsFile(path.join(folder, CONTENT_FOLDER), version.value.executable);

  if (!isWhole) {
    return Option.none();
  }

  return version;
});

/**
 * The newest installed Stage that meets the Launcher's needs, none where there is none.
 */
export const findInstalled = Effect.fn('findInstalled')(function* (needs: VersionNeeds) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { versions } = yield* libraryFolders;
  const folders = yield* fileSystem.readDirectory(versions).pipe(absentWhenMissing, Effect.map(Option.getOrElse(Array.empty<string>)));

  const installed = yield* Effect.forEach(
    folders,
    (folder) => {
      return versionIn(path.join(versions, folder));
    },
    {
      concurrency: 1,
    },
  );

  return Option.map(pickNewest(Array.getSomes(installed), needs), ({ executable, version }): InstalledVersion => {
    return {
      executable: path.join(versions, version, CONTENT_FOLDER, executable),
      version,
    };
  });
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
 * Removes what stands where a Version is unpacked and installed: what an interrupted attempt left, and a Stage of that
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
 * unpacked Stage's room where the count says that there is enough.
 */
const ranOutOfSpace = Effect.fnUntraced(function* ({ unpackedSize }: Version) {
  yield* checkRoom(unpackedSize);

  return yield* DiskFull.make({
    missing: unpackedSize,
  });
});

/**
 * Unpacks a Version's archive into an empty folder, and checks that the program that starts the Stage is there.
 */
const unpackContent = Effect.fnUntraced(function* (version: StageVersion, folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const file = yield* archiveFile(version);

  yield* fileSystem.makeDirectory(folder, {
    recursive: true,
  });
  yield* unpackArchive(file, folder);
  const isWhole = yield* holdsFile(folder, version.executable);

  if (!isWhole) {
    return yield* ArchiveDamaged.make({
      cause: SourceFault.make({
        message: `The archive holds no ${version.executable}.`,
      }),
    });
  }
});

/**
 * Writes into a folder which Version it holds.
 */
const writeRecord = Effect.fnUntraced(function* (version: StageVersion, folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const record = yield* Effect.mapError(encodeRecord(version), (cause) => {
    return LibraryUnusable.make({
      cause,
    });
  });

  yield* fileSystem.writeFileString(path.join(folder, RECORD_FILE), record);
});

/**
 * Makes the folder of an installed Stage in the unpacking folder: what the archive holds, then the record that says
 * that it is whole.
 */
const unpackVersion = Effect.fnUntraced(function* (version: StageVersion) {
  const path = yield* Path.Path;
  const { unpacking } = yield* libraryFolders;

  yield* unpackContent(version, path.join(unpacking, CONTENT_FOLDER)).pipe(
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
  yield* writeRecord(version, unpacking);
});

/**
 * Installs a Version from its archive, once {@link makeWay} has made way for it. The Stage takes its place among the
 * installed ones in one step at the end, so an interruption never leaves a part of one there.
 */
export const installArchive = Effect.fn('installArchive')(function* (version: StageVersion) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { unpacking, versions } = yield* libraryFolders;
  const place = path.join(versions, version.version);

  yield* unpackVersion(version);
  yield* fileSystem.makeDirectory(versions, {
    recursive: true,
  });
  yield* fileSystem.rename(unpacking, place);

  const installed: InstalledVersion = {
    executable: path.join(place, CONTENT_FOLDER, version.executable),
    version: version.version,
  };

  return installed;
}, orUnusable);

/**
 * Removes what a download leaves behind once a Stage is installed. What cannot be removed stays, with a line in the
 * debug log, for the next opening to remove: the Stage is usable either way.
 */
export const clearDownloads = Effect.fn('clearDownloads')(
  function* () {
    const { archives, unpacking } = yield* libraryFolders;

    yield* clearFolder(archives);
    yield* clearFolder(unpacking);
  },
  Effect.catchTag('PlatformError', ({ reason }) => {
    return Effect.logDebug('downloads_not_cleared').pipe(
      Effect.annotateLogs({
        reason: reason._tag,
      }),
    );
  }),
);
