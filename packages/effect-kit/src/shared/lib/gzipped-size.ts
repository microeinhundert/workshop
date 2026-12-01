import { Effect, Inspectable } from 'effect';

import { GzipFailed } from '#src/shared/lib/gzip-failures.ts';

/**
 * A stream that compresses bytes, as the platform's gzip `CompressionStream` does.
 */
type Compression = () => Pick<CompressionStream, 'readable' | 'writable'>;

/**
 * The platform's gzip compression, as a server compresses what it sends.
 */
const PLATFORM_GZIP: Compression = () => {
  return new CompressionStream('gzip');
};

/**
 * The size of some bytes once gzipped, as a server compresses a script or stylesheet it sends. It fails with
 * `GzipFailed` when the compression stream rejects; `compression` is the platform's gzip unless a caller, such as a test
 * of that failure, hands it another.
 */
export const gzippedSize = (bytes: Uint8Array<ArrayBuffer>, compression: Compression = PLATFORM_GZIP) => {
  return Effect.tryPromise({
    catch: (cause) => {
      return GzipFailed.make({
        cause,
        message: `The bytes could not be gzipped: ${Inspectable.toStringUnknown(cause)}`,
      });
    },
    try: () => {
      return new Response(new Blob([bytes]).stream().pipeThrough(compression())).arrayBuffer();
    },
  }).pipe(
    Effect.map((compressed) => {
      return compressed.byteLength;
    }),
  );
};
