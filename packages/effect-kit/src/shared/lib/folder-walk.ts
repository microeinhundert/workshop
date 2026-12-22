import { Array, Effect, FileSystem, Function, Option, Path, type PlatformError, type Predicate, String } from 'effect';

/**
 * How many folders are listed, and how many entries of a folder looked at, at once.
 */
const READS_AT_ONCE = 8;

/**
 * An entry of a folder with its own type: the listing's, and where the listing cannot tell (`Unknown`), that of one
 * `lstat`. None where the entry is gone by then.
 */
const typedEntry = Effect.fnUntraced(function* (folder: string, entry: FileSystem.DirectoryEntry) {
  if (entry.type !== 'Unknown') {
    return Option.some(entry);
  }

  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const looked = yield* fileSystem.lstat(path.join(folder, entry.name)).pipe(Effect.asSome, Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeedNone)));

  return Option.map(looked, ({ type }): FileSystem.DirectoryEntry => {
    return {
      name: entry.name,
      type,
    };
  });
});

/**
 * The entries of a folder whose name is listed, every one by default, each with its own type, in no particular order: a
 * symbolic link is a `SymbolicLink`, neither the file nor the folder it names, so a dangling one does not fail the
 * listing. The platform's `readDirectoryEntries` may answer `Unknown` for an entry; here it is looked at itself,
 * without following it, so no entry is `Unknown`, and one that is gone by then is left out. Fails with the platform's
 * error where the folder cannot be listed.
 */
export const folderEntries = Effect.fn('folderEntries')(function* (folder: string, isListed: Predicate.Predicate<string> = Function.constTrue) {
  const fileSystem = yield* FileSystem.FileSystem;
  const entries = yield* fileSystem.readDirectoryEntries(folder);

  const listed = Array.filter(entries, ({ name }) => {
    return isListed(name);
  });

  const typed = yield* Effect.forEach(
    listed,
    (entry) => {
      return typedEntry(folder, entry);
    },
    {
      concurrency: READS_AT_ONCE,
    },
  );

  return Array.getSomes(typed);
});

/**
 * A walk: the folder it starts from, the types of the entries it finds, and the names it reads.
 */
interface Walk {
  readonly found: readonly FileSystem.File.Type[];
  readonly isWalked: Predicate.Predicate<string>;
  readonly root: string;
}

/**
 * The entries of the given types below the folder at a path from the root of a walk, by path from the root.
 */
const pathsOfTypes = (at: string, entries: readonly FileSystem.DirectoryEntry[], types: readonly FileSystem.File.Type[]): readonly string[] => {
  const ofTypes = Array.filter(entries, (entry) => {
    return Array.contains(types, entry.type);
  });

  return Array.map(ofTypes, ({ name }) => {
    return String.concat(at, name);
  });
};

/**
 * The entries of the folder at a path from the root of a walk. A folder below the root that is gone since its parent
 * was listed holds none; the root itself has to be there.
 */
const walkedEntries = Effect.fnUntraced(function* ({ isWalked, root }: Walk, at: string) {
  const path = yield* Path.Path;
  const entries = folderEntries(path.join(root, at), isWalked);

  if (String.isEmpty(at)) {
    return yield* entries;
  }

  return yield* Effect.catchReason(entries, 'PlatformError', 'NotFound', Function.constant(Effect.succeed(Array.empty<FileSystem.DirectoryEntry>())));
});

/**
 * What a walk finds below the folders at the given paths from its root (`''` for the root itself, `nested/` for one
 * below it), a level of folders at a time.
 */
const foundBelow = Effect.fnUntraced(function* (walk: Walk, folders: readonly string[]): Effect.fn.Return<readonly string[], PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  if (Array.isReadonlyArrayEmpty(folders)) {
    return [];
  }

  const levels = yield* Effect.forEach(
    folders,
    (at) => {
      return Effect.map(walkedEntries(walk, at), (entries) => {
        return {
          folders: pathsOfTypes(at, entries, ['Directory']),
          found: pathsOfTypes(at, entries, walk.found),
        };
      });
    },
    {
      concurrency: READS_AT_ONCE,
    },
  );

  const found = Array.flatMap(levels, (level) => {
    return level.found;
  });

  const deeper = Array.flatMap(levels, (level) => {
    return Array.map(level.folders, (folder) => {
      return `${folder}/`;
    });
  });

  const below = yield* foundBelow(walk, deeper);

  return Array.appendAll(found, below);
});

/**
 * The files below a folder, however deep, by their path from it with `/` between its parts, whatever the platform; the
 * files of a level come before those below it, in no other order. An entry whose name `isWalked` refuses (a
 * `node_modules` folder, a hidden file) is passed over and never read, so a tool that writes there while the walk runs
 * cannot fail it.
 *
 * A symbolic link is neither followed nor found, whatever it names: a file a link names is missing here, a dangling
 * link fails nothing, and the walk stays in the folder and never loops. {@link filesAndLinksBelow} finds the links too.
 *
 * An entry that is gone since its folder was listed counts as not there. Fails with the platform's error where the
 * folder itself is not there, or one cannot be listed.
 */
export const filesBelow = Effect.fn('filesBelow')((folder: string, isWalked: Predicate.Predicate<string> = Function.constTrue) => {
  const walk: Walk = {
    found: ['File'],
    isWalked,
    root: folder,
  };

  return foundBelow(walk, ['']);
});

/**
 * The files and the symbolic links below a folder, as {@link filesBelow} finds the files: a link by its own path,
 * whether it names a file, a folder or nothing, and never what is behind it. For a caller that clears a folder, where a
 * link that is left counts as much as a file.
 */
export const filesAndLinksBelow = Effect.fn('filesAndLinksBelow')((folder: string, isWalked: Predicate.Predicate<string> = Function.constTrue) => {
  const walk: Walk = {
    found: ['File', 'SymbolicLink'],
    isWalked,
    root: folder,
  };

  return foundBelow(walk, ['']);
});
