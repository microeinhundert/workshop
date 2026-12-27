import { createHash } from 'node:crypto';

import { ByteSize, Effect, FileSystem, Stream } from 'effect';

/**
 * How much of a file is read at a time: large pieces keep the count of steps low for a file of gigabytes.
 */
const PIECE_BYTES = ByteSize.toNumberUnsafe(ByteSize.mebibytes(1));

/**
 * The SHA-256 of a file in hexadecimal digits, read piece by piece: Effect's own `Digest` takes the bytes of its input
 * all at once, and the archive of a Version may be larger than memory should hold.
 */
export const fileSha256 = Effect.fn('fileSha256')(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const hash = createHash('sha256');

  const pieces = fileSystem.stream(file, {
    chunkSize: PIECE_BYTES,
  });

  yield* Stream.runForEach(pieces, (bytes) => {
    return Effect.sync(() => {
      hash.update(bytes);
    });
  });

  return hash.digest('hex');
});
