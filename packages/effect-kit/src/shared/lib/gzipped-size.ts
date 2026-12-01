import { Effect, Inspectable } from 'effect';

import { GzipFailed } from '#src/shared/lib/gzip-failures.ts';

/**
 * Compresses some bytes into their gzip form, which a server sends a script or stylesheet in.
 */
export interface GzipCompressor {
  readonly compress: (bytes: Uint8Array<ArrayBuffer>) => Promise<ArrayBuffer>;
}

/**
 * The platform's compressor: the bytes through a `CompressionStream` of gzip.
 */
export const platformGzip: GzipCompressor = {
  compress: (bytes) => {
    return new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
  },
};

/**
 * The size of some bytes once gzipped, as a server compresses a script or stylesheet it sends. It fails with
 * `GzipFailed` when the compressor rejects; a test passes a compressor that does.
 */
export const gzippedSize = (bytes: Uint8Array<ArrayBuffer>, compressor: GzipCompressor = platformGzip) => {
  return Effect.tryPromise({
    catch: (cause) => {
      return GzipFailed.make({
        cause,
        message: `The bytes could not be gzipped: ${Inspectable.toStringUnknown(cause)}`,
      });
    },
    try: () => {
      return compressor.compress(bytes);
    },
  }).pipe(
    Effect.map((compressed) => {
      return compressed.byteLength;
    }),
  );
};
