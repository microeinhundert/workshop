import { Array, Effect, FileSystem, Order, Path, pipe, String } from 'effect';
import { Digest } from 'effect/crypto';

/**
 * What `npm run build` bundles, relative to the package: the package's sources, those of the workspace packages it
 * bundles, the configuration of the build and the compile hints it applies to the bundle.
 */
export const BUNDLED_SOURCES = ['src', '../effect-kit/src', '../shell-syntax/src', 'tooling/compile-hints', 'vite.config.ts', 'package.json'];

/**
 * Where the build writes the hashes of the sources it bundled, relative to the package, beside the bundle.
 */
export const SOURCE_HASHES_FILE = 'dist/sources.sha256';

/**
 * What separates a file's hash from its path on its line, as `sha256sum` writes it.
 */
const HASH_SEPARATOR = '  ';

/**
 * The files below a source, relative to the package, or the source itself when it is a file.
 */
const sourceFiles = Effect.fn('sourceFiles')(function* (root: string, source: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const info = yield* fileSystem.stat(path.join(root, source));

  if (info.type !== 'Directory') {
    return [source];
  }

  const entries = yield* fileSystem.readDirectory(path.join(root, source), {
    recursive: true,
  });

  const files = yield* Effect.filter(
    entries,
    Effect.fnUntraced(function* (entry) {
      const found = yield* fileSystem.stat(path.join(root, source, entry));

      return found.type === 'File';
    }),
  );

  return Array.map(files, (file) => {
    return path.join(source, file);
  });
});

/**
 * The line of a file in the hashes text: its SHA-256 in hex, two spaces and its path, as `sha256sum` writes it.
 */
const hashLine = Effect.fn('hashLine')(function* (root: string, file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const digest = yield* Digest.Digest;
  const content = yield* fileSystem.readFile(path.join(root, file));
  const hex = yield* digest.digestHex(Digest.sha256, content);

  return pipe(hex, String.concat(HASH_SEPARATOR), String.concat(file));
});

/**
 * The hashes of every file below the given sources of the package at `root`, one line each in path order, as the
 * build writes them to {@link SOURCE_HASHES_FILE}: what the bundle was built from, compared by content, so a checkout
 * that touches files without changing them leaves the bundle current.
 */
export const sourceHashes = Effect.fn('sourceHashes')(function* (root: string, sources: readonly string[]) {
  const files = yield* Effect.forEach(
    sources,
    (source) => {
      return sourceFiles(root, source);
    },
    {
      concurrency: 1,
    },
  );

  const lines = yield* pipe(
    files,
    Array.flatten,
    Array.sort(Order.String),
    Effect.forEach(
      (file) => {
        return hashLine(root, file);
      },
      {
        concurrency: 'unbounded',
      },
    ),
  );

  return pipe(lines, Array.join('\n'), String.concat('\n'));
});

/**
 * The lines of a hashes text.
 */
const hashLines = (text: string) => {
  return Array.filter(String.split(text, '\n'), String.isNonEmpty);
};

/**
 * The first file, in path order, whose hash differs between the hashes the bundle was built from and the current
 * ones, or that only one of them lists; none when they agree.
 */
export const changedSource = (built: string, current: string) => {
  const before = hashLines(built);
  const now = hashLines(current);

  return pipe(
    [...Array.difference(now, before), ...Array.difference(before, now)],
    Array.map((line) => {
      return Array.lastNonEmpty(String.split(line, HASH_SEPARATOR));
    }),
    Array.sort(Order.String),
    Array.head,
  );
};
