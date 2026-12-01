import { Schema } from 'effect';

/**
 * A step of the measurement failed: reading its command line, a build, a git command or a run of the bin.
 */
export class MeasurementFailed extends Schema.TaggedError<
  MeasurementFailed,
  {
    readonly brand: unique symbol;
  }
>()('MeasurementFailed', {
  message: Schema.String,
}) {}
