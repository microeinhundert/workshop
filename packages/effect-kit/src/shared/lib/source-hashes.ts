// @node-only: Build tools read source files from the local file system.
import { Array, Effect, FileSystem, HashSet, Option, Order, Path, pipe, String } from 'effect';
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
 * The entries of a source folder that no `node_modules` folder holds.
 */
const ownEntries = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const entries = yield* fileSystem.readDirectory(folder, {
    recursive: true,
  });

  return Array.filter(entries, (entry) => {
    return !pipe(entry, String.split(path.sep), Array.contains(DEPENDENCY_FOLDER));
  });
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

  const own = yield* ownEntries(path.join(root, source));

  const files = yield* Effect.filter(
    own,
    Effect.fnUntraced(function* (entry) {
      const found = yield* fileSystem.stat(path.join(root, source, entry));

      return found.type === 'File';
    }),
  );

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
