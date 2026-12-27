import { createHash } from 'node:crypto';

import { Effect, FileSystem, Stream } from 'effect';

/**
 * The digest of content read piece by piece, so that a file of any size is digested without holding it in memory.
 */
export interface ContentHash {
  /**
   * Adds the content's next bytes.
   */
  readonly add: (bytes: Uint8Array) => Effect.Effect<void>;
  /**
   * The digest of the bytes added so far, as `sha256:<hex>`; more can be added after it.
   */
  readonly digest: Effect.Effect<string>;
}

/**
 * Starts a SHA-256 of content read piece by piece. It is Node's own, since Effect's `Digest` takes its content whole.
 */
export const startContentHash = Effect.sync((): ContentHash => {
  const hash = createHash('sha256');

  return {
    add: (bytes) => {
      return Effect.sync(() => {
        hash.update(bytes);
      });
    },
    digest: Effect.sync(() => {
      return `sha256:${hash.copy().digest('hex')}`;
    }),
  };
});

/**
 * The content digest of a file, as `sha256:<hex>`, the file read as a stream.
 */
export const fileDigest = Effect.fn('fileDigest')(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const hash = yield* startContentHash;

  yield* Stream.runForEach(fileSystem.stream(file), hash.add);

  return yield* hash.digest;
});
