import { createHash } from 'node:crypto';

import { Effect, Stream } from 'effect';

/**
 * The SHA-256 of a content in small hexadecimal digits, which is what a Stage asks for it by. It
 * is taken piece by piece, since a Track's sound is too large to be read into memory for it.
 */
export const hashOf = Effect.fn('hashOf')(function* <Failure, Requirements>(bytes: Stream.Stream<Uint8Array, Failure, Requirements>) {
  const hash = createHash('sha256');

  yield* Stream.runForEach(bytes, (piece) => {
    return Effect.sync(() => {
      hash.update(piece);
    });
  });

  return hash.digest('hex');
});
