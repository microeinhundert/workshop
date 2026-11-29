import { Schema } from 'effect';

/**
 * The dev server could not compile the virtual module.
 */
export class StudioAssetsLoadError extends Schema.TaggedError<
  StudioAssetsLoadError,
  {
    readonly brand: unique symbol;
  }
>()('StudioAssetsLoadError', {}) {}
