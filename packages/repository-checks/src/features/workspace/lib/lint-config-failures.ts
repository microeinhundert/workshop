import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';

/**
 * A package's `vite.config.ts` could not be loaded or gives no lint configuration this package can read, so what its
 * lint overrides name is not known. Its cause is what the load threw or failed with, which the Check's finding tells.
 */
export class LintConfigUnloadable extends Schema.TaggedError<
  LintConfigUnloadable,
  {
    readonly brand: unique symbol;
  }
>()('LintConfigUnloadable', {
  cause: ServerOnlyCause,
}) {}
