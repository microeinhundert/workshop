import { Schema } from 'effect';

/**
 * What the Launcher found wrong with something it got from the source of the Stage, in words: the cause of the failure
 * it shows where no other error is.
 */
export class SourceFault extends Schema.TaggedError<
  SourceFault,
  {
    readonly brand: unique symbol;
  }
>()('SourceFault', {
  message: Schema.String,
}) {}
