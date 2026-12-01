import { Effect } from 'effect';

import { GzipCompressor } from '#src/shared/model/gzip-compressor.ts';

/**
 * The size of some bytes once gzipped by the `GzipCompressor` in context, as a server compresses a script or
 * stylesheet it sends. It fails with the compressor's `GzipFailed`; a test provides a compressor that fails.
 */
export const gzippedSize = Effect.fnUntraced(function* (bytes: Uint8Array<ArrayBuffer>) {
  const gzipCompressor = yield* GzipCompressor;
  const compressed = yield* gzipCompressor.compress(bytes);

  return compressed.byteLength;
});
