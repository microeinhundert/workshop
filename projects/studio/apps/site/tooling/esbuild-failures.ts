import { Schema } from 'effect';

/**
 * Esbuild rejected a build; `cause` carries its diagnostics.
 */
export class EsbuildError extends Schema.TaggedError<
  EsbuildError,
  {
    readonly brand: unique symbol;
  }
>()('EsbuildError', {
  cause: Schema.Defect(),
}) {}
