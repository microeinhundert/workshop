import { Effect, Function, Inspectable, Layer } from 'effect';

import { GzipCompressor } from '#src/shared/model/gzip-compressor.ts';
import { GzipFailed } from '#src/shared/model/gzip-failures.ts';

/**
 * A compression a compressor runs: the gzip form of some bytes, as a Promise, the way the platform's streams answer.
 */
export type GzipCompression = (bytes: Uint8Array<ArrayBuffer>) => Promise<ArrayBuffer>;

/**
 * The platform's gzip: the bytes through a `CompressionStream` of gzip, which the Worker, the browser and Node.js
 * provide.
 */
const platformCompression: GzipCompression = (bytes) => {
  return new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
};

/**
 * A compressor that runs the compression `read` finds each time it compresses; it fails with `GzipFailed`, with the
 * rejection kept as its cause, when the compression rejects.
 */
export const gzipCompressorFrom = (read: () => GzipCompression) => {
  return Layer.succeed(
    GzipCompressor,
    GzipCompressor.of({
      compress: (bytes) => {
        return Effect.tryPromise({
          catch: (cause) => {
            return GzipFailed.make({
              cause,
              message: `The bytes could not be gzipped: ${Inspectable.toStringUnknown(cause)}`,
            });
          },
          try: () => {
            return read()(bytes);
          },
        });
      },
    }),
  );
};

/**
 * The platform's gzip compressor, a `CompressionStream` of gzip.
 */
export const platformGzip = gzipCompressorFrom(Function.constant(platformCompression));
