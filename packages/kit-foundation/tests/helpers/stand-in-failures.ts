import { Schema } from 'effect';

/**
 * A stand-in failure whose message is the whole report of a step.
 */
export class StepFailed extends Schema.TaggedError<
  StepFailed,
  {
    readonly brand: unique symbol;
  }
>()('StepFailed', {
  message: Schema.String,
}) {}
