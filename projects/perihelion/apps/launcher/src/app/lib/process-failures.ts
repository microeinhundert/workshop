import { Schema } from 'effect';

/**
 * A process beside the Launcher's own has ended by itself: that of the page, or one of Electron's helpers.
 */
export class ProcessGone extends Schema.TaggedError<
  ProcessGone,
  {
    readonly brand: unique symbol;
  }
>()('ProcessGone', {
  exitCode: Schema.Int,
  message: Schema.String,
}) {}
