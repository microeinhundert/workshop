import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

/**
 * A package's `vite.config.ts` could not be loaded or gives no lint configuration this package can read, so what its
 * lint overrides name is not known. The message says what the load threw.
 */
export class LintConfigUnloadable extends Schema.TaggedError<
  LintConfigUnloadable,
  {
    readonly brand: unique symbol;
  }
>()('LintConfigUnloadable', {
  cause: ServerOnlyCause,
  message: Schema.String,
}) {}
