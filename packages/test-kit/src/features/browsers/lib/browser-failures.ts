import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

/**
 * Chromium could not be started within its launch timeout, or at all.
 */
export class BrowserLaunchFailed extends Schema.TaggedError<
  BrowserLaunchFailed,
  {
    readonly brand: unique symbol;
  }
>()('BrowserLaunchFailed', {
  cause: ServerOnlyCause,
  message: Schema.String,
}) {}
