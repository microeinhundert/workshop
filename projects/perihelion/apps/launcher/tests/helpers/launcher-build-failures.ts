import { Schema } from 'effect';

/**
 * A Launcher of the tests that could not be built, and why.
 */
export class LauncherNotBuilt extends Schema.TaggedError<
  LauncherNotBuilt,
  {
    readonly brand: unique symbol;
  }
>()('LauncherNotBuilt', {
  message: Schema.String,
}) {}
