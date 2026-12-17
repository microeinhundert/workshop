// @node-only: reads the failures of the file system, which only Node has.

import { Effect, Function, Option, type PlatformError } from 'effect';

/**
 * The result of a file system call, none when its path is missing, cannot be read, or is not the kind of entry the call
 * reads (`NotFound`, `PermissionDenied`, and `BadResource`: a file read as a folder, a folder read as a file, a link
 * that loops), as `test -e` reads a path it may not look at as absent. Any other failure (a bad argument, an I/O or
 * unknown error) is a defect, not an absent path.
 */
export const absentWhenUnreadable = <Value, Context>(read: Effect.Effect<Value, PlatformError.PlatformError, Context>): Effect.Effect<Option.Option<Value>, never, Context> => {
  return read.pipe(
    Effect.asSome,
    Effect.catchReasons('PlatformError', {
      BadResource: Function.constant(Effect.succeedNone),
      NotFound: Function.constant(Effect.succeedNone),
      PermissionDenied: Function.constant(Effect.succeedNone),
    }),
    Effect.orDie,
  );
};

/**
 * The result of a file system call, none when its path is missing (`NotFound`); every other failure stays the call's
 * own, for the caller to answer.
 */
export const absentWhenMissing = <Value, Context>(read: Effect.Effect<Value, PlatformError.PlatformError, Context>): Effect.Effect<Option.Option<Value>, PlatformError.PlatformError, Context> => {
  return read.pipe(Effect.asSome, Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeedNone)));
};

/**
 * The answer of a `fileSystem.exists` check, false where the path cannot be looked at (`absentWhenUnreadable`), as
 * `test -e` answers; any other failure is a defect, never a missing path.
 */
export const existsWhenReadable = <Context>(check: Effect.Effect<boolean, PlatformError.PlatformError, Context>): Effect.Effect<boolean, never, Context> => {
  return absentWhenUnreadable(check).pipe(Effect.map(Option.getOrElse(Function.constFalse)));
};
