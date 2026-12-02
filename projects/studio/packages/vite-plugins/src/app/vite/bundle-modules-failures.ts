import { Schema } from 'effect';

/**
 * A chunk of the browser bundle came without its source map, so the size of none of its modules can be measured;
 * `message` names the chunk. Without it the bundle would measure no modules of the chunk and hold none kept out of it.
 */
export class ChunkWithoutSourceMap extends Schema.TaggedError<
  ChunkWithoutSourceMap,
  {
    readonly brand: unique symbol;
  }
>()('ChunkWithoutSourceMap', {
  message: Schema.String,
}) {}
