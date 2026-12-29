import { overridingFileSystem } from '@microeinhundert/test-kit';
import { Effect, FileSystem, PlatformError, String } from 'effect';

/**
 * Runs an effect whose file system does not let the file or folder with the given end of its path be removed.
 */
export const withStuck = (ending: string) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return Effect.updateService(effect, FileSystem.FileSystem, (fileSystem) => {
      return overridingFileSystem(fileSystem, {
        remove: (path, options) => {
          if (String.endsWith(path, ending)) {
            return Effect.fail(
              PlatformError.systemError({
                _tag: 'PermissionDenied',
                description: 'it is locked',
                method: 'remove',
                module: 'FileSystem',
                pathOrDescriptor: path,
              }),
            );
          }

          return fileSystem.remove(path, options);
        },
      });
    });
  };
};
