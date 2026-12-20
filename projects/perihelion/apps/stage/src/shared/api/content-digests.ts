import { Effect, FileSystem, HashMap, Path, Tuple } from 'effect';
import { Digest } from 'effect/crypto';

import type { ContentDigests } from '#src/shared/model/content-digests.ts';

/**
 * The SHA-256 digest of every file below a folder, by its path below the folder.
 */
export const contentDigests = Effect.fn('contentDigests')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const digest = yield* Digest.Digest;

  const entries = yield* fileSystem.readDirectory(folder, {
    recursive: true,
  });

  const files = yield* Effect.filter(entries, (entry) => {
    return Effect.map(fileSystem.stat(path.join(folder, entry)), (info) => {
      return info.type === 'File';
    });
  });

  const digests = yield* Effect.forEach(
    files,
    Effect.fnUntraced(function* (file) {
      const bytes = yield* fileSystem.readFile(path.join(folder, file));
      const hex = yield* digest.digestHex(Digest.sha256, bytes);

      return Tuple.make(file, hex);
    }),
    {
      concurrency: 8,
    },
  );

  const byFile: ContentDigests = HashMap.fromIterable(digests);

  return byFile;
});
