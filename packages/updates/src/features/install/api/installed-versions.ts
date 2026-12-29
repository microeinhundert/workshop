import { absentWhenMissing } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Option, Path, type Predicate, Schema, Struct } from 'effect';

import { archiveFile, discardArchive } from '#src/features/install/api/arriving-archive.ts';
import { checkRoom } from '#src/features/install/api/disk-room.ts';
import { clearFolder } from '#src/features/install/api/library-clearing.ts';
import { libraryFolders, orUnusable } from '#src/features/install/api/library-folders.ts';
import type { VersionRecord } from '#src/features/install/api/version-record.ts';
import { DiskFull, LibraryUnusable } from '#src/features/install/model/install-failures.ts';
import type { InstalledVersion } from '#src/features/install/model/version-install.ts';
import type { Product } from '#src/features/version-list/model/product.ts';
import { SourceFault } from '#src/features/version-list/model/source-failures.ts';
import { type Version, VersionNumber } from '#src/features/version-list/model/version.ts';
import { holdsFile, unpackArchive } from '#src/shared/api/archive-unpacking.ts';

/**
 * The folder in the folder of an installed Version that holds what the archive held, beside its record.
 */
const CONTENT_FOLDER = 'content';

/**
 * Whether the name of a folder is the number of a Version.
 */
const isVersionNumber = Schema.is(VersionNumber);

/**
 * A product as its Versions are installed: what one has to pass before it takes its
 * place, which program starts one, and the record that says which one a folder holds.
 */
export interface StoredProduct<Listed extends Version> {
  readonly executableOf: Product<Listed>['executableOf'];
  /**
   * Looks at what the archive of a Version held, unpacked into a folder, and refuses what is not the Version its list
   * names. It fails with a fault of the source, or where it could not look.
   */
  readonly inspect: (content: string, version: Listed) => Effect.Effect<void, LibraryUnusable | SourceFault>;
  readonly record: VersionRecord<Listed>;
}

/**
 * A folder among the installed Versions: its name, and what its
 * record says it holds, none where that says nothing readable.
 */
interface VersionFolder<Listed extends Version> {
  readonly number: VersionNumber;
  readonly recorded: Option.Option<Listed>;
}

/**
 * The folders of the installed Versions, whether they fit and are whole or not, none where nothing was ever installed.
 * What stands beside them under another name than the number its record holds is no Version, whatever it holds: a copy
 * that a person made of one would be taken for the Version itself, whose folder may be gone. A folder without a
 * readable record counts as one, or a broken installation that is never fetched again would stay for good.
 */
const versionFolders = Effect.fnUntraced(function* <Listed extends Version>({ record }: StoredProduct<Listed>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { versions } = yield* libraryFolders;
  const names = yield* fileSystem.readDirectory(versions).pipe(absentWhenMissing, Effect.map(Option.getOrElse(Array.empty<string>)));

  const folders = yield* Effect.forEach(
    Array.filter(names, isVersionNumber),
    (number) => {
      return Effect.map(record.read(path.join(versions, number)), (recorded): VersionFolder<Listed> => {
        return {
          number,
          recorded,
        };
      });
    },
    {
      concurrency: 1,
    },
  );

  return Array.filter(folders, ({ number, recorded }) => {
    return Option.isNone(recorded) || recorded.value.version === number;
  });
});

/**
 * The folder that holds what the archive of an installed Version held.
 */
export const contentFolder = Effect.fnUntraced(function* (version: VersionNumber) {
  const path = yield* Path.Path;
  const { versions } = yield* libraryFolders;

  return path.join(versions, version, CONTENT_FOLDER);
});

/**
 * A Version as it is used once it is in its place among the installed ones.
 */
const installedAs = Effect.fnUntraced(function* <Listed extends Version>({ executableOf }: StoredProduct<Listed>, version: Listed) {
  const path = yield* Path.Path;
  const content = yield* contentFolder(version.version);

  const installed: InstalledVersion = {
    executable: path.join(content, executableOf(version)),
    version: version.version,
  };

  return installed;
});

/**
 * The numbers of the installed Versions, whether they fit and are whole or not.
 */
export const installedNumbers = Effect.fn('installedNumbers')(function* <Listed extends Version>(stored: StoredProduct<Listed>) {
  const folders = yield* versionFolders(stored);

  return Array.map(folders, Struct.get('number'));
});

/**
 * The whole ones among the installed Versions, each as its record says what its list said of it.
 */
export const readInstalled = Effect.fn('readInstalled')(function* <Listed extends Version>(stored: StoredProduct<Listed>) {
  const folders = yield* versionFolders(stored);
  const recorded = Array.map(folders, Struct.get('recorded'));

  return yield* Effect.filter(
    Array.getSomes(recorded),
    Effect.fnUntraced(function* (version) {
      const content = yield* contentFolder(version.version);

      return yield* holdsFile(content, stored.executableOf(version));
    }),
    {
      concurrency: 1,
    },
  );
}, orUnusable);

/**
 * The installed Versions that fit.
 */
export const findInstalled = Effect.fn('findInstalled')(function* <Listed extends Version>(stored: StoredProduct<Listed>, isFitting: Predicate.Predicate<Listed>) {
  const whole = yield* readInstalled(stored);

  return yield* Effect.forEach(
    Array.filter(whole, isFitting),
    (version) => {
      return installedAs(stored, version);
    },
    {
      concurrency: 1,
    },
  );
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
 * Unpacks a Version's archive into an empty folder, and checks that the program
 * that starts the Version is there and whatever else its product asks of it.
 */
const unpackContent = Effect.fnUntraced(function* <Listed extends Version>({ executableOf, inspect }: StoredProduct<Listed>, version: Listed, folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const executable = executableOf(version);
  const file = yield* archiveFile(version);

  yield* fileSystem.makeDirectory(folder, {
    recursive: true,
  });
  yield* unpackArchive(file, folder);
  const isWhole = yield* holdsFile(folder, executable);

  if (!isWhole) {
    return yield* SourceFault.make({
      message: `The archive holds no ${executable}.`,
    });
  }

  yield* inspect(folder, version);
});

/**
 * Unpacks a Version's archive into the unpacking folder, which is left empty of it where that fails.
 */
const unpackVersion = Effect.fnUntraced(function* <Listed extends Version>(stored: StoredProduct<Listed>, version: Listed) {
  const path = yield* Path.Path;
  const { unpacking } = yield* libraryFolders;

  yield* unpackContent(stored, version, path.join(unpacking, CONTENT_FOLDER)).pipe(
    // What was unpacked goes first, so that the disk's room is counted without it.
    Effect.tapError(() => {
      return clearFolder(unpacking);
    }),
    Effect.catchTags({
      SourceFault: (cause) => {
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
 * Installs a Version from its archive, once {@link makeWay} has made way for it. Its
 * record is written once it is unpacked, and it takes its place among the installed
 * ones in one step at the end, so an interruption never leaves a part of one there.
 */
export const installArchive = Effect.fn('installArchive')(function* <Listed extends Version>(stored: StoredProduct<Listed>, version: Listed) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { unpacking, versions } = yield* libraryFolders;

  yield* unpackVersion(stored, version);
  yield* stored.record.write(version, unpacking);
  yield* fileSystem.makeDirectory(versions, {
    recursive: true,
  });
  yield* fileSystem.rename(unpacking, path.join(versions, version.version));

  return yield* installedAs(stored, version);
}, orUnusable);
