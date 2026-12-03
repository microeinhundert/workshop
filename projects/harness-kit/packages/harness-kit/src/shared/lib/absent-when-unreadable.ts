import { Effect, type Option, type PlatformError } from 'effect';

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
      BadResource: () => {
        return Effect.succeedNone;
      },
      NotFound: () => {
        return Effect.succeedNone;
      },
      PermissionDenied: () => {
        return Effect.succeedNone;
      },
    }),
    Effect.orDie,
  );
};
