import { Array, Effect, FileSystem, Function, Match, Path, type PlatformError, Predicate, String } from 'effect';

import { isUnpackagedName, PACKAGE_ROOTS, type PackageEntry, type PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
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
 * Reads the entries of a folder below the plugin, in name order, leaving out file metadata and workspace tooling.
 */
const readFolder = Effect.fnUntraced(function* (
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
        relative: `${site.relative}/${name}`,
        root: site.root,
      });
    },
    {
      concurrency: 1,
    },
  );

  return [
    {
      path: site.relative,
      type: 'directory',
    },
    ...Array.flatten(children),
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
 * Reads one of the paths the host reads from a plugin's root, or nothing when the plugin does not have it.
 */
const readRoot = (root: string, relative: string) => {
  return readEntry({
    relative,
    root,
  }).pipe(Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeed(Array.empty<PackageEntry>()))));
};

/**
 * Reads what a plugin folder packages, once: the manifests and the folders of skills and assets, every entry at its
 * package path and every file with its bytes, without following a symbolic link or reading workspace files beside them.
 */
export const readPlugin = Effect.fn('readPlugin')(
  function* (directory: string): Effect.fn.Return<PluginSnapshot, PlatformError.PlatformError, ReadingServices> {
    const path = yield* Path.Path;
    const root = path.resolve(directory);

    const entries = yield* Effect.forEach(
      PACKAGE_ROOTS,
      (relative) => {
        return readRoot(root, relative);
      },
      {
        concurrency: 1,
      },
    );

    return {
      entries: Array.flatten(entries),
    };
  },
  Effect.catchTag('PlatformError', failedWith('Could not read plugin')),
);
