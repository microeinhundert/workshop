import { Schema } from 'effect';

/**
 * The dev server could not compile the virtual module; its message is the dev server's error.
 */
export class StudioAssetsLoadError extends Schema.TaggedError<
  StudioAssetsLoadError,
  {
    readonly brand: unique symbol;
  }
>()('StudioAssetsLoadError', {
  message: Schema.String,
}) {}

/**
 * The dev server could not listen on a loopback port; its message is the dev server's error.
 */
export class DevServerNotListening extends Schema.TaggedError<
  DevServerNotListening,
  {
    readonly brand: unique symbol;
  }
>()('DevServerNotListening', {
  message: Schema.String,
}) {}
