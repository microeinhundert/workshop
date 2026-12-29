import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

/**
 * A name on the command line that no picture of the docs has.
 */
export class PictureUnknown extends Schema.TaggedError<
  PictureUnknown,
  {
    readonly brand: unique symbol;
  }
>()('PictureUnknown', {
  message: Schema.String,
}) {}

/**
 * A picture that could not be read, converted or written.
 */
export class PictureUnconverted extends Schema.TaggedError<
  PictureUnconverted,
  {
    readonly brand: unique symbol;
  }
>()('PictureUnconverted', {
  cause: ServerOnlyCause,
  message: Schema.String,
}) {}
