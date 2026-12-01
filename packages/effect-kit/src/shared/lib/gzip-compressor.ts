import { Context, Effect, Function, Inspectable, Layer } from 'effect';

import { GzipFailed } from '#src/shared/lib/gzip-failures.ts';
import type { GzipCompressorPort } from '#src/shared/model/gzip-compressor-port.ts';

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
 * The gzip compressor as a service, so a measurement reaches it through a layer and a test answers it with a
 * compressor of its own: {@link GzipCompressor.layer} compresses with the platform's gzip.
 */
export class GzipCompressor extends Context.Service<GzipCompressor, GzipCompressorPort>()('@studio/effect-kit/shared/lib/gzip-compressor/GzipCompressor') {
  /**
   * A compressor that runs the compression `read` finds each time it compresses; it fails with `GzipFailed`, with the
   * rejection kept as its cause, when the compression rejects.
   */
  static readonly layerFrom = (read: () => GzipCompression) => {
    return Layer.succeed(
      this,
      this.of({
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
   * The platform's gzip, a `CompressionStream` of gzip.
   */
  static readonly layer = this.layerFrom(Function.constant(platformCompression));
}
