import { Schema } from 'effect';

/**
 * A step of applying the compile hints failed: a run of the bin, or reading or writing a file of the bundle.
 */
export class CompileHintsFailed extends Schema.TaggedError<
  CompileHintsFailed,
  {
    readonly brand: unique symbol;
  }
>()('CompileHintsFailed', {
  message: Schema.String,
}) {}
