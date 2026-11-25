import { Effect, FileSystem, PlatformError } from 'effect';

/**
 * Keeps real filesystem behavior except for one deterministically denied directory read.
 */
export const unreadableDirectory = (fileSystem: FileSystem.FileSystem, directory: string) => {
  return FileSystem.FileSystem.of({
    ...fileSystem,
    readDirectory: (path, options) => {
      if (path === directory) {
        return Effect.fail(
          PlatformError.systemError({
            _tag: 'PermissionDenied',
            method: 'readDirectory',
            module: 'FileSystem',
            pathOrDescriptor: path,
          }),
        );
      }

      return fileSystem.readDirectory(path, options);
    },
  });
};
