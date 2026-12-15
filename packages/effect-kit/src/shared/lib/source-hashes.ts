// @node-only: Build tools read source files from the local file system.
import { Array, Effect, FileSystem, HashSet, Match, Option, Order, Path, pipe, type PlatformError, String } from 'effect';
import { Digest } from 'effect/crypto';

/**
 * A file or directory relative to the root its paths are recorded from.
 */
export interface HashSource {
  readonly root: string;
  readonly source: string;
}

/**
 * What separates a file's hash from its path on its line, as `sha256sum` writes it.
 */
const HASH_SEPARATOR = '  ';

/**
 * The folder whose files no source counts: installed packages, and the caches tools keep there (Node's compile cache
 * of a bin run from source), which a run changes without a change to the sources.
 */
const DEPENDENCY_FOLDER = 'node_modules';

/**
 * The files and the folders found in a walk, by path relative to its root.
 */
interface Found {
  readonly files: readonly string[];
  readonly folders: readonly string[];
}

/**
 * What an entry of a folder is: a file, a folder to walk, or neither (a link or another kind of file, which no source
 * counts).
 */
const foundAt = Effect.fnUntraced(function* (root: string, relative: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const info = yield* fileSystem.stat(path.join(root, relative));

  return Match.value(info.type).pipe(
    Match.when('Directory', (): Found => {
      return {
        files: [],
        folders: [relative],
      };
    }),
    Match.when('File', (): Found => {
      return {
        files: [relative],
        folders: [],
      };
    }),
    Match.orElse((): Found => {
      return {
        files: [],
        folders: [],
      };
    }),
  );
});

/**
 * The files and the folders one folder holds, leaving out a `node_modules` folder, which is never listed.
 */
const listed = Effect.fnUntraced(function* (root: string, folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const entries = yield* fileSystem.readDirectory(path.join(root, folder));

  const found = yield* Effect.forEach(
    Array.filter(entries, (entry) => {
      return entry !== DEPENDENCY_FOLDER;
    }),
    (entry) => {
      return foundAt(root, path.join(folder, entry));
    },
    {
      concurrency: 1,
    },
  );

  return {
    files: Array.flatMap(found, ({ files }) => {
      return files;
    }),
    folders: Array.flatMap(found, ({ folders }) => {
      return folders;
    }),
  };
});

/**
 * The files below the folders, relative to the root, a level of folders at a time and each folder listed on its own: a
 * tool that writes into a `node_modules` folder while the walk runs cannot fail it.
 */
const filesBelow = Effect.fnUntraced(function* (root: string, folders: readonly string[]): Effect.fn.Return<readonly string[], PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const levels = yield* Effect.forEach(
    folders,
    (folder) => {
      return listed(root, folder);
    },
    {
      concurrency: 1,
    },
  );

  const files = Array.flatMap(levels, (level) => {
    return level.files;
  });

  const deeper = Array.flatMap(levels, (level) => {
    return level.folders;
  });

  if (Array.isReadonlyArrayEmpty(deeper)) {
    return files;
  }

  const below = yield* filesBelow(root, deeper);

  return Array.appendAll(files, below);
});

/**
 * The files below a source, relative to the package, or the source itself when it is a file. Those below a
 * `node_modules` folder are left out.
 */
const sourceFiles = Effect.fn('sourceFiles')(function* ({ root, source }: HashSource) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const info = yield* fileSystem.stat(path.join(root, source));

  if (info.type !== 'Directory') {
    return [
      {
        file: source,
        root,
      },
    ];
  }

  const files = yield* filesBelow(path.join(root, source), ['']);

  return Array.map(files, (file) => {
    return {
      file: path.join(source, file),
      root,
    };
  });
});

/**
 * The bytes to hash when the build reads the whole file.
 */
const readSource = Effect.fnUntraced(function* (root: string, file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFile(path.join(root, file));
});

/**
 * Records the SHA-256 of each file in path order, reading at most eight files at once. A build that uses only
 * part of a file supplies the bytes it uses through the reader. A missing input fails the build.
 */
export const hashSources = Effect.fn('hashSources')(function* (sources: readonly HashSource[], read: typeof readSource = readSource) {
  const digest = yield* Digest.Digest;

  const files = yield* Effect.forEach(sources, sourceFiles, {
    concurrency: 1,
  });

  const ordered = Array.sortWith(
    Array.flatten(files),
    ({ file }) => {
      return file;
    },
    Order.String,
  );

  const lines = yield* Effect.forEach(
    ordered,
    Effect.fnUntraced(function* ({ file, root }) {
      const content = yield* read(root, file);
      const hex = yield* digest.digestHex(Digest.sha256, content);

      return pipe(hex, String.concat(HASH_SEPARATOR), String.concat(file));
    }),
    {
      concurrency: 8,
    },
  );

  return pipe(lines, Array.join('\n'), String.concat('\n'));
});

/**
 * Indexes a build's records for membership checks in either direction.
 */
const hashLines = (text: string) => {
  return pipe(text, String.split('\n'), Array.filter(String.isNonEmpty), HashSet.fromIterable);
};

/**
 * The first added, edited or removed path in lexical order. Only the first pair of spaces separates the digest
 * from the path.
 */
export const changedSource = (built: string, current: string) => {
  if (built === current) {
    return Option.none<string>();
  }

  const before = hashLines(built);
  const now = hashLines(current);

  return pipe(HashSet.union(HashSet.difference(now, before), HashSet.difference(before, now)), Array.fromIterable, Array.map(String.replace(/^[^ ]* {2}/u, '')), Array.sort(Order.String), Array.head);
};
