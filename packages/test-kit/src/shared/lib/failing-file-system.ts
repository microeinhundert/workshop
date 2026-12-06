import { Effect, FileSystem, Function, PlatformError } from 'effect';

/**
 * The methods of the platform file system a test can make misbehave: those that return an effect, which leaves out its
 * type id, `sink`, `stream` and `watch`.
 */
type Method = {
  readonly [Name in keyof FileSystem.FileSystem]: FileSystem.FileSystem[Name] extends (...parameters: readonly never[]) => Effect.Effect<unknown, unknown, unknown> ? Name : never;
}[keyof FileSystem.FileSystem];

/**
 * A file system whose given method is replaced and whose other methods are those of `FileSystem.makeNoop`.
 */
const withMethod = (method: Method, replacement: () => Effect.Effect<never, PlatformError.PlatformError>): FileSystem.FileSystem => {
  return FileSystem.makeNoop({
    [method]: replacement,
  });
};

/**
 * A file system whose given method fails with a platform error of the given reason.
 */
export const failingFileSystem = (method: Method, reason: PlatformError.SystemErrorTag = 'NotFound') => {
  return withMethod(method, () => {
    return Effect.fail(
      PlatformError.systemError({
        _tag: reason,
        method,
        module: 'FileSystem',
      }),
    );
  });
};

/**
 * A file system whose given method dies with the given message as its defect.
 */
export const dyingFileSystem = (method: Method, defect: string) => {
  return withMethod(method, () => {
    return Effect.die(defect);
  });
};

/**
 * A file system whose given method never finishes.
 */
export const hangingFileSystem = (method: Method) => {
  return withMethod(method, Function.constant(Effect.never));
};
