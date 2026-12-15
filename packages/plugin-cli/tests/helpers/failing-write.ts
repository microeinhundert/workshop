import { Effect, FileSystem, PlatformError } from 'effect';

/**
 * Keeps real filesystem behavior except for one deterministically denied file write.
 */
export const failingWrite = (fileSystem: FileSystem.FileSystem, file: string) => {
  return FileSystem.FileSystem.of({
    ...fileSystem,
    writeFile: (path, data, options) => {
      if (path === file) {
        return Effect.fail(
          PlatformError.systemError({
            _tag: 'PermissionDenied',
            method: 'writeFile',
            module: 'FileSystem',
            pathOrDescriptor: path,
          }),
        );
      }

      return fileSystem.writeFile(path, data, options);
    },
  });
};
