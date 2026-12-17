import { Array, Effect, FileSystem, Match, Path, type PlatformError, Predicate, String } from 'effect';

import { isUnpackagedName, type PackageEntry, type PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
import { failedWith } from '#src/shared/model/validation-failures.ts';

/**
 * Where an entry is read from: the plugin folder on disk and the entry's package path below it, with forward slashes.
 */
interface EntrySite {
  readonly relative: string;
  readonly root: string;
}

/**
 * What reading an entry needs from the platform.
 */
type ReadingServices = FileSystem.FileSystem | Path.Path;

/**
 * The package path of a child entry: its name below the folder, or the name alone at the plugin's root.
 */
const childPath = (folder: string, name: string) => {
  if (String.isEmpty(folder)) {
    return name;
  }

  return `${folder}/${name}`;
};

/**
 * Reads the children of a folder of the plugin, the plugin's root included, in name order, leaving out file metadata
 * and installed dependencies.
 */
const readChildren = Effect.fnUntraced(function* (
  site: EntrySite,
  readEntry: (child: EntrySite) => Effect.Effect<readonly PackageEntry[], PlatformError.PlatformError, ReadingServices>,
): Effect.fn.Return<readonly PackageEntry[], PlatformError.PlatformError, ReadingServices> {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const names = yield* fileSystem.readDirectory(path.join(site.root, site.relative));

  const listed = Array.filter(Array.sort(names, String.Order), Predicate.not(isUnpackagedName));

  const children = yield* Effect.forEach(
    listed,
    (name) => {
      return readEntry({
        relative: childPath(site.relative, name),
        root: site.root,
      });
    },
    {
      concurrency: 1,
    },
  );

  return Array.flatten(children);
});

/**
 * Reads a folder below the plugin and everything below it.
 */
const readFolder = Effect.fnUntraced(function* (
  site: EntrySite,
  readEntry: (child: EntrySite) => Effect.Effect<readonly PackageEntry[], PlatformError.PlatformError, ReadingServices>,
): Effect.fn.Return<readonly PackageEntry[], PlatformError.PlatformError, ReadingServices> {
  const children = yield* readChildren(site, readEntry);

  return [
    {
      path: site.relative,
      type: 'directory',
    },
    ...children,
  ];
});

/**
 * An entry that holds no bytes and nothing below it: a symbolic link or a special file.
 */
const leafEntries = (site: EntrySite, type: 'other' | 'symlink'): readonly PackageEntry[] => {
  return [
    {
      path: site.relative,
      type,
    },
  ];
};

/**
 * Reads a regular file with its bytes.
 */
const readFile = Effect.fnUntraced(function* (site: EntrySite): Effect.fn.Return<readonly PackageEntry[], PlatformError.PlatformError, ReadingServices> {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const bytes = yield* fileSystem.readFile(path.join(site.root, site.relative));

  return [
    {
      bytes,
      path: site.relative,
      type: 'file',
    },
  ];
});

/**
 * Reads one entry and, for a folder, everything below it. A symbolic link is recorded, never followed, so nothing
 * outside the plugin is read through it.
 */
const readEntry = Effect.fnUntraced(function* (site: EntrySite): Effect.fn.Return<readonly PackageEntry[], PlatformError.PlatformError, ReadingServices> {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const information = yield* fileSystem.lstat(path.join(site.root, site.relative));

  return yield* Match.value(information.type).pipe(
    Match.when('Directory', () => {
      return readFolder(site, readEntry);
    }),
    Match.when('File', () => {
      return readFile(site);
    }),
    Match.when('SymbolicLink', () => {
      return Effect.succeed(leafEntries(site, 'symlink'));
    }),
    Match.orElse(() => {
      return Effect.succeed(leafEntries(site, 'other'));
    }),
  );
});

/**
 * Reads a plugin folder once: every entry at its package path and every file with its bytes, leaving out file metadata
 * and installed dependencies, and without following a symbolic link. Which of the entries a platform packages is the
 * platform's to say.
 */
export const readPlugin = Effect.fn('readPlugin')(
  function* (directory: string): Effect.fn.Return<PluginSnapshot, PlatformError.PlatformError, ReadingServices> {
    const path = yield* Path.Path;

    const entries = yield* readChildren(
      {
        relative: String.empty,
        root: path.resolve(directory),
      },
      readEntry,
    );

    return {
      entries,
    };
  },
  Effect.catchTag('PlatformError', failedWith('Could not read plugin')),
);
