import { Schema } from 'effect';

/**
 * The declaration emit a check runs could not tell what the build writes: `tsc` failed otherwise than with the errors
 * it still emits through (exit code 0 or 2), or it wrote no declaration at all. It carries the exit code and both of
 * `tsc`'s outputs, which say why.
 */
export class DeclarationEmitFailed extends Schema.TaggedError<
  DeclarationEmitFailed,
  {
    readonly brand: unique symbol;
  }
>()('DeclarationEmitFailed', {
  exitCode: Schema.Finite,
  message: Schema.String,
  stderr: Schema.String,
  stdout: Schema.String,
}) {}
