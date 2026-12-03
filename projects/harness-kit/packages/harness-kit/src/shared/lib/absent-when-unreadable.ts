import { Effect, type Option, type PlatformError } from 'effect';

/**
 * The result of a file system call, none when its path is missing or cannot be read (`NotFound`, `PermissionDenied`),
 * as `test -e` reads a path it may not look at as absent. Any other failure (a bad argument, an unknown error) is a
 * defect, not an absent path.
 */
export const absentWhenUnreadable = <Value, Context>(read: Effect.Effect<Value, PlatformError.PlatformError, Context>): Effect.Effect<Option.Option<Value>, never, Context> => {
  return read.pipe(
    Effect.asSome,
    Effect.catchReasons('PlatformError', {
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
