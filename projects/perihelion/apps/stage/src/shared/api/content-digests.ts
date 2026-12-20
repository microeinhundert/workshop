import { Array, Effect, FileSystem, HashMap, Match, Path, pipe, type PlatformError, String, Tuple } from 'effect';
import { Digest } from 'effect/crypto';

import type { ContentDigests } from '#src/shared/model/content-digests.ts';
import { ContentUnreadable } from '#src/shared/model/content-failures.ts';

/**
 * How many entries of a folder are listed, and how many files read, at once.
 */
const READS_AT_ONCE = 8;

/**
 * Whether an entry of `Content/` is the Generator's: every name but a dot file or dot folder, which the Generator never
 * writes and the system or a tool leaves beside its files (Finder's `.DS_Store`), and which a second run's comparison
 * would otherwise count as content.
 */
const isGenerated = (name: string) => {
  return !pipe(name, String.startsWith('.'));
};

/**
 * The type of an entry of a folder as the listing gives it, which is the entry's own, a symbolic link being a link and
 * neither the file nor the folder it names; where the listing cannot tell (`Unknown`), the entry's own type from one
 * `lstat`.
 */
const typeOf = Effect.fnUntraced(function* (entry: string, listedType: FileSystem.File.Type) {
  if (listedType !== 'Unknown') {
    return listedType;
  }

  const fileSystem = yield* FileSystem.FileSystem;
  const info = yield* fileSystem.lstat(entry);

  return info.type;
});

/**
 * The files below a folder, by their path from it with `/` between its parts, whatever the platform.
 */
const filesBelow = Effect.fnUntraced(function* (folder: string, below: readonly string[]): Effect.fn.Return<readonly string[], PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const entries = yield* fileSystem.readDirectoryEntries(path.join(folder, ...below));

  const generated = Array.filter(entries, ({ name }) => {
    return isGenerated(name);
  });

  const found = yield* Effect.forEach(
    generated,
    Effect.fnUntraced(function* ({ name, type: listedType }) {
      const entry = [...below, name];
      const type = yield* typeOf(path.join(folder, ...entry), listedType);

      // The type is the entry's own, so a symbolic link is neither a folder nor a file: the walk never leaves the
      // folder through one, and a dangling one is passed over as well.
      return yield* Match.value(type).pipe(
        Match.when('Directory', () => {
          return filesBelow(folder, entry);
        }),
        Match.when('File', () => {
          return Effect.succeed([Array.join(entry, '/')]);
        }),
        Match.orElse(() => {
          return Effect.succeed([]);
        }),
      );
    }),
    {
      concurrency: READS_AT_ONCE,
    },
  );

  return Array.flatten(found);
});

/**
 * The SHA-256 digest of each of the files below a folder, by its path below the folder.
 */
const digestsOf = Effect.fnUntraced(function* (folder: string, files: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const digest = yield* Digest.Digest;

  const digests = yield* Effect.forEach(
    files,
    Effect.fnUntraced(function* (file) {
      const bytes = yield* fileSystem.readFile(path.join(folder, file));
      const hex = yield* digest.digestHex(Digest.sha256, bytes);

      return Tuple.make(file, hex);
    }),
    {
      concurrency: READS_AT_ONCE,
    },
  );

  const byFile: ContentDigests = HashMap.fromIterable(digests);

  return byFile;
});

/**
 * The SHA-256 digest of every file below a folder, by its path below the folder; nothing where there is no folder, as
 * before the Generator's first run.
 */
const digestFiles = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const isThere = yield* fileSystem.exists(folder);

  if (!isThere) {
    const none: ContentDigests = HashMap.empty();

    return none;
  }

  const files = yield* filesBelow(folder, []);

  return yield* digestsOf(folder, files);
});

/**
 * The SHA-256 digest of every file the Generator saved below a folder, by its path below the folder: no dot file and
 * nothing behind a symbolic link, and nothing where there is no folder. Fails with `ContentUnreadable`, naming the
 * folder and the cause, where a folder or file cannot be listed or read.
 */
export const contentDigests = Effect.fn('contentDigests')(
  function* (folder: string) {
    return yield* digestFiles(folder);
  },
  (effect, folder) => {
    return Effect.mapError(effect, (cause) => {
      return ContentUnreadable.make({
        message: `The content in ${folder} could not be read: ${cause.message}`,
      });
    });
  },
);
