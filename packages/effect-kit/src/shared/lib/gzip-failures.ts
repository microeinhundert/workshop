import { Schema } from 'effect';

import { ServerOnlyCause } from '#src/shared/lib/server-only-cause.ts';

/**
 * Some bytes could not be gzipped: the `GzipCompressor`'s compression (the platform's compression stream in `GzipCompressor.layer`) rejected. It keeps the rejection as its cause.
 */
export class GzipFailed extends Schema.TaggedError<
  GzipFailed,
  {
    readonly brand: unique symbol;
  }
>()('GzipFailed', {
  cause: ServerOnlyCause,
  message: Schema.String,
}) {}
