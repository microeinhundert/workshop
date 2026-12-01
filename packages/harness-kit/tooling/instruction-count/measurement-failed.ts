import { Schema } from 'effect';

/**
 * A step of the measurement failed: reading its command line, a build, a git command or a run of the bin. `cause` holds
 * the failure behind it, if any; the failure never leaves the process that measures.
 */
export class MeasurementFailed extends Schema.TaggedError<
  MeasurementFailed,
  {
    readonly brand: unique symbol;
  }
>()('MeasurementFailed', {
  cause: Schema.optionalKey(Schema.Defect()),
  message: Schema.String,
}) {}
