import { Array, Effect, FileSystem } from 'effect';

/**
 * The given file system, except that its listing cannot tell what an entry is, as some file systems answer: every entry
 * of `readDirectoryEntries` is `Unknown`, so code that walks a folder must look at each entry itself. It is built with
 * `FileSystem.make`, which builds `glob`, `exists`, `readFileString` and the other derived methods again over the
 * changed listing; a spread would keep them on the wrapped file system's own.
 */
export const listingUnknown = (fileSystem: FileSystem.FileSystem) => {
  return FileSystem.make({
    ...fileSystem,
    readDirectoryEntries: (folder) => {
      return fileSystem.readDirectoryEntries(folder).pipe(
        Effect.map(
          Array.map(({ name }): FileSystem.DirectoryEntry => {
            return {
              name,
              type: 'Unknown',
            };
          }),
        ),
      );
    },
  });
};
