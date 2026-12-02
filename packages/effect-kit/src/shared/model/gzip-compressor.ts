import { Context, type Effect } from 'effect';

import type { GzipFailed } from '#src/shared/model/gzip-failures.ts';

/**
 * What a measurement asks of a gzip compressor: the gzip form of some bytes, as a server sends a script or stylesheet
 * in, failing with {@link GzipFailed} when they cannot be compressed.
 */
export interface GzipCompressorPort {
  readonly compress: (bytes: Uint8Array<ArrayBuffer>) => Effect.Effect<ArrayBuffer, GzipFailed>;
}

/**
 * The port of the gzip compressor `gzippedSize` measures with: an adapter's layer provides it, such as the platform's
 * gzip (`platformGzip` of `src/shared/api/platform-gzip.ts`), and a test provides a compressor of its own.
 */
export class GzipCompressor extends Context.Service<GzipCompressor, GzipCompressorPort>()('@microeinhundert/effect-kit/shared/model/gzip-compressor/GzipCompressor') {}
