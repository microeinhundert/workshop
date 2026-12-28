import { Schema } from 'effect';

/**
 * No newer Launcher can take the place of the one that runs now, though a person asked for it: none is ready any more,
 * or something is in its way. The Launcher stays open.
 */
export class LauncherNotReplaced extends Schema.TaggedError<
  LauncherNotReplaced,
  {
    readonly brand: unique symbol;
  }
>()('LauncherNotReplaced', {}) {}
