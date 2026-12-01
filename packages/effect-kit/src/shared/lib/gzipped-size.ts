import { Effect, Inspectable } from 'effect';

import { GzipFailed } from '#src/shared/lib/gzip-failures.ts';

/**
 * The size of some bytes once gzipped, as a server compresses a script or stylesheet it sends. It fails with
 * `GzipFailed` when the platform's compression stream rejects.
 */
export const gzippedSize = (bytes: Uint8Array<ArrayBuffer>) => {
  return Effect.tryPromise({
    catch: (cause) => {
      return GzipFailed.make({
        cause,
        message: `The bytes could not be gzipped: ${Inspectable.toStringUnknown(cause)}`,
      });
    },
    try: () => {
      return new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
    },
  }).pipe(
    Effect.map((compressed) => {
      return compressed.byteLength;
    }),
  );
};
