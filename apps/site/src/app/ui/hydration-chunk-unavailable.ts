import { Schema } from 'effect';

import { FAILURE_FIELDS } from '#src/shared/model/failure-fields.ts';

/**
 * The chunk that hydrates the page could not be loaded: the connection dropped, or a deploy retired the hashed chunk
 * the page names. Reloading the page fetches the chunk the current deploy serves.
 */
export class HydrationChunkUnavailable extends Schema.TaggedError<
  HydrationChunkUnavailable,
  {
    readonly brand: unique symbol;
  }
>()('HydrationChunkUnavailable', FAILURE_FIELDS) {}
