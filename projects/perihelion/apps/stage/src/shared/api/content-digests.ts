import { filesBelow } from '@microeinhundert/effect-kit';
import { Effect, FileSystem, HashMap, Path, pipe, String, Tuple } from 'effect';
import { Digest } from 'effect/crypto';

import type { ContentDigests } from '#src/shared/model/content-digests.ts';
import { ContentUnreadable } from '#src/shared/model/content-failures.ts';

/**
 * How many files are read at once.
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

  const files = yield* filesBelow(folder, isGenerated);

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
