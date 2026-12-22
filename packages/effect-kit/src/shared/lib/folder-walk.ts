// @node-only: Tools walk folders of the local file system.
import { Array, Effect, FileSystem, Function, Path, type PlatformError, type Predicate, String } from 'effect';

/**
 * How many folders are listed, and how many entries of a folder looked at, at once.
 */
const READS_AT_ONCE = 8;

/**
 * An entry of a folder with its own type: the listing's, and where the listing cannot tell (`Unknown`), that of one
 * `lstat`.
 */
const typedEntry = Effect.fnUntraced(function* (folder: string, entry: FileSystem.DirectoryEntry) {
  if (entry.type !== 'Unknown') {
    return entry;
  }

  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { type } = yield* fileSystem.lstat(path.join(folder, entry.name));

  const typed: FileSystem.DirectoryEntry = {
    name: entry.name,
    type,
  };

  return typed;
});

/**
 * The entries of a folder whose name is listed, every one by default, each with its own type, in no particular order: a
 * symbolic link is a `SymbolicLink`, neither the file nor the folder it names, so a dangling one does not fail the
 * listing. The platform's `readDirectoryEntries` may answer `Unknown` for an entry; here it is looked at itself,
 * without following it, so no entry is `Unknown`. Fails with the platform's error where the folder cannot be listed.
 */
export const folderEntries = Effect.fn('folderEntries')(function* (folder: string, isListed: Predicate.Predicate<string> = Function.constTrue) {
  const fileSystem = yield* FileSystem.FileSystem;
  const entries = yield* fileSystem.readDirectoryEntries(folder);

  const listed = Array.filter(entries, ({ name }) => {
    return isListed(name);
  });

  return yield* Effect.forEach(
    listed,
    (entry) => {
      return typedEntry(folder, entry);
    },
    {
      concurrency: READS_AT_ONCE,
    },
  );
});

/**
 * The entries of one type below the folder at a path from the root of a walk, by path from the root.
 */
const pathsOfType = (at: string, entries: readonly FileSystem.DirectoryEntry[], type: FileSystem.File.Type): readonly string[] => {
  const ofType = Array.filter(entries, (entry) => {
    return entry.type === type;
  });

  return Array.map(ofType, ({ name }) => {
    return String.concat(at, name);
  });
};

/**
 * The files below the folders at the given paths from a root (`''` for the root itself, `nested/` for one below it), a
 * level of folders at a time.
 */
const filesOfLevel = Effect.fnUntraced(function* (root: string, folders: readonly string[], isWalked: Predicate.Predicate<string>): Effect.fn.Return<readonly string[], PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  if (Array.isReadonlyArrayEmpty(folders)) {
    return [];
  }

  const path = yield* Path.Path;

  const levels = yield* Effect.forEach(
    folders,
    (at) => {
      return Effect.map(folderEntries(path.join(root, at), isWalked), (entries) => {
        return {
          files: pathsOfType(at, entries, 'File'),
          folders: pathsOfType(at, entries, 'Directory'),
        };
      });
    },
    {
      concurrency: READS_AT_ONCE,
    },
  );

  const files = Array.flatMap(levels, (level) => {
    return level.files;
  });

  const deeper = Array.flatMap(levels, (level) => {
    return Array.map(level.folders, (folder) => {
      return `${folder}/`;
    });
  });

  const below = yield* filesOfLevel(root, deeper, isWalked);

  return Array.appendAll(files, below);
});

/**
 * The files below a folder, however deep, by their path from it with `/` between its parts, whatever the platform; the
 * files of a level come before those below it, in no other order. An entry whose name `isWalked` refuses (a
 * `node_modules` folder, a hidden file) is passed over and never read, so a tool that writes there while the walk runs
 * cannot fail it. No symbolic link is followed or found, whatever it names, so the walk stays in the folder and never
 * loops. Fails with the platform's error where a folder cannot be listed.
 */
export const filesBelow = Effect.fn('filesBelow')(function* (folder: string, isWalked: Predicate.Predicate<string> = Function.constTrue) {
  return yield* filesOfLevel(folder, [''], isWalked);
});
