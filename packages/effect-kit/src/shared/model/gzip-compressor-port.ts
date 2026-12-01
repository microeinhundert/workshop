import type { Effect } from 'effect';

import type { GzipFailed } from '#src/shared/lib/gzip-failures.ts';

/**
 * What a measurement asks of a gzip compressor: the gzip form of some bytes, as a server sends a script or stylesheet
 * in, failing with {@link GzipFailed} when they cannot be compressed.
 */
export interface GzipCompressorPort {
  readonly compress: (bytes: Uint8Array<ArrayBuffer>) => Effect.Effect<ArrayBuffer, GzipFailed>;
}
