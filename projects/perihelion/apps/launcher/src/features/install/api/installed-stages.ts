import { absentWhenMissing, absentWhenUnreadable } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Option, Path, Schema } from 'effect';

import { holdsFile, unpackArchive } from '#src/features/install/api/archive-unpacking.ts';
import { archiveFile, discardArchive } from '#src/features/install/api/arriving-archive.ts';
import { checkRoom } from '#src/features/install/api/disk-room.ts';
import { libraryFolders, orUnusable } from '#src/features/install/api/library-folders.ts';
import { ArchiveDamaged, DiskFull, LibraryUnusable } from '#src/features/install/model/install-failures.ts';
import { pickNewest, type StageNeeds } from '#src/features/install/model/pick-release.ts';
import { SourceFault } from '#src/features/install/model/source-failures.ts';
import type { InstalledStage } from '#src/features/install/model/stage-install.ts';
import { StageRelease } from '#src/features/install/model/stage-release.ts';

/**
 * The file in the folder of an installed Stage that says which release it is. It is written once the Stage is whole.
 */
const RELEASE_FILE = 'release.json';

/**
 * The folder beside it that holds what the archive held.
 */
const CONTENT_FOLDER = 'content';

/**
 * The record of an installed Stage.
 */
const ReleaseRecord = Schema.fromJsonString(StageRelease);

/**
 * Reads the record of an installed Stage, none where it is of another shape, as one a later Launcher wrote may be.
 */
const decodeRecord = Schema.decodeOption(ReleaseRecord);

/**
 * Writes the record of an installed Stage.
 */
const encodeRecord = Schema.encodeEffect(ReleaseRecord);

/**
 * The release a folder among the installed Stages holds, none where it holds no whole one.
 */
const releaseIn = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* absentWhenUnreadable(fileSystem.readFileString(path.join(folder, RELEASE_FILE)));
  const release = Option.flatMap(text, decodeRecord);

  if (Option.isNone(release)) {
    return Option.none();
  }

  const isWhole = yield* holdsFile(path.join(folder, CONTENT_FOLDER), release.value.executable);

  if (!isWhole) {
    return Option.none();
  }

  return release;
});

/**
 * The newest installed Stage that meets the Launcher's needs, none where there is none.
 */
export const findInstalled = Effect.fn('findInstalled')(function* (needs: StageNeeds) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { versions } = yield* libraryFolders;
  const folders = yield* fileSystem.readDirectory(versions).pipe(absentWhenMissing, Effect.map(Option.getOrElse(Array.empty<string>)));

  const releases = yield* Effect.forEach(
    folders,
    (folder) => {
      return releaseIn(path.join(versions, folder));
    },
    {
      concurrency: 1,
    },
  );

  return Option.map(pickNewest(Array.getSomes(releases), needs), ({ executable, version }): InstalledStage => {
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
 * Removes what stands where a release is unpacked and installed: what an interrupted attempt left, and a Stage of its
 * version that is not whole, since a usable one is never downloaded again. It comes before the disk's room is counted,
 * or what an attempt is about to remove would count as taken.
 */
export const makeWay = Effect.fn('makeWay')(function* ({ version }: StageRelease) {
  const path = yield* Path.Path;
  const { unpacking, versions } = yield* libraryFolders;

  yield* clearFolder(unpacking);
  yield* clearFolder(path.join(versions, version));
}, orUnusable);

/**
 * Fails with the room that has to be freed after the disk ran full: what the count says is missing, and the whole
 * unpacked Stage's room where the count says that there is enough.
 */
const ranOutOfSpace = Effect.fnUntraced(function* ({ unpackedSize }: StageRelease) {
  yield* checkRoom(unpackedSize);

  return yield* DiskFull.make({
    missing: unpackedSize,
  });
});

/**
 * Unpacks a release's archive into an empty folder, and checks that the program that starts the Stage is there.
 */
const unpackContent = Effect.fnUntraced(function* (release: StageRelease, folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const file = yield* archiveFile(release);

  yield* fileSystem.makeDirectory(folder, {
    recursive: true,
  });
  yield* unpackArchive(file, folder);
  const isWhole = yield* holdsFile(folder, release.executable);

  if (!isWhole) {
    return yield* ArchiveDamaged.make({
      cause: SourceFault.make({
        message: `The archive holds no ${release.executable}.`,
      }),
    });
  }
});

/**
 * Writes into a folder which release it holds.
 */
const writeRecord = Effect.fnUntraced(function* (release: StageRelease, folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const record = yield* Effect.mapError(encodeRecord(release), (cause) => {
    return LibraryUnusable.make({
      cause,
    });
  });

  yield* fileSystem.writeFileString(path.join(folder, RELEASE_FILE), record);
});

/**
 * Makes the folder of an installed Stage in the unpacking folder: what the archive holds, then the record that says
 * that it is whole.
 */
const unpackStage = Effect.fnUntraced(function* (release: StageRelease) {
  const path = yield* Path.Path;
  const { unpacking } = yield* libraryFolders;

  yield* unpackContent(release, path.join(unpacking, CONTENT_FOLDER)).pipe(
    // What was unpacked goes first, so that the disk's room is counted without it.
    Effect.tapError(() => {
      return clearFolder(unpacking);
    }),
    Effect.catchTags({
      ArchiveDamaged: ({ cause }) => {
        return discardArchive(release, cause);
      },
      UnpackingRanOutOfSpace: () => {
        return ranOutOfSpace(release);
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
  yield* writeRecord(release, unpacking);
});

/**
 * Installs a release from its archive, once {@link makeWay} has made way for it. The Stage takes its place among the
 * installed ones in one step at the end, so an interruption never leaves a part of one there.
 */
export const installArchive = Effect.fn('installArchive')(function* (release: StageRelease) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { unpacking, versions } = yield* libraryFolders;
  const place = path.join(versions, release.version);

  yield* unpackStage(release);
  yield* fileSystem.makeDirectory(versions, {
    recursive: true,
  });
  yield* fileSystem.rename(unpacking, place);

  const stage: InstalledStage = {
    executable: path.join(place, CONTENT_FOLDER, release.executable),
    version: release.version,
  };

  return stage;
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
