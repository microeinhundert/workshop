import { Schema } from 'effect';

/**
 * The Launcher could not be moved to where it can update itself, though a person asked for it. Nothing has changed, and
 * the Launcher stays open.
 */
export class LauncherNotMoved extends Schema.TaggedError<
  LauncherNotMoved,
  {
    readonly brand: unique symbol;
  }
>()('LauncherNotMoved', {}) {}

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

/**
 * Something lies under the Launcher's name where it would move to, most likely another Launcher. It was left as it is,
 * and the Launcher stays open.
 */
export class LauncherPlaceTaken extends Schema.TaggedError<
  LauncherPlaceTaken,
  {
    readonly brand: unique symbol;
  }
>()('LauncherPlaceTaken', {}) {}
