import { Schema } from 'effect';

/**
 * The keep-awake command could not be started, inspected or stopped: `ps`, `kill` or `sh` could not be run, or
 * answered in a way the kit does not read. Its message says which step and why.
 */
export class KeepAwakeFailed extends Schema.TaggedError<
  KeepAwakeFailed,
  {
    readonly brand: unique symbol;
  }
>()('KeepAwakeFailed', {
  cause: Schema.optionalKey(Schema.Defect()),
  message: Schema.String,
}) {}
