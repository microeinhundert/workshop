import { Array, Context, Effect, FileSystem, Layer, Option, Order, Path, pipe, String, Tuple } from 'effect';
import { Digest } from 'effect/crypto';

/**
 * What separates a file's hash from its path on its line, as `sha256sum` writes it.
 */
const HASH_SEPARATOR = '  ';

/**
 * The files below a source folder as `<folder>/<file>`, none where the folder is not there.
 */
const filesBelow = Effect.fn('filesBelow')(function* (source: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const there = yield* fileSystem.exists(source);

  if (!there) {
    return [];
  }

  const entries = yield* fileSystem.readDirectory(source, {
    recursive: true,
  });

  const files = yield* Effect.filter(entries, (entry) => {
    return fileSystem.stat(path.join(source, entry)).pipe(
      Effect.map((info) => {
        return info.type === 'File';
      }),
    );
  });

  return Array.map(files, (file) => {
    return path.join(path.basename(source), file);
  });
});

/**
 * The SHA-256 digest of the Web Crypto, which every runtime of the docs app has.
 */
const webDigest = Layer.build(Digest.layerWebCrypto).pipe(Effect.map(Context.get(Digest.Digest)), Effect.scoped);

/**
 * The lines of a source folder's files in the hashes text: each file's SHA-256 in hex, two spaces and its path.
 */
const hashLines = Effect.fn('hashLines')(function* (digest: Digest.Digest['Service'], source: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const files = yield* filesBelow(source);

  return yield* Effect.forEach(
    files,
    Effect.fn('hashLine')(function* (file: string) {
      const content = yield* fileSystem.readFile(path.join(path.dirname(source), file));
      const hex = yield* digest.digestHex(Digest.sha256, content);

      return Tuple.make(file, pipe(hex, String.concat(HASH_SEPARATOR), String.concat(file)));
    }),
    {
      concurrency: 8,
    },
  );
});

/**
 * The hashes of every file below the given source folders, one line each in path order, a path as its folder's name and
 * the file below it: what a build was made from, compared by content, so a checkout or a cache restore that sets the
 * files' times anew leaves a build current.
 */
export const sourceHashes = Effect.fn('sourceHashes')(function* (sources: readonly string[]) {
  const digest = yield* webDigest;

  const lines = yield* Effect.forEach(
    sources,
    (source) => {
      return hashLines(digest, source);
    },
    {
      concurrency: 1,
    },
  );

  return pipe(
    Array.flatten(lines),
    Array.sortWith(([file]) => {
      return file;
    }, Order.String),
    Array.map(([, line]) => {
      return line;
    }),
    Array.join('\n'),
    String.concat('\n'),
  );
});

/**
 * The lines of a hashes text.
 */
const linesOf = (text: string) => {
  return Array.filter(String.split(text, '\n'), String.isNonEmpty);
};

/**
 * The first file, in path order, whose hash differs between the hashes a build recorded and the current ones, or that
 * only one of them lists; none when they agree.
 */
export const changedSource = (built: string, current: string) => {
  const before = linesOf(built);
  const now = linesOf(current);

  return pipe(
    [...Array.difference(now, before), ...Array.difference(before, now)],
    Array.map((line) => {
      return Array.lastNonEmpty(String.split(line, HASH_SEPARATOR));
    }),
    Array.sort(Order.String),
    Array.head,
  );
};

/**
 * Whether the hashes a build recorded are those of the current sources: the first file that differs, none when they
 * agree.
 */
export const changedSinceBuild = Effect.fn('changedSinceBuild')(function* (recordFile: string, sources: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const recorded = yield* fileSystem.exists(recordFile);

  if (!recorded) {
    return Option.some(recordFile);
  }

  const built = yield* fileSystem.readFileString(recordFile);
  const current = yield* sourceHashes(sources);

  return changedSource(built, current);
});

/**
 * Records the hashes of the sources a build reads in the given file.
 */
export const writeSourceHashes = Effect.fn('writeSourceHashes')(function* (recordFile: string, sources: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const text = yield* sourceHashes(sources);

  yield* fileSystem.writeFileString(recordFile, text);
});
